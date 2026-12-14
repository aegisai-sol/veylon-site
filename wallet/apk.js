// Inside the Android app only: update check. The list is accepted only with a valid ML-DSA-65
// signature of the pinned release key; the app then checks size and SHA-256 of the package.
import init, {release_verify} from './pkg/veylon_wasm.js';
const BASE = 'https://aegisai-sol.github.io/veylon-site/downloads/';
const PK = '70cfed0059a3df6b831fd83f75d0b211266ecd25972db9c0162f753b73718c570ad4a4c24c81795a64d16ef864c18a9e7f9da81d33d66322a2d48d2633f75ef04f0aca00d0c49e5f1db1bbece940e112ec781f70d193a275804779ba134e7fe37406f3952869a86c2c95bd5d2542ff0ffa1d9d66e25ed2fda879e2618a9690bcdcb289c7f66ac5130c0ecafafa4420d3a92a656fb8787eef7eb9e3d70fc16583cfb02a5224b307d25cb47e7485d73538a6f965ca19052936093c53f756bd377b159dae209cdbcbc9786236f65b732d8d48b308749c095f2303c42a864e017d31f3b56eea7fdd4f6b08de1ab478ff4f1396ffb0dd036a8e44cac228a4be0e1afd19a8c52e4647b59ba3afcc9d8b68d1aa4a2865437c0f1cf8756cefbeeec1be3ab7266ff79412f04aec0ed3ddef36cbed5320f9c3c74bcffaf4373c2d62c81869b2e228f5fe3e6bbd274d1a41833b3d9c67985b0a859eefeb04a6e594552301fc181fa33288982b4c498aeb9c927d6ef7c5bd9b8cb388e40f4eaef0d7d560e3fc36ed35d179761fa1d9478e3914d02d82eb64ce7cfecedb5368e2c39147e9030166bb8d1d3913d500f8d3943de681591999aff927df164b96ed64eff701b6184e018cc689777706c9da9d5105e5f85655795a6c85724341e3bc59e02bc2b5be60ab9030696aeaef26a6583759ae25e73e8e6fd767adf3287131ff5b38a3997f6a4d56a4a8a8d9d35d7f3e3da9bbe9bec2c1046eed187fa543b698f8ad353137259a0865cfb03b41c597fdb974653982c4b294e474cd6b526688f179330a018db21d5b7b01f2b5458b09085ddf922a559ea1d8c9f1478fba4d5ec51df1814660dddc8c0d028395eda98934b31dc513f835ef1d7c47a98a24e47b0942c40fc6c0bb25d4d7a40204bd47ec77b0ce66840fbd6dcdcc3656f25f5495a410d23d8df01ecc7a6f966072d4d25de9681f54a7e440ab80cfaaad7f212a0b62808f9c46cbc6fb790e254705b6f84ad4cbb9d6463e072edd8f3602070c38076e8a1080535b4e8433eb2b4f79247a58117e065e6be13ca2396b979b113af87de17e34f49730e16b143e5476f981abb5482e649276d13a0e26186364758dcbf61afa41cccd593d19d310214a624895fe5e5b2cced539458777814c1eaccd361cb33990a982d5b5f42377150b970bf1a8e1c212505eb38afea4ad5812d8ff07665ae91eeccbba6d3114c56ac1bf633718358e0182c5246d5aa6dcc5175c1c27ab1236abd7539127c6d14335740e5e1a6150edbe2d886dea93b24f0f8374ff8c14e6802f27259352d43054d6a95e6fe13f378ae59213a2bf49bdcc05dd4f03541f0c11fd00be415fd56cfc6f78410712282ca8f695c5a4fad607ba46e2bf021ffb8ac0aafe357719ab86627bdb29aa582451742d45b2d7f13e58e2acbdf3d5faca86778f30115c5d02e52b810838dcc16b7679c0f5e59aa85fe52a521198fbdc95f0b864372636ecb43516d45f540b55f4c78cbf27e937f0ed2ade343831cc549166c85002e1d0a09795d8feab168ce2dcfb623330bc5513acc68b1ff06c6575877583e4f60f8576e97813290db7f56950699cbcb1f0fe60e98bfb2df9e573c497deebe476fc8ecdb678348ed946a1ce88d0f123714cb52ce45fdc6eb720ab3a054ad02ca49453636ebb5c54b9e6dee3a94a28bc016491abf9104b27be3edbc41520730d20cfaf2e33dd3bd97d088944e7f06a059cae0b2ea1817b62266acd8277b8a37525e2db7483c95294b4c76551f7f66262998133b34494d29dd6477aaca933ddb573213be257d31b057721eebbd14b61e926e5cc2d67c264a69504ff89a1f26389eaf9bf89b9ede60827808a00d39ff2f0247219d6788462c969ef6460b2785cee274ffa6a20f96a243ba2c320f4631c7d6cdce8fc377fc926da923ba70d5a09d55f3c5815fbe8337af0c1d00d97991cb314e2f035fef0620c4f35d310879b1d1710270614baa8d4efedea3816fa04b31e44b13ef7c31ea6da43272501adb6ec65303b714568ddb65c993a3f73863e310e9bbf1d8f004444e9c7091a913061df57f9cd228f3ff01f6b4006843f6c429f12ad7336610c92240b619eaf5bc565c7b0010f8f426adf0f8e5eef4d6ad60f437c00575486bf1e8473b5ae9d7b1eacd5b4d014db9115a17b2c83962870d7f0cefb6c262427e0aeaeeed9eb171237263bdef2e029040c48a4f96e3ea129a91288abd7d45c69f339290c67e01edf6cb9b7bd7fafe9317485ff5a5e73e37ccdff3533e54d373d8bb8e3d334c742df172f3515a24e3e93fd84e359cef00163524fdc292f8c56339f5a5ab42c307a6ec1d7ce6301f85d6efd31c95bef37b45d966a511300604ff416e9476dc0512bf171e6be852a1bb21b7c61893207b97b6ec1d67b09a602d23b1f9dc26133272f1a471ef6f28ade1ecba848d6b552471e784506dea5d531fed58f43856c3c8e0677a42c929b3f7929094d06c5ad3617a78138c96265151928c9dcb764c3f62bd5b92de642a3e534a5f65a838f0d1a3de2bc8458fe5365a20273e899dc724b47eb27a2bc846df4c61c140f50464f266a9ded546a039b89b2ffdd11c09f2007128cb7951605027f41d90b45952256be58bf6599d11b3cbdfa31049b293c2c9e7341e03258fe65e32e626ecbdfdcddd05dd9506e9989fde763df1e65be0411724d31bee0ca0106fe65d5b26fe172768e7dd1e9e64df51883e9301e84b31034e23e73aceae0bcaed8d9fa3c';

