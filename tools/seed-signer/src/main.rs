use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{ChaCha20Poly1305, Key, Nonce};
use fips204::ml_dsa_65;
use fips204::traits::{KeyGen, SerDes, Signer, Verifier};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::process;
use zeroize::Zeroize;

const ALG_MLDSA65: &str = "ML-DSA-65";
const SIGN_CTX: &[u8] = b"Veylon/SeedRegistry/v1";
const SIGN_CTX_STR: &str = "Veylon/SeedRegistry/v1";
const ENVELOPE_KDF_CTX: &str = "Veylon/SeedEnvelope/ChaCha20Poly1305/v1";
const ENVELOPE_AAD: &[u8] = b"veylon-mainnet:seeds.pq.v1";
const ENVELOPE_AAD_STR: &str = "veylon-mainnet:seeds.pq.v1";

#[derive(Serialize, Deserialize)]
struct PqSignature {
    algorithm: String,
    context: String,
    public_key: String,
    payload_blake3: String,
    signature: String,
}

#[derive(Serialize)]
struct KeygenOutput {
    algorithm: &'static str,
    public_key: String,
    secret_key: String,
    envelope_key: String,
}

#[derive(Serialize, Deserialize)]
struct SeedEnvelope {
    version: u32,
    network: String,
    cipher: String,
    kdf: String,
    aad: String,
    nonce: String,
    ciphertext: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pq_signature: Option<PqSignature>,
}

fn die(msg: &str) -> ! {
    eprintln!("error: {msg}");
    process::exit(1);
}

fn random_bytes<const N: usize>() -> [u8; N] {
    let mut buf = [0u8; N];
    getrandom::getrandom(&mut buf).unwrap_or_else(|e| die(&format!("OS RNG failed: {e}")));
    buf
}

fn decode_hex_32(hex_str: &str, label: &str) -> [u8; 32] {
    let bytes = hex::decode(hex_str.trim())
        .unwrap_or_else(|e| die(&format!("invalid hex for {label}: {e}")));
    <[u8; 32]>::try_from(bytes.as_slice())
        .unwrap_or_else(|_| die(&format!("{label} must be exactly 32 bytes (64 hex chars)")))
}

fn read_env_hex_32(var_name: &str) -> [u8; 32] {
    let val = env::var(var_name)
        .unwrap_or_else(|_| die(&format!("environment variable {var_name} is not set")));
    let mut val_owned = val;
    let out = decode_hex_32(&val_owned, var_name);
    val_owned.zeroize();
    out
}

fn canonicalize_value(v: &Value) -> Value {
    match v {
        Value::Object(map) => {
            let mut sorted: BTreeMap<String, Value> = BTreeMap::new();
            for (k, val) in map {
                sorted.insert(k.clone(), canonicalize_value(val));
            }
            let mut out = Map::new();
            for (k, val) in sorted {
                out.insert(k, val);
            }
            Value::Object(out)
        }
        Value::Array(arr) => Value::Array(arr.iter().map(canonicalize_value).collect()),
        other => other.clone(),
    }
}

fn canonical_bytes_without_sig(json_bytes: &[u8]) -> (Vec<u8>, Option<PqSignature>) {
    let mut val: Value =
        serde_json::from_slice(json_bytes).unwrap_or_else(|e| die(&format!("invalid JSON: {e}")));
    let obj = val
        .as_object_mut()
        .unwrap_or_else(|| die("expected top-level JSON object"));
    let sig = obj.remove("pq_signature").map(|s| {
        serde_json::from_value::<PqSignature>(s)
            .unwrap_or_else(|e| die(&format!("invalid pq_signature block: {e}")))
    });
    let canon = canonicalize_value(&val);
    let bytes = serde_json::to_vec(&canon)
        .unwrap_or_else(|e| die(&format!("canonical serialization failed: {e}")));
    (bytes, sig)
}

fn sign_payload(seed: &mut [u8; 32], payload: &[u8]) -> PqSignature {
    let (pk, sk) = ml_dsa_65::KG::keygen_from_seed(seed);
    let hash = blake3::hash(payload);
    let sig = sk
        .try_sign(hash.as_bytes(), SIGN_CTX)
        .unwrap_or_else(|e| die(&format!("ML-DSA-65 signing failed: {e}")));
    seed.zeroize();
    PqSignature {
        algorithm: ALG_MLDSA65.to_string(),
        context: SIGN_CTX_STR.to_string(),
        public_key: hex::encode(pk.into_bytes()),
        payload_blake3: hash.to_hex().to_string(),
        signature: hex::encode(sig),
    }
}

