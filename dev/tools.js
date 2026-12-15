'use strict';
devShell('tools.html');
const $ = id => document.getElementById(id);
const fmt = v => Number(v).toLocaleString('en-US', {maximumFractionDigits: 4});

// ---------- pool calculator ----------
function pool() {
  const x = Number($('p-x').value), y = Number($('p-y').value), dx = Number($('p-in').value), fee = Number($('p-fee').value) / 100;
  if (!(x > 0 && y > 0 && dx >= 0 && fee >= 0 && fee < 1)) return void ($('p-out').textContent = 'Enter positive numbers.');
  const eff = dx * (1 - fee), dy = y * eff / (x + eff), spot = y / x, got = dx ? dy / dx : spot;
  $('p-out').textContent = `SIMULATION: you would get ${fmt(dy)} test token. Price before ${fmt(spot)}, your price ${fmt(got)}, price impact and fee together ${fmt((1 - got / spot) * 100)} %. Pool after: ${fmt(x + dx)} VEY and ${fmt(y - dy)} token.`;
}
['p-x', 'p-y', 'p-in', 'p-fee'].forEach(id => $(id).addEventListener('input', pool));
pool();

// ---------- rollups ----------
(async () => {
  try {
    const list = await veyApi('/api/rollups');
    $('rollups').textContent = list.length ? '' : 'None. No sequencer has committed anything yet.';
    for (const r of list) {
      const p = document.createElement('p');
      p.textContent = `Rollup ${r.rollup}: L2 height ${r.l2_height}, ${r.commits} commit(s), ${r.data_bytes_total} bytes of data, last at block ${r.last_l1_height}.`;
      $('rollups').append(p);
    }
  } catch (e) { $('rollups').textContent = e.message; }
})();

// ---------- HTLC commands, with the node this page is connected to ----------
(async () => {
  let node = 'https://qv-v2-seed-production.up.railway.app';
  try { node = await veyEndpoint(); } catch (_) {}
  const w = `veylon-wallet --network testnet-v2 --rpc ${node} --wallet test-wallet.json`;
  const w2 = `veylon-wallet --network testnet-v2 --rpc ${node} --wallet second-test.json`;
  $('htlc').textContent = `# two new TEST wallet files (never reuse a mainnet one); the tool asks for a password
${w} new
${w2} new
${w2} account-id

# test coins, then move some out of the shielded balance (a hash lock spends the public balance)
${w} faucet --wait
${w} unshield --amount 5 --wait

# lock 2 test VEY for the second wallet; N is a block height well above the current one
${w} htlc-create --to <account id of the second wallet> --amount 2 --hashlock <sha256 of your secret, 64 hex> --refund-height N

# the receiver unlocks it with the secret
${w2} htlc-claim --id <htlc id> --preimage <secret, 64 hex>

# or, if nobody claimed it, the sender takes it back from block N
${w} htlc-refund --id <htlc id>`;
})();
