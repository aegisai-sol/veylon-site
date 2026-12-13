// Veylon and popular chains, side by side. Used by the home page and compare.html.
// Each cell: [text, tone, tag]. tone: g = strength, y = partial or with a caveat, r = weakness, '' = a plain fact.
// Tags on the Veylon column say what stage it is: LIVE, UNAUDITED (live, no external audit), EARLY, DESIGN.
// Check a fact against the sources below before changing it, and change CMP_DATE with it.
'use strict';
const CMP_DATE = '13 December 2026';
const CMP_NETS = ['Veylon', 'Bitcoin', 'Ethereum', 'Solana', 'Cardano', 'Zcash', 'Monero', 'QRL'];
const CMP_ROWS = [
  ['Consensus', [['Proof of work, memory-bound (QV-RAM)', '', 'LIVE'], ['Proof of work, SHA-256'], ['Proof of stake'], ['Proof of stake (Alpenglow)'], ['Proof of stake (Ouroboros)'], ['Proof of work, Equihash'], ['Proof of work, RandomX'], ['Proof of work; 2.0 testnet uses proof of stake']]],
  ['Block time', [['10 s target; blocks only while miners run', 'y', 'LIVE'], ['~10 min'], ['12 s'], ['~0.2 s slots', 'g'], ['~20 s'], ['25 s'], ['~2 min'], ['~60 s']]],
  ['Fees', [['Minimum 0.00001 VEY', 'g', 'LIVE'], ['Fee market, rises when busy', 'y'], ['Gas; base fee is burned', 'y'], ['0.000005 SOL per signature, plus optional priority fee', 'g'], ['About 0.17 ADA', 'g'], ['About 0.0001 ZEC', 'g'], ['Set by demand, usually small', 'g'], ['Set by the sender', '']]],
  ['Supply and premine', [['1 billion cap, no premine', 'g', 'LIVE'], ['21 million cap, no premine', 'g'], ['No fixed cap; ~72M ETH at launch', 'y'], ['No fixed cap; ~500M SOL at launch', 'y'], ['45 billion cap; ~31B at launch', 'y'], ['21 million cap, no premine; part of rewards funds development', 'g'], ['No cap (small tail emission), no premine', 'y'], ['105 million cap; 65M at launch', 'y']]],
  ['Post-quantum signatures', [['All signatures, from genesis (ML-DSA-65)', 'g', 'LIVE'], ['No; BIP-360 is a draft', 'r'], ['Not yet; upgrade planned', 'r'], ['Optional vault only', 'y'], ['No', 'r'], ['Not on mainnet; testnet since Dec 2026', 'y'], ['No', 'r'], ['All, from genesis (XMSS)', 'g']]],
  ['Privacy', [['Optional shielded notes; not zero-knowledge yet', 'y', 'UNAUDITED'], ['Transparent', 'r'], ['Transparent', 'r'], ['Transparent', 'r'], ['Transparent', 'r'], ['Optional zero-knowledge shielding', 'g'], ['Private by default', 'g'], ['Transparent', 'r']]],
  ['Storage', [['History split into coded pieces: any 4 of 6 rebuild it', 'y', 'EARLY'], ['Full or pruned nodes'], ['Full state on nodes; sampled rollup data (PeerDAS)'], ['Recent ledger on validators; archives elsewhere'], ['Full nodes'], ['Full or pruned nodes'], ['Full or pruned nodes'], ['Full nodes']]],
  ['Who can run a node', [['Any PC, CPU mining; few public seed nodes so far', 'y', 'LIVE'], ['Anyone; mining needs ASICs', 'y'], ['Anyone; validating needs 32 ETH', 'y'], ['Server-grade hardware', 'r'], ['Anyone; producing blocks needs stake', 'g'], ['Anyone; mining uses ASICs', 'y'], ['Anyone, CPU mining', 'g'], ['Anyone', 'g']]],
  ['Smart contracts', [['EVM and native tokens', 'y', 'UNAUDITED'], ['Limited script', 'y'], ['Yes (EVM)', 'g'], ['Yes', 'g'], ['Yes (Plutus)', 'g'], ['No general contracts', 'r'], ['No', 'r'], ['In 2.0 testnet (EVM)', 'y']]],
  ['Names and hosting', [['.vey names on chain; no hosting', 'y', 'LIVE'], ['None built in', ''], ['ENS (an app on chain)', 'g'], ['.sol names (an app on chain)', 'g'], ['ADA Handle (third party)', 'y'], ['None built in', ''], ['None built in', ''], ['None found', '']]],
  ['External audit', [['None yet', 'r'], ['Core code audited by Quarkslab (2025) after long public review', 'g'], ['Many audits', 'g'], ['Many audits', 'g'], ['Peer-reviewed research and audits', 'g'], ['Several audits', 'g'], ['Several audits', 'g'], ['Audited (Red4Sec 2018 and others)', 'g']]],
  ['Ecosystem maturity', [['Very young: live since 12 Dec 2026, few nodes, no exchange listing', 'r', 'EARLY'], ['Since 2009, very large', 'g'], ['Since 2015, very large', 'g'], ['Since 2020, large', 'g'], ['Since 2017, established', 'g'], ['Since 2016, established', 'g'], ['Since 2014, established', 'g'], ['Since 2018, small', 'y']]]
];
const CMP_TAG_TONE = {LIVE: 'cg', UNAUDITED: 'cy', EARLY: 'cy', DESIGN: ''};
const CMP_SOURCES = [
  ['Veylon genesis (live node)', 'https://qv-main-seed-production.up.railway.app/api/genesis'],
  ['Bitcoin: whitepaper', 'https://bitcoin.org/bitcoin.pdf'],
  ['Bitcoin: Core audit', 'https://brink.dev/blog/2025/11/19/bitcoin-core-security-audit/'],
  ['Bitcoin: BIP-360', 'https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki'],
  ['Ethereum: blocks', 'https://ethereum.org/en/developers/docs/blocks/'],
  ['Ethereum: validators', 'https://ethereum.org/en/staking/'],
  ['Solana: slot time', 'https://solana.com/upgrades/reduced-slot-times'],
  ['Solana: Alpenglow', 'https://solana.com/upgrades/alpenglow'],
  ['Solana: fees', 'https://solana.com/docs/core/fees'],
  ['Solana: supply', 'https://www.coingecko.com/en/coins/solana/tokenomics'],
  ['Cardano: fees', 'https://developers.cardano.org/docs/learn/core-concepts/fees'],
  ['Cardano: genesis supply', 'https://cardano.org/genesis/'],
  ['Zcash: NU7', 'https://www.theblock.co/news/markets/2026-11-06-zcashs-nu7-goes-live-435807'],
  ['Zcash: fees (ZIP-317)', 'https://zips.z.cash/zip-0317'],
  ['Zcash: quantum-resistant testnet', 'https://decrypt.co/385001'],
  ['Monero: FAQ', 'https://www.getmonero.org/get-started/faq/'],
  ['QRL: tokenomics', 'https://www.theqrl.org/tokenomics'],
  ['QRL: audit', 'https://www.theqrl.org/blog/red4sec-security-audit-concludes-a-summary/'],
  ['QRL: wallet CLI (fees)', 'https://docs.theqrl.org/wallet/wallet-cli/']
];
function veyCompare(box) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const cls = i => i === 0 ? 'me' : (i === 1 ? 'sel' : '');
  const cell = ([text, tone, tag], i) => `<td data-n="${i}" class="${cls(i)}"><span class="${tone ? 'c' + tone : ''}">${esc(text)}</span>${tag ? `<br><span class="tg ${CMP_TAG_TONE[tag] || ''}">${tag}</span>` : ''}</td>`;
  box.innerHTML = `<div class="cmp-pick"><label for="cmp-sel">Compare with</label><select id="cmp-sel">${CMP_NETS.slice(1).map((n, i) => `<option value="${i + 1}">${n}</option>`).join('')}</select></div>
    <div class="cmpbox"><table class="cmp"><thead><tr><th><span class="vh">Topic</span></th>${CMP_NETS.map((n, i) => `<th scope="col" data-n="${i}" class="${cls(i)}">${n}</th>`).join('')}</tr></thead>
    <tbody>${CMP_ROWS.map(([label, cells]) => `<tr><th scope="row">${label}</th>${cells.map(cell).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="cmp-note"><span class="cg">Green</span>: a strength. <span class="cy">Amber</span>: partial or with a caveat. <span class="cr">Red</span>: a weakness. Checked ${CMP_DATE}; networks change, so check their own documentation. No claim here is about price or returns.</p>
    <details class="cmp-note"><summary>Sources</summary><p>${CMP_SOURCES.map(([t, u]) => `<a href="${u}" rel="noopener noreferrer">${t}</a>`).join(' &middot; ')}</p></details>`;
  const sel = box.querySelector('#cmp-sel');
  sel.onchange = () => box.querySelectorAll('[data-n]').forEach(e => { if (e.dataset.n !== '0') e.classList.toggle('sel', e.dataset.n === sel.value); });
}