fn verify_payload(pk_hex: &str, sig_hex: &str, payload: &[u8]) -> Result<String, String> {
    let pk_bytes = hex::decode(pk_hex.trim()).map_err(|e| format!("bad pubkey hex: {e}"))?;
    let sig_bytes = hex::decode(sig_hex.trim()).map_err(|e| format!("bad sig hex: {e}"))?;
    let pka = <[u8; ml_dsa_65::PK_LEN]>::try_from(pk_bytes.as_slice())
        .map_err(|_| format!("pubkey must be {} bytes", ml_dsa_65::PK_LEN))?;
    let siga = <[u8; ml_dsa_65::SIG_LEN]>::try_from(sig_bytes.as_slice())
        .map_err(|_| format!("signature must be {} bytes", ml_dsa_65::SIG_LEN))?;
    let pk = ml_dsa_65::PublicKey::try_from_bytes(pka)
        .map_err(|e| format!("invalid ML-DSA-65 public key: {e}"))?;
    let hash = blake3::hash(payload);
    if pk.verify(hash.as_bytes(), &siga, SIGN_CTX) {
        Ok(hash.to_hex().to_string())
    } else {
        Err("ML-DSA-65 signature verification FAILED".to_string())
    }
}

fn derive_aead_key(envelope_key: &[u8; 32], nonce: &[u8; 12]) -> [u8; 32] {
    let mut material = [0u8; 44];
    material[..32].copy_from_slice(envelope_key);
    material[32..].copy_from_slice(nonce);
    let key = blake3::derive_key(ENVELOPE_KDF_CTX, &material);
    material.zeroize();
    key
}

fn get_arg(args: &[String], flag: &str) -> Option<String> {
    let mut i = 0;
    while i < args.len() {
        if args[i] == flag && i + 1 < args.len() {
            return Some(args[i + 1].clone());
        }
        i += 1;
    }
    None
}

fn req_arg(args: &[String], flag: &str) -> String {
    get_arg(args, flag).unwrap_or_else(|| die(&format!("missing required flag {flag}")))
}

fn cmd_keygen() {
    let mut seed = random_bytes::<32>();
    let mut env_key = random_bytes::<32>();
    let (pk, _sk) = ml_dsa_65::KG::keygen_from_seed(&seed);
    let out = KeygenOutput {
        algorithm: ALG_MLDSA65,
        public_key: hex::encode(pk.into_bytes()),
        secret_key: hex::encode(seed),
        envelope_key: hex::encode(env_key),
    };
    seed.zeroize();
    env_key.zeroize();
    println!("{}", serde_json::to_string_pretty(&out).unwrap());
}

fn cmd_sign(args: &[String]) {
    let key_env = req_arg(args, "--key-env");
    let input_path = req_arg(args, "--input");
    let payload =
        fs::read(&input_path).unwrap_or_else(|e| die(&format!("cannot read {input_path}: {e}")));
    let mut seed = read_env_hex_32(&key_env);
    let sig = sign_payload(&mut seed, &payload);
    println!("{}", serde_json::to_string_pretty(&sig).unwrap());
}

fn cmd_verify(args: &[String]) {
    let pubkey = req_arg(args, "--pubkey");
    let sig = req_arg(args, "--sig");
    let input_path = req_arg(args, "--input");
    let payload =
        fs::read(&input_path).unwrap_or_else(|e| die(&format!("cannot read {input_path}: {e}")));
    match verify_payload(&pubkey, &sig, &payload) {
        Ok(hash) => println!("OK {hash}"),
        Err(e) => die(&e),
    }
}

fn cmd_verify_json(args: &[String]) {
    let pubkey = req_arg(args, "--pubkey");
    let input_path = req_arg(args, "--input");
    let raw =
        fs::read(&input_path).unwrap_or_else(|e| die(&format!("cannot read {input_path}: {e}")));
    let (canon, sig_opt) = canonical_bytes_without_sig(&raw);
    let sig = sig_opt.unwrap_or_else(|| die("missing pq_signature field"));
    if sig.algorithm != ALG_MLDSA65 {
        die(&format!("unexpected algorithm: {}", sig.algorithm));
    }
    if sig.context != SIGN_CTX_STR {
        die(&format!("unexpected context: {}", sig.context));
    }
    if sig.public_key.trim().to_lowercase() != pubkey.trim().to_lowercase() {
        die("embedded public_key does not match expected --pubkey");
    }
    match verify_payload(&pubkey, &sig.signature, &canon) {
        Ok(hash) => {
            if hash != sig.payload_blake3 {
                die("payload_blake3 mismatch");
            }
            println!("OK {hash}");
        }
        Err(e) => die(&e),
    }
}