export async function checkUpdate(list, sig, current, verify) {
  if (!verify(list, sig, PK)) throw new Error('Rejected: the update list has a bad signature.');
  const m = JSON.parse(new TextDecoder().decode(list));
  if (m.product !== 'veylon-android' || !Number.isInteger(m.versionCode)) throw new Error('Rejected: this is not the Android update list.');
  return m.versionCode > current ? m : null;   // never go back to an older version
}

async function run(say, quiet) {
  const get = async f => { const r = await fetch(BASE + f, {cache: 'no-store'}); if (!r.ok) throw new Error('Cannot reach the update list (HTTP ' + r.status + ').'); return r; };
  if (!quiet) say('Checking...');
  try {
    await init({module_or_path: new URL('./pkg/veylon_wasm_bg.wasm', import.meta.url)});
    const list = new Uint8Array(await (await get('android.json')).arrayBuffer()), sig = await (await get('android.json.mldsa65.sig')).text();
    const m = await checkUpdate(list, sig, VeyAndroid.versionCode(), release_verify);
    if (!m) return quiet || say('You have the newest version.');
    if (!confirm('Version ' + m.version + ' is available. Download and install it? Your wallet stays on this phone.')) return say('Update skipped.');
    VeyAndroid.update(BASE + m.file, m.sha256, String(m.size));
  } catch (e) { if (!quiet) say(e.message || String(e)); }
}

if (typeof window !== 'undefined' && window.VeyAndroid && window.VeyAndroid.versionCode) {
  const pane = document.getElementById('t-settings');
  const box = document.createElement('div');
  box.innerHTML = '<h4>App updates</h4><button class="btn sec" type="button">Check for update</button><p class="small mut" role="status"></p>';
  const say = t => box.querySelector('p').textContent = t;
  window.veyUpdateStatus = say;
  box.querySelector('button').onclick = () => run(say);
  pane.append(box);
  // asked once when the app opens, and again when it comes back after 30 minutes or more
  let asked = Date.now();
  setTimeout(() => run(say, true), 1500);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - asked > 1800000) { asked = Date.now(); run(say, true); }
  });
}
