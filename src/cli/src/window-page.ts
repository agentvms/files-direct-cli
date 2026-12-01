import { ASK_NOTE_MAX_CHARS } from '../../shared/config.ts';
import { rootVars } from '../../shared/tokens.ts';
import { DEVICE_NAME_MAX } from '../../shared/pair.ts';
import { SAVED } from '../../web/src/saved-copy.ts';
import { APP_SAVED } from './window-copy.ts';

/**
 * The page the Files Direct window shows (files-direct-30). It is only a picture of what the program is doing: it asks the program for the state, and
 * tells it what the person pressed (cancel, ask, receive, let in, close). It holds no transfer rules and can never name a file or a folder:
 * what is sent comes from the program's own arguments, and what is received goes to the Downloads folder (or the folder named on the command line).
 * Every word that came from outside (file names, the other device's kind) is put in with textContent, never as markup.
 */
const CSS = `
*{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{background:var(--fd-canvas);color:var(--fd-ink-primary);font:15px/1.5 var(--fd-font-sans);-webkit-font-smoothing:antialiased}
main{padding:16px;display:flex;justify-content:center}
.parcel{width:100%;max-width:440px;background:var(--fd-parcel);border:1px solid var(--fd-border-subtle);border-radius:var(--fd-radius-parcel);box-shadow:var(--fd-shadow-parcel);padding:20px;display:flex;flex-direction:column;gap:16px}
.parcel>*{margin:0}
h1{font-family:var(--fd-font-display);font-size:1.375rem;line-height:1.25;letter-spacing:-.01em;font-weight:600;margin:0;text-wrap:balance}
h2{font-size:1rem;margin:0}
.sub{color:var(--fd-ink-secondary);font-size:.875rem}
.small{color:var(--fd-ink-muted);font-size:.8125rem}
.head{display:flex;flex-direction:column;gap:4px;text-align:center;align-items:center}
.tile{width:36px;height:36px;border-radius:var(--fd-radius-pill);background:var(--fd-pine-600);color:var(--fd-on-pine);display:flex;align-items:center;justify-content:center;font-weight:700}
.tile.bad{background:var(--fd-danger-bg);color:var(--fd-danger-ink)}
.files{list-style:none;margin:0;padding:0;border:1px solid var(--fd-border-subtle);border-radius:var(--fd-radius-media);max-height:150px;overflow:auto}
.files li{display:flex;justify-content:space-between;gap:12px;padding:8px 12px;border-top:1px solid var(--fd-border-subtle);font-size:.875rem}
.files li:first-child{border-top:0}
.files .n{overflow-wrap:anywhere;font-weight:500}
.files .s{color:var(--fd-ink-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
.share{display:flex;flex-direction:column;gap:12px;background:var(--fd-inset);border-radius:var(--fd-radius-tray);padding:14px}
.top{display:flex;gap:16px;align-items:center}
.qr{flex:none;width:132px;height:132px;border-radius:var(--fd-radius-control);overflow:hidden;background:#fff}
.qr svg{display:block;width:100%;height:100%}
.side{min-width:0;display:flex;flex-direction:column;gap:6px}
.code{font-size:1.5rem;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:.04em}
.row{display:flex;gap:8px}
input[type=text]{flex:1;min-width:0;min-height:40px;padding:0 12px;border:1px solid var(--fd-border-strong);border-radius:var(--fd-radius-control);background:var(--fd-parcel);color:var(--fd-ink-primary);font:inherit;font-size:.875rem}
button{min-height:40px;padding:0 16px;border-radius:var(--fd-radius-control);border:1px solid var(--fd-border-strong);background:var(--fd-parcel);color:var(--fd-ink-primary);font:inherit;font-weight:600;cursor:pointer;transition:background var(--fd-dur-fade) var(--fd-ease),border-color var(--fd-dur-fade) var(--fd-ease)}
button:hover{border-color:var(--fd-border-hover)}
button.primary{background:var(--fd-pine-600);border-color:var(--fd-pine-600);color:var(--fd-on-pine)}
button.primary:hover{background:var(--fd-pine-hover);border-color:var(--fd-pine-hover)}
:focus-visible{outline:3px solid var(--fd-pine-600);outline-offset:2px}
.status{display:flex;align-items:center;gap:8px;justify-content:center;color:var(--fd-ink-secondary);font-size:.875rem;text-align:center}
.dot{flex:none;width:8px;height:8px;border-radius:50%;background:var(--fd-pine-live)}
@media (prefers-reduced-motion:no-preference){@keyframes b{0%,100%{opacity:.55}50%{opacity:1}}.dot{animation:b var(--fd-dur-pulse) var(--fd-ease-breath) infinite}}
progress{appearance:none;-webkit-appearance:none;border:0;border-radius:var(--fd-radius-pill);background:var(--fd-inset);overflow:hidden;height:6px;width:100%}
progress::-webkit-progress-bar{background:var(--fd-inset)}
progress::-webkit-progress-value{background:var(--fd-pine-600);border-radius:var(--fd-radius-pill)}
progress::-moz-progress-bar{background:var(--fd-pine-600);border-radius:var(--fd-radius-pill)}
.count{display:flex;justify-content:space-between;gap:12px;font-size:.8125rem;font-variant-numeric:tabular-nums}
.ask{display:flex;flex-direction:column;gap:8px;background:var(--fd-inset);border-radius:var(--fd-radius-tray);padding:14px}
.knock{background:var(--fd-amber-bg);color:var(--fd-amber-ink);border-radius:var(--fd-radius-tray);padding:12px;display:flex;flex-direction:column;gap:8px}
.err{color:var(--fd-danger-ink);font-size:.8125rem}
label{font-size:.8125rem;font-weight:600}
.card-title{font-weight:650}
.card[data-state=problem] p{color:var(--fd-danger-ink)}
.hint{color:var(--fd-ink-muted);font-size:.8125rem}
.actions{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.files.devs{max-height:none}
.files li.dev{flex-wrap:wrap;align-items:center}
.files li.dev .n{flex:1;min-width:0}
.sw{display:flex;align-items:center;gap:10px;width:100%;font-weight:500;cursor:pointer}
.sw input{appearance:none;-webkit-appearance:none;flex:none;position:relative;width:40px;height:24px;margin:0;border-radius:var(--fd-radius-pill);border:1px solid var(--fd-border-strong);background:var(--fd-inset);cursor:pointer;transition:background var(--fd-dur-fade) var(--fd-ease),border-color var(--fd-dur-fade) var(--fd-ease)}
.sw input::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:var(--fd-ink-secondary);transition:transform var(--fd-dur-fade) var(--fd-ease)}
.sw input:checked{background:var(--fd-pine-600);border-color:var(--fd-pine-600)}
.sw input:checked::after{transform:translateX(16px);background:var(--fd-on-pine)}
@media (prefers-reduced-motion:reduce){.sw input,.sw input::after{transition:none}}
.dev .help{width:100%}
[hidden]{display:none!important}
`;

