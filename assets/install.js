// "Install Veylon" for phones: Android install button, iPhone steps, offline notice and a thumb-reach tab bar.
'use strict';
(() => {
  const R = VEY.root, os = veyOS();
  if (location.hostname === 'appassets.androidplatform.net') return;   // already inside the Android app
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const DISMISS = 'vey.install.dismissed';
  let prompt_ = null;
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register(R + 'wallet/sw.js').catch(() => {});

  const el = (tag, cls, html) => { const n = document.createElement(tag); n.className = cls; n.innerHTML = html; return n; };
  async function install() {
    if (!prompt_) return false;
    const p = prompt_; prompt_ = null; p.prompt(); await p.userChoice.catch(() => {});
    document.querySelector('.ibar')?.remove(); return true;
  }
  function bar() {
    if (standalone || localStorage.getItem(DISMISS) || document.querySelector('.ibar') || document.getElementById('install')) return;
    const b = el('div', 'ibar', `<img src="${R}assets/logo-192.png" alt="" width="36" height="36"><span>${os === 'ios' ? 'Add Veylon to your Home Screen' : 'Install Veylon as an app'}</span>
      <button class="btn" type="button">${os === 'ios' ? 'How' : 'Install app'}</button><button class="ix" type="button" aria-label="Dismiss">&times;</button>`);
    b.querySelector('.btn').onclick = () => { if (os === 'ios') location.href = R + 'download.html#install'; else install(); };
    b.querySelector('.ix').onclick = () => { localStorage.setItem(DISMISS, String(Date.now())); b.remove(); };
    document.body.append(b);
  }
  // on the home page the invitation waits until you have scrolled past the orb, so the first view stays clean
  function offer() {
    if (!document.getElementById('orbbox')) return bar();
    const go = () => { if (scrollY > innerHeight * .7) { removeEventListener('scroll', go); bar(); } };
    addEventListener('scroll', go, {passive: true}); go();
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt_ = e; offer(); });
  window.addEventListener('appinstalled', () => document.querySelector('.ibar')?.remove());

  function offline() {
    document.querySelector('.offline-note')?.remove();
    if (!navigator.onLine) document.body.append(el('div', 'offline-note', 'Offline. The app opens, but balances, blocks and sending need a connection.'));
  }
  window.addEventListener('online', offline); window.addEventListener('offline', offline);

  function walletTab() {
    const t = location.hash.slice(1), btn = t && document.querySelector(`.tabs button[data-t="${CSS.escape(t)}"]`);
    if (!btn) return;
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === btn));
    document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 't-' + t));
  }
  window.addEventListener('hashchange', walletTab);

  function start() {
    walletTab(); offline();
    if (standalone) {
      document.body.classList.add('app-mode');
      const items = [['wallet/#receive', '&#9673;', 'Wallet'], ['wallet/#domains', '.vey', 'Domains'], ['wallet/#tokens', '&#9670;', 'Tokens'], ['explorer.html', '&#8981;', 'Explorer']];
      document.body.append(el('nav', 'tabbar', items.map(([u, i, t]) => `<a href="${R}${u}"><i>${i}</i>${t}</a>`).join('')));
    }
    const sec = document.getElementById('install');
    if (sec) {
      const first = os === 'ios' ? 'i-ios' : os === 'android' ? 'i-android' : null;
      if (first) {
        const mine = document.getElementById(first), other = document.getElementById(first === 'i-ios' ? 'i-android' : 'i-ios');
        mine.parentNode.prepend(mine); other.hidden = true;
        const more = el('button', 'btn sec big block', first === 'i-ios' ? 'I have an Android phone' : 'I have an iPhone');
        more.type = 'button'; more.onclick = () => { other.hidden = false; more.remove(); };
        mine.after(more);
      }
      const b = document.getElementById('pwa-install');
      if (b) b.onclick = async () => { if (!(await install())) document.getElementById('pwa-hint').textContent = 'No install button here yet: open this page in Chrome on your phone, then use the menu (three dots) and tap "Install app".'; };
    } else if (os === 'ios' && !standalone) offer();
    if (location.hash === '#install') sec?.scrollIntoView();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