fn cmd_seal(args: &[String]) {
    let key_env = req_arg(args, "--key-env");
    let env_key_env = req_arg(args, "--envelope-key-env");
    let input_path = req_arg(args, "--input");
    let output_path = get_arg(args, "--output");

    let plaintext =
        fs::read(&input_path).unwrap_or_else(|e| die(&format!("cannot read {input_path}: {e}")));
    let mut seed = read_env_hex_32(&key_env);
    let mut env_key = read_env_hex_32(&env_key_env);

    let nonce_bytes = random_bytes::<12>();
    let mut aead_key = derive_aead_key(&env_key, &nonce_bytes);
    env_key.zeroize();

    let cipher = ChaCha20Poly1305::new(Key::from_slice(&aead_key));
    aead_key.zeroize();

    let ciphertext = cipher
        .encrypt(
            Nonce::from_slice(&nonce_bytes),
            Payload {
                msg: &plaintext,
                aad: ENVELOPE_AAD,
            },
        )
        .unwrap_or_else(|e| die(&format!("ChaCha20-Poly1305 encryption failed: {e}")));

    let unsigned = SeedEnvelope {
        version: 1,
        network: "veylon-mainnet".to_string(),
        cipher: "ChaCha20-Poly1305".to_string(),
        kdf: "BLAKE3-derive_key".to_string(),
        aad: ENVELOPE_AAD_STR.to_string(),
        nonce: hex::encode(nonce_bytes),
        ciphertext: hex::encode(ciphertext),
        pq_signature: None,
    };

    let unsigned_val = serde_json::to_value(&unsigned).unwrap();
    let canon_bytes = serde_json::to_vec(&canonicalize_value(&unsigned_val)).unwrap();
    let sig = sign_payload(&mut seed, &canon_bytes);

    let signed = SeedEnvelope {
        pq_signature: Some(sig),
        ..unsigned
    };

    let mut out_str = serde_json::to_string_pretty(&signed).unwrap();
    out_str.push('\n');

    if let Some(path) = output_path {
        fs::write(&path, out_str.as_bytes())
            .unwrap_or_else(|e| die(&format!("cannot write {path}: {e}")));
    } else {
        print!("{out_str}");
    }
}

fn cmd_unseal(args: &[String]) {
    let pubkey = req_arg(args, "--pubkey");
    let env_key_env = req_arg(args, "--envelope-key-env");
    let input_path = req_arg(args, "--input");

    let raw =
        fs::read(&input_path).unwrap_or_else(|e| die(&format!("cannot read {input_path}: {e}")));
    let (canon, sig_opt) = canonical_bytes_without_sig(&raw);
    let sig = sig_opt.unwrap_or_else(|| die("missing pq_signature field"));
    if sig.algorithm != ALG_MLDSA65 || sig.context != SIGN_CTX_STR {
        die("invalid signature metadata");
    }
    if sig.public_key.trim().to_lowercase() != pubkey.trim().to_lowercase() {
        die("embedded public_key does not match expected --pubkey");
    }
    let hash = verify_payload(&pubkey, &sig.signature, &canon).unwrap_or_else(|e| die(&e));
    if hash != sig.payload_blake3 {
        die("payload_blake3 mismatch");
    }

    let env_obj: SeedEnvelope =
        serde_json::from_slice(&raw).unwrap_or_else(|e| die(&format!("invalid envelope: {e}")));
    let nonce_vec =
        hex::decode(env_obj.nonce.trim()).unwrap_or_else(|e| die(&format!("bad nonce hex: {e}")));
    let nonce_bytes = <[u8; 12]>::try_from(nonce_vec.as_slice())
        .unwrap_or_else(|_| die("nonce must be 12 bytes"));
    let ct = hex::decode(env_obj.ciphertext.trim())
        .unwrap_or_else(|e| die(&format!("bad ciphertext hex: {e}")));

    let mut env_key = read_env_hex_32(&env_key_env);
    let mut aead_key = derive_aead_key(&env_key, &nonce_bytes);
    env_key.zeroize();

    let cipher = ChaCha20Poly1305::new(Key::from_slice(&aead_key));
    aead_key.zeroize();

    let plaintext = cipher
        .decrypt(
            Nonce::from_slice(&nonce_bytes),
            Payload {
                msg: &ct,
                aad: env_obj.aad.as_bytes(),
            },
        )
        .unwrap_or_else(|_| die("ChaCha20-Poly1305 decryption/authentication failed"));

    let text = String::from_utf8(plaintext).unwrap_or_else(|e| die(&format!("non-utf8 payload: {e}")));
    print!("{text}");
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        die("usage: veylon-seed-signer <keygen|sign|verify|verify-json|seal|unseal> [options]");
    }
    match args[1].as_str() {
        "keygen" => cmd_keygen(),
        "sign" => cmd_sign(&args[2..]),
        "verify" => cmd_verify(&args[2..]),
        "verify-json" => cmd_verify_json(&args[2..]),
        "seal" => cmd_seal(&args[2..]),
        "unseal" => cmd_unseal(&args[2..]),
        other => die(&format!("unknown subcommand: {other}")),
    }
}