/** The sentences the page shows about saved devices: the site's own where they fit (the same words as on the site), and the app's where they do not. */
const WORDS = {
  remember: SAVED.remember,
  hint: SAVED.rememberHint,
  nameLabel: SAVED.nameLabel,
  nameHelp: SAVED.nameHelp,
  ok: SAVED.ok,
  cancel: SAVED.cancel,
  noThanks: SAVED.noThanks,
  tryAgain: SAVED.tryAgain,
  waiting: SAVED.waiting,
  savedTitle: SAVED.savedTitle,
  panelTitle: APP_SAVED.panelTitle,
  panelHelp: APP_SAVED.panelHelp,
  forget: APP_SAVED.forget,
  forgetPrefix: APP_SAVED.forgetLabel(''),
  always: APP_SAVED.always,
  alwaysHelp: APP_SAVED.alwaysHelp,
  accept: APP_SAVED.accept,
  declineOffer: APP_SAVED.noThanks,
};

const SCRIPT = `
'use strict';
const T = ${JSON.stringify(WORDS)};
const NAME_MAX = ${DEVICE_NAME_MAX};
const base = location.pathname.replace(/[^/]*$/, '');
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
let last = ''; let lastPhase = '';
async function act(body) {
  const res = await fetch(base + 'act', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return res.json().catch(() => ({ ok: false }));
}
function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
function list(items, more) {
  const ul = el('ul', 'files');
  for (const it of items) { const li = el('li'); li.append(el('span', 'n', it.name), el('span', 's', it.size)); ul.append(li); }
  if (more > 0) { const li = el('li'); li.append(el('span', 'n', 'and ' + more + ' more')); ul.append(li); }
  return ul;
}
function share(s) {
  const box = el('div', 'share');
  const top = el('div', 'top');
  const qr = el('div', 'qr'); qr.innerHTML = s.qr; // made by the program from the link: only path letters and digits
  const side = el('div', 'side');
  side.append(el('div', 'small', 'Scan with a phone camera, or type this code on the Files Direct page'), el('div', 'code', s.code));
  top.append(qr, side);
  const row = el('div', 'row');
  const inp = el('input'); inp.type = 'text'; inp.readOnly = true; inp.value = s.link; inp.setAttribute('aria-label', 'Link to share');
  const copy = el('button', '', 'Copy');
  copy.onclick = async () => { try { await navigator.clipboard.writeText(s.link); copy.textContent = 'Copied'; } catch { inp.select(); } setTimeout(() => (copy.textContent = 'Copy'), 1500); };
  row.append(inp, copy);
  box.append(top, row);
  return box;
}
function status(text, live) { const d = el('div', 'status'); if (live) d.append(el('span', 'dot')); d.append(el('span', '', text)); return d; }
function mark(kind) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 20 20'); svg.setAttribute('width', '20'); svg.setAttribute('height', '20'); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path'); path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'currentColor'); path.setAttribute('stroke-width', '2'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('d', kind === 'ok' ? 'M4.5 10.5l3.5 3.5 7.5-8' : 'M10 5v6M10 14.5v.5');
  svg.append(path); return svg;
}
function head(title, sub, tile) { const h = el('div', 'head'); if (tile) { const t = el('div', 'tile' + (tile === 'bad' ? ' bad' : '')); t.append(mark(tile)); h.append(t); } h.append(el('h1', '', title)); if (sub) h.append(el('div', 'sub', sub)); return h; }
function actions(...b) { const a = el('div', 'actions'); a.append(...b); return a; }
function button(text, cls, fn) { const b = el('button', cls, text); b.onclick = fn; return b; }

function devices(list) {
  const box = el('div', 'ask');
  box.append(el('h2', '', T.panelTitle), el('div', 'small', T.panelHelp));
  const ul = el('ul', 'files devs');
  for (const d of list) {
    const li = el('li', 'dev'); li.append(el('span', 'n', d.name));
    const b = button(T.forget, '', () => act({ do: 'forget', id: d.id })); b.setAttribute('aria-label', T.forgetPrefix + d.name);
    li.append(b);
    // "Always accept from this device": a real switch (a checkbox with the switch role), named for the device, with what it means under it
    const sw = el('label', 'sw'); const box = el('input'); box.type = 'checkbox'; box.setAttribute('role', 'switch'); box.checked = d.always === true;
    box.id = 'always-' + d.id; box.setAttribute('data-keep', box.id); box.setAttribute('aria-label', T.always + ': ' + d.name); box.setAttribute('aria-describedby', 'always-help-' + d.id);
    box.onchange = () => act({ do: 'always', id: d.id, on: box.checked });
    sw.append(box, el('span', '', T.always));
    const help = el('div', 'small help', T.alwaysHelp); help.id = 'always-help-' + d.id;
    li.append(sw, help); ul.append(li);
  }
  box.append(ul);
  return box;
}

function nameField(start) {
  const input = el('input'); input.type = 'text'; input.id = 'device-name'; input.value = start; input.maxLength = NAME_MAX; input.autocomplete = 'off'; input.spellcheck = false;
  const label = el('label', '', T.nameLabel); label.htmlFor = 'device-name';
  return { input, parts: [label, input, el('div', 'hint', T.nameHelp)] };
}

// "Remember this device", in the room: the same questions and words as on the site. The program does the remembering; the page only shows the question and says what was pressed.
function remember(r) {
  if (r.state === 'idle') {
    const box = el('div', 'ask');
    const b = button(T.remember, '', () => act({ do: 'remember' })); b.id = 'remember';
    box.append(b, el('div', 'hint', T.hint));
    return box;
  }
  const c = el('section', 'ask card'); c.id = 'remember-card'; c.dataset.state = r.state; c.setAttribute('aria-live', 'polite');
  if (r.state === 'form' || r.state === 'asked') {
    const f = nameField(r.start);
    const go = () => act({ do: 'remember-ok', name: f.input.value });
    f.input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    c.append(el('p', 'card-title', T.remember));
    if (r.state === 'asked') c.append(el('p', '', r.text));
    c.append(...f.parts, actions(button(T.ok, 'primary', go), r.state === 'form' ? button(T.cancel, '', () => act({ do: 'remember-cancel' })) : button(T.noThanks, '', () => act({ do: 'remember-no' }))));
  } else if (r.state === 'waiting') c.append(el('p', 'card-title', T.remember), el('p', '', T.waiting));
  else if (r.state === 'saved') c.append(el('p', 'card-title', T.savedTitle), el('p', '', r.text));
  else { const t = el('p', '', r.text); t.setAttribute('role', 'alert'); c.append(t); if (r.again) c.append(actions(button(T.tryAgain, '', () => act({ do: 'remember-again' })))); }
  return c;
}

function home(s) {
  const p = el('div', 'parcel');
  p.append(head('Files Direct', 'Send files and folders straight to another device. Nothing is kept on our servers.'));
  p.append(el('div', 'sub', 'To send, right-click files or a folder and choose "Send with Files Direct". Here you can ask someone for files, or take files from a link or code.'));
  const ask = el('div', 'ask');
  ask.append(el('h2', '', 'Ask someone for files'), el('div', 'small', 'They get a link. The files come to your Downloads folder.'));
  const note = el('input'); note.type = 'text'; note.maxLength = ${ASK_NOTE_MAX_CHARS}; note.placeholder = 'What you need, for them to read (optional)'; note.setAttribute('aria-label', 'What you need');
  ask.append(note, actions(button('Ask for files', 'primary', () => act({ do: 'ask', note: note.value }))));
  const rec = el('div', 'ask');
  rec.append(el('h2', '', 'Receive with a link or code'));
  const t = el('input'); t.type = 'text'; t.placeholder = 'Paste the link or type the nine digits'; t.setAttribute('aria-label', 'Link or code');
  const err = el('div', 'err'); err.hidden = true; err.setAttribute('role', 'alert');
  const go = async () => { const r = await act({ do: 'receive', target: t.value }); if (!r.ok) { err.textContent = r.error || 'That did not work.'; err.hidden = false; } };
  t.onkeydown = (e) => { if (e.key === 'Enter') go(); };
  rec.append(t, err, actions(button('Receive', 'primary', go)));
  p.append(ask, rec);
  if (s.devices && s.devices.length) p.append(devices(s.devices));
  p.append(el('div', 'small', 'Saved files go to ' + s.where + '. Nothing is replaced.'), actions(button('Close', '', () => act({ do: 'close' }))));
  return p;
}

function room(s) {
  const p = el('div', 'parcel');
  const live = s.phase === 'waiting' || s.phase === 'connecting' || s.phase === 'transferring';
  if (s.phase === 'done' || s.phase === 'failed' || s.phase === 'cancelled') {
    p.append(head(s.title, s.message, s.phase === 'done' ? 'ok' : 'bad'));
    if (s.items.length) p.append(list(s.items, s.more));
    if (s.remember) p.append(remember(s.remember));
    p.append(actions(button('Close', 'primary', () => act({ do: 'close' }))));
    return p;
  }
  p.append(head(s.title, s.sub));
  if (s.items.length) p.append(list(s.items, s.more));
  if (s.offer && s.why) p.append(el('div', 'sub why', s.why));
  if (s.phase === 'waiting' && s.link) p.append(share(s));
  if (s.knock) {
    const k = el('div', 'knock'); k.setAttribute('role', 'alert');
    k.append(el('div', '', 'Someone typed your code. Only let them in if you know who it is.'), actions(button('Turn away', '', () => act({ do: 'turn-away' })), button('Let them in', 'primary', () => act({ do: 'allow' }))));
    p.append(k);
  }
  if (s.phase === 'transferring') {
    const pr = el('progress'); pr.max = s.progress.total || 1; pr.value = s.progress.done;
    pr.setAttribute('aria-label', 'Progress');
    const c = el('div', 'count'); c.append(el('span', '', s.progressText), el('span', '', s.progressFile));
    p.append(pr, c);
  } else p.append(status(s.status, live));
  if (s.offer) p.append(actions(button(T.declineOffer, '', () => act({ do: 'no-thanks' })), button(T.accept, 'primary', () => act({ do: 'accept' }))));
  if (s.remember) p.append(remember(s.remember));
  p.append(actions(button('Cancel', '', () => act({ do: 'cancel' }))));
  return p;
}

function draw(s) {
  const key = JSON.stringify(s);
  if (key === last) return;
  const typing = document.activeElement && document.activeElement.tagName === 'INPUT' && !document.activeElement.readOnly;
  if (typing && s.phase === 'home' && last.indexOf('"phase":"home"') >= 0) return; // do not take the page from under a person who is typing
  // nor from under a person who is typing a name for this device, while the room goes on
  if (typing && document.activeElement.id === 'device-name' && s.remember && (s.remember.state === 'form' || s.remember.state === 'asked') && lastPhase === s.phase) return;
  const before = last;
  last = key; lastPhase = s.phase;
  const keep = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-keep');
  const main = $('main'); clear(main);
  main.append(s.phase === 'home' ? home(s) : room(s));
  if (keep) { const again = document.getElementById(keep); if (again) again.focus(); }
  const nameBox = $('device-name'); if (nameBox && before.indexOf('"remember":{"state":"' + (s.remember && s.remember.state) + '"') < 0) { nameBox.focus(); nameBox.select(); }
  // only the closing screens take the focus: a stray key must never answer "let them in"
  const f = main.querySelector('button.primary'); if (f && (s.phase === 'done' || s.phase === 'failed' || s.phase === 'cancelled')) f.focus();
}
async function tick() {
  try { const res = await fetch(base + 'state', { cache: 'no-store' }); if (res.ok) draw(await res.json()); } catch { /* the program has gone: nothing more to show */ }
}
tick(); setInterval(tick, 500);
`;

/** The page, for one token. `nonce` is made again for every load; the page's own style and script are the only ones its policy allows. */
export function windowPage(nonce: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<title>Files Direct</title>
<style nonce="${nonce}">${rootVars()}${CSS}html{background:var(--fd-canvas)}</style>
</head>
<body>
<main id="main"></main>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>
`;
}

/** The policy sent with the page: nothing from anywhere else, no frames, no forms, and only this page's own requests. */
export const windowPolicy = (nonce: string): string =>
  `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
