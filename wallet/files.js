// Files tab placeholder. The upload/keep/share feature (Veylon Files) is still being built and tested;
// nothing here moves money. The tab only says so. Wallet, send, receive, DEX and the other tabs do not depend on it.
const $ = id => document.getElementById(id);
export function initFiles() {
  const off = $('ff-off'), body = $('ff-body'), pill = $('ff-pill');
  if (pill) pill.textContent = 'not available yet';
  if (body) body.classList.add('hidden');
  if (off) {
    off.classList.remove('hidden');
    const p = off.querySelector('p');
    if (p) p.textContent = 'Paid file hosting is not available yet. It is being built and tested; no file can be uploaded and no payment is taken here.';
  }
}
export function filesEnter() {}
export function filesAfterSync() {}
