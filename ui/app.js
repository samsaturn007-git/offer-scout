'use strict';
const $ = (id) => document.getElementById(id),
  modal = $('modal'),
  icon = (n) => icons[n] || '';
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const bridge = (action, data = {}) =>
  window.webkit.messageHandlers.scout.postMessage({ action, ...data });
let db = { accounts: [], hours: 0, last: 0 },
  filter = 0,
  busy = false,
  selected = null,
  toastTimer,
  fault = false,
  current = null,
  stop = false;
const views = ['All accounts', 'With offers', 'Needs attention'];
const checked = (a) => a.checked || 0;
const deals = (a) => a.offers.filter((o) => o.plan !== 'Go');
const unique = (a) => [...new Set(deals(a).map((o) => o.plan))];
const attention = (a) => a.state !== 'ready';
const within = (a) => [true, deals(a).length > 0, attention(a)][filter];
const status = {
  new: 'Sign in to connect',
  login: 'Sign in again',
  review: 'Review plans',
  verify: 'Verify in ChatGPT',
  unreadable: 'Check plan layout',
  network: 'Connection failed',
  timeout: 'Page timed out',
  partial: 'Some plans unchecked',
  ready: 'Checked',
  busy: 'Try again',
  invalid: 'Invalid profile',
};
function when(t) {
  if (!t) return 'Never';
  let dt = Date.now() - t;
  if (dt < 60000) return 'Just now';
  if (dt < 3600000) return Math.floor(dt / 60000) + 'm ago';
  if (dt < 86400000) return Math.floor(dt / 3600000) + 'h ago';
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
const time = (t) => (t ? new Date(t).toLocaleString() : 'Never');
function toast(s) {
  clearTimeout(toastTimer);
  $('toast').textContent = s;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3200);
}
function notice(s, warn = false) {
  $('notice').className = warn ? 'warn' : '';
  $('notice').hidden = false;
  $('notice').innerHTML =
    icon(warn ? 'circle-alert' : 'circle-check') +
    `<div class="flex">${esc(s)}</div><button class="close" data-do="hide">${icon('x')}</button>`;
}
async function save() {
  if (fault) return false;
  try {
    const r = await bridge('save', { value: db });
    if (r.error) throw Error(r.error);
    return true;
  } catch (e) {
    notice('Couldn’t save changes. ' + e.message, true);
    return false;
  }
}
let scanIndex = 0,
  scanTotal = 0;
const themes = ['system', 'light', 'dark'];
const names = { system: 'System', light: 'Light', dark: 'Dark' };
function styleTheme() {
  const choice = themes.includes(db.theme) ? db.theme : 'system';
  document.documentElement.dataset.theme =
    choice === 'system'
      ? matchMedia('(prefers-color-scheme:dark)').matches
        ? 'dark'
        : 'light'
      : choice;
  $('theme').innerHTML = icon({ system: 'sun-moon', dark: 'moon', light: 'sun' }[choice]);
  $('theme').title = 'Appearance · ' + names[choice];
}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', styleTheme);
function chooseTheme() {
  show(
    'Appearance',
    `<p>Choose a look for the dashboard. System follows your Mac’s appearance.</p>
    <div class="swatches">${themes.map((t) => `<button class="scheme ${t}" data-do="settheme" data-theme="${t}" aria-pressed="${(db.theme || 'system') === t}"><span class="sample"><i></i><i></i></span>${names[t]}</button>`).join('')}</div>`,
  );
}
function render() {
  styleTheme();
  const a = db.accounts,
    count = a.filter((x) => deals(x).length).length;
  const counts = [a.length, count, a.filter(attention).length];
  $('nav').innerHTML = views
    .map(
      (s, i) =>
        `<button data-do="view" data-id="${i}" aria-pressed="${i === filter}" class="nav ${i === filter ? 'on' : ''}">${s}<span class="count">${counts[i]}</span></button>`,
    )
    .join('');
  const scanning = busy && !connecting && current;
  const last = Math.max(db.last || 0, ...a.map(checked));
  const heading = connecting
    ? 'Connecting account…'
    : scanning
      ? `Checking account ${scanIndex} of ${scanTotal}`
      : !a.length
        ? 'Find your first offer'
        : count
          ? `${count} account${count === 1 ? '' : 's'} with offers`
          : counts[2] === a.length
            ? 'Check your accounts'
            : 'No offers detected';
  $('heading').textContent = heading;
  document.querySelector('.watch').disabled = busy;
  $('watchState').textContent =
    db.hours === 24 ? 'Daily checks' : db.hours ? 'Every ' + db.hours + ' hours' : 'Auto-check off';
  $('stamp').textContent = connecting
    ? 'Continue in the sign-in window'
    : scanning
      ? current.email
      : !a.length
        ? 'Sign in to get started'
        : last
          ? 'Last check · ' + when(last)
          : 'No checks yet';
  $('stamp').title = last ? time(last) : '';
  $('coverage').textContent = a.length
    ? `${a.length} account${a.length === 1 ? '' : 's'} on this Mac`
    : 'English plan cards';
  $('progress').hidden = !scanning;
  if (scanning) {
    $('progress').max = scanTotal;
    $('progress').value = scanIndex - 0.5;
  }
  $('check').disabled = !busy && a.length > 0 && !a.some((x) => x.linked);
  const start = !a.length && !busy;
  $('check').dataset.do = start ? 'add' : 'check';
  $('check').innerHTML = busy
    ? icon('x') + 'Stop'
    : start
      ? icon('arrow-right') + 'Get started'
      : icon('refresh-cw') + 'Check all';
  document.querySelector('header .primary').disabled = busy;
  $('summary').classList.toggle('welcome', !a.length);
  setupBar();
  $('tools').hidden = !a.length;
  bridge('badge', { count });
  table();
}
function table() {
  const term = key($('query').value);
  const focusIndex = document.activeElement.closest('.entry')?.dataset.id;
  const rows = db.accounts.filter(
    (a) =>
      within(a) &&
      key(a.email + ' ' + (a.address || '')).includes(term) &&
      (!$('plan').value || unique(a).includes($('plan').value)),
  );
  $('list').className = rows.length ? '' : 'start';
  if (!db.accounts.length && connecting) {
    $('list').innerHTML =
      '<div class="empty"><span class="done-icon">' +
      icon('shield-check') +
      '</span><h2>Continue in ChatGPT</h2><p>Use the separate sign-in window. Your plans will be checked automatically.</p><button data-do="focus">Show sign-in window</button></div>';
    return;
  }
  if (!db.accounts.length) {
    $('list').innerHTML = `<div class="intro">${[
      [
        'user-round-plus',
        'Connect an account',
        'Sign in directly on ChatGPT. Each account has its own session.',
      ],
      ['scan-line', 'Check your plans', 'We’ll look for trials and discounts on the plans you can see.'],
      ['clock-3', 'Stay up to date', 'Set a schedule to refresh your results while the app is open.'],
    ]
      .map(
        ([symbol, title, copy]) =>
          `<div><span class="intro-icon">${icon(symbol)}</span><h3>${title}</h3><p>${copy}</p></div>`,
      )
      .join('')}</div>`;
    return;
  }
  if (!rows.length) {
    const message =
      term || $('plan').value
        ? 'No matching accounts'
        : filter === 1
          ? 'No offers detected'
          : filter === 2
            ? 'All accounts are up to date'
            : 'No accounts in this view';
    $('list').innerHTML =
      `<div class="empty"><span class="intro-icon">${icon(filter === 2 && !term ? 'circle-check' : 'search')}</span><h3>${message}</h3><button class="link" data-do="view" data-id="0">Show all accounts</button></div>`;
    return;
  }
  const caret = icon('chevron-right');
  $('list').innerHTML =
    `<div class="grid labels"><span>Account</span><span>Plans checked</span><span>Offers</span><span>Last check</span></div>` +
    rows
      .map((a) => {
        const i = db.accounts.indexOf(a),
          os = deals(a),
          isCurrent = current === a;
        const address = a.address && a.address !== a.email ? a.address : '';
        const initials =
          a.email
            .split('@')[0]
            .split(/[. _-]+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((x) => x[0])
            .join('') || a.email[0];
        const lastKnown = a.checked && attention(a) && a.state !== 'partial';
        const result = os.length
          ? os
              .map((o) => `<div class="pill">${icon('tag')}${esc(o.plan)} · ${esc(o.deal)}</div>`)
              .join('')
          : `<span class="quiet">${a.checked ? 'No offer seen' : 'Unchecked'}</span>`;
        const subtitle = isCurrent
          ? 'Checking…'
          : attention(a)
            ? status[a.state] || 'Review account'
            : address;
        const plans = a.plans.length ? a.plans.map(esc).join(' · ') : '—';
        return `<button type="button" class="grid entry" data-do="inspect" data-id="${i}" ${busy ? 'disabled' : ''}>
      <span class="account"><span class="avatar a${i % 5}">${esc(initials)}</span><span class="identity"><span class="email" title="${esc(a.email)}">${esc(a.email)}</span>
      ${subtitle ? `<small class="${isCurrent ? 'active' : attention(a) ? 'attention' : ''}">${isCurrent ? icon('refresh-cw') : attention(a) ? icon('circle-alert') : ''}${esc(subtitle)}</small>` : ''}</span></span>
      <span class="plans">${plans}</span><span class="status">${result}${lastKnown ? '<small>Last known result</small>' : a.state === 'partial' ? '<small>Partial check</small>' : ''}</span>
      <span class="last" title="${time(checked(a))}">${when(checked(a))}</span><span class="open" aria-label="View account">${caret}</span>
    </button>`;
      })
      .join('');
  if (focusIndex) $('list').querySelector(`[data-id="${focusIndex}"]`)?.focus({ preventScroll: true });
}

const close = `<button class="close" aria-label="Close" data-do="close">${icon('x')}</button>`;
function show(title, html, wide = false) {
  $('toast').hidden = true;
  modal.className = wide ? 'wide' : '';
  modal.innerHTML =
    `<div class="row"><h2 id="dialogTitle" class="flex">${esc(title)}</h2>${close}</div>` + html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function view(i) {
  filter = i;
  $('query').value = '';
  $('plan').value = '';
  render();
  $('list').scrollTop = 0;
}
let connecting = false;
const queue = () => db.queue || [];
const key = (s) => s.trim().toLowerCase();
const reserved = (s, except) =>
  db.accounts.some((a) => a !== except && key(a.email) === key(s)) ||
  queue().some((q) => key(q) === key(s));
const validLabel = (s) =>
  !!s.trim() && s.length <= 254 && !/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/.test(s);
function spareLabel() {
  let i = db.accounts.length + 1;
  while (reserved('Account ' + i)) i++;
  return 'Account ' + i;
}
function uniqueID() {
  const buf = crypto.getRandomValues(new Uint8Array(16));
  buf[6] = (buf[6] & 15) | 64;
  buf[8] = (buf[8] & 63) | 128;
  return Array.from(
    buf,
    (n, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + n.toString(16).padStart(2, '0'),
  ).join('');
}
function setupBar() {
  const bar = $('setupbar'),
    btn = $('several');
  btn.disabled = busy;
  btn.innerHTML =
    icon('user-round-plus') + (queue().length ? 'Setup list (' + queue().length + ')' : 'Add several');
  bar.hidden = !connecting && !queue().length && !db.pending;
  if (bar.hidden) return;
  const pending = db.pending;
  const label = pending?.email || queue()[0] || '';
  const title = connecting
    ? 'Sign in to ChatGPT'
    : pending
      ? 'Finish connecting'
      : queue().length + ' waiting for sign-in';
  bar.innerHTML =
    icon(connecting ? 'refresh-cw' : 'users') +
    `<div class="flex"><b>${title}</b><small>${esc(label)}</small></div>` +
    (connecting
      ? `<button data-do="focus">Show sign-in ${icon('arrow-up-right')}</button>`
      : `<button class="link" data-do="${pending ? 'discard' : 'several'}">${pending ? 'Discard' : 'Edit list'}</button><button class="primary" data-do="resume">Continue ${icon('arrow-right')}</button>`);
}
function several() {
  if (db.pending) {
    resumePrompt();
    return;
  }
  show(
    queue().length ? 'Your setup list' : 'Add several accounts',
    `<p>Paste email addresses separated by spaces, commas or new lines. You’ll sign in to each account in its own window.</p>
    <textarea id="batch" rows="5" placeholder="personal@example.com&#10;work@example.com" aria-label="Account emails" spellcheck="false" autocomplete="off"></textarea>
    <div class="row"><small id="batchcount" class="flex"></small><button class="link" data-do="clearbatch">Clear</button></div>
    <div class="error" id="error"></div>
    <div class="note">${icon('lock-keyhole')}<div>Only enter email addresses here. Sign in on ChatGPT itself. You can pause between accounts and return later.</div></div>
    <div class="bottom">${queue().length ? '<button class="link danger" data-do="endqueue">Clear list</button>' : ''}<span class="flex"></span><button data-do="close">Cancel</button><button id="start" class="primary" data-do="start">Start setup</button></div>`,
  );
  if (!db.configured)
    $('batch').insertAdjacentHTML(
      'beforebegin',
      '<label class="row"><input id="dailyBatch" type="checkbox" checked>Check daily while the app is open</label><p class="small">Use automated checks only where permitted by <button class="link" data-do="terms">OpenAI’s terms</button>.</p>',
    );
  $('batch').value = queue().join('\n');
  $('batch').oninput = parseQueue;
  parseQueue();
  $('batch').focus();
}
function parseQueue() {
  const original = $('batch')
    .value.trim()
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map(key);
  const emails = [...new Set(original)].filter(
    (s) => !db.accounts.some((a) => key(a.email) === s || key(a.address || '') === s),
  );
  const invalid = emails.filter(
    (s) => !validLabel(s) || !/^[a-z0-9.!#$%&'*+/=?^_~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s),
  ).length;
  const count = emails.length - invalid,
    skipped = original.length - emails.length;
  $('error').textContent = invalid
    ? 'Check ' + invalid + ' invalid ' + (invalid === 1 ? 'address.' : 'addresses.')
    : '';
  $('batchcount').textContent = count + ' ready' + (skipped ? ' · ' + skipped + ' already listed' : '');
  $('start').disabled = !count || !!invalid;
  $('start').textContent = count ? 'Start setup (' + count + ')' : 'Start setup';
  return invalid ? [] : emails;
}
function endQueue() {
  db.queue = [];
  db.total = 0;
  save();
  modal.close();
  render();
}
function resumePrompt() {
  show(
    'Finish connecting',
    `<p>Resume the sign-in for <b>${esc(db.pending.email)}</b> or discard this unfinished browser profile.</p><div class="bottom"><button class="link danger" data-do="discard">Discard</button><span class="flex"></span><button class="primary" data-do="resume">Resume sign-in</button></div>`,
  );
}
async function dropPending() {
  if (!db.pending) return true;
  const r = await bridge('remove', { id: db.pending.id }).catch(() => ({
    error: 'Could not clear the unfinished session. Try again.',
  }));
  if (r.error || r.state) {
    notice(r.error || 'Couldn’t clear the session. Try again.', true);
    return false;
  }
  delete db.pending;
  await save();
  return true;
}
function add() {
  if (db.pending) {
    resumePrompt();
    return;
  }
  if (!db.configured) {
    show(
      'Sign in once per account',
      `<p>Sign in directly on ChatGPT. Offer Scout checks the plans you can see and keeps each browser session separate on this Mac.</p>
    <label class="row section"><input type="checkbox" id="daily" checked>Check daily while Offer Scout is open</label>
    <p class="small"><button class="link" data-do="terms">OpenAI’s terms</button> restrict automated data extraction. Only use automated checks where permitted.</p>
    <div class="bottom"><button data-do="close">Cancel</button><button class="primary" data-do="first">Sign in to ChatGPT ${icon('arrow-right')}</button></div>`,
    );
    return;
  }
  connect(false);
}
async function connect(queued) {
  if (busy || fault) return;
  modal.close();
  $('notice').hidden = true;
  const fresh = !db.pending;
  const a = db.pending || {
    id: uniqueID(),
    email: queued ? queue()[0] : spareLabel(),
    queued,
    linked: false,
    offers: [],
    plans: [],
    state: 'new',
    checked: 0,
  };
  queued = !!a.queued;
  const step = queued ? `Account ${db.total - queue().length + 1} of ${db.total}` : 'Connect account';
  db.pending = a;
  current = a;
  busy = true;
  connecting = true;
  stop = false;
  render();
  if (!(await save())) {
    busy = false;
    connecting = false;
    current = null;
    render();
    return;
  }
  if (stop) {
    await dropPending();
    busy = false;
    connecting = false;
    current = null;
    render();
    return;
  }
  const r = await bridge('browser', { email: a.email, id: a.id, mode: 'login', step, fresh }).catch(
    () => ({ state: 'network' }),
  );
  if (stop || r.state === 'cancelled') {
    const dropped = await dropPending();
    busy = false;
    connecting = false;
    current = null;
    render();
    if (dropped)
      toast(queued ? 'Setup paused. Your list is saved.' : 'Sign-in canceled. No account added.');
    return;
  }
  busy = false;
  connecting = false;
  current = null;
  if (!['ready', 'partial'].includes(r.state) && (!r.signedIn || r.state === 'login')) {
    render();
    show(
      'Sign-in incomplete',
      `<p>${esc(status[r.state] || 'ChatGPT didn’t confirm sign-in')}. Resume the same window to finish. Your account list hasn’t changed.</p><div class="bottom"><button class="link" data-do="discard">Discard</button><span class="flex"></span><button data-do="close">Later</button><button class="primary" data-do="resume">Resume sign-in</button></div>`,
    );
    return;
  }
  const suggestion = key(r.suggestion || '');
  if (suggestion && validLabel(suggestion) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(suggestion)) {
    const duplicate = db.accounts.find((x) => [key(x.email), key(x.address || '')].includes(suggestion));
    if (duplicate) {
      busy = true;
      const dropped = await dropPending();
      busy = false;
      render();
      if (!dropped) return;
      selected = duplicate;
      show(
        'Already connected',
        `<p>${esc(suggestion)} is already saved. We kept the original session and discarded the new one.</p><div class="bottom"><button data-do="back">View account</button><button class="primary" data-do="${queued ? 'resume' : 'add'}">Sign in to another</button></div>`,
      );
      return;
    }
    a.address = suggestion;
    if (!queued || key(a.email) !== suggestion) a.email = suggestion;
  }
  const mismatch = queued && key(a.email) !== key(queue()[0]);
  if (queued && !mismatch) db.queue.shift();
  else if (a.address && queue().some((q) => key(q) === a.address))
    db.queue = queue().filter((q) => key(q) !== a.address);
  if (queued && !mismatch && !a.address) a.address = a.email;
  delete db.pending;
  delete a.queued;
  applyResult(a, r);
  db.accounts.unshift(a);
  view(0);
  if (!(await save())) return;
  connected(a, queued, mismatch);
}
function connected(a, queued, mismatch) {
  selected = a;
  const next = queued && queue().length;
  const explain = attention(a)
    ? 'The session is saved. You can retry the plan check from the dashboard.'
    : deals(a).length
      ? deals(a)
          .map((o) => o.plan + ' · ' + o.deal)
          .join(' / ')
      : 'No matching offer on ' + a.plans.join(', ') + '.';
  show(
    'Account added',
    `<div class="complete"><span class="done-icon">${icon('circle-check')}</span><div class="flex"><strong>${esc(a.email)}</strong><small>${esc(explain)}</small></div></div>
    <label class="caption" for="name">Display name</label>
    <input class="dialog-email" id="name" maxlength="254" spellcheck="false" autocomplete="off" value="${esc(a.email)}">
    <small>Optional. Choose a name you’ll recognize, like Work or Personal.</small>
    <div class="error" id="error"></div>
    ${next ? `<div class="section"><small>${mismatch ? 'The signed-in address was different. This address is still waiting.' : 'Next · ' + (db.total - next + 1) + ' of ' + db.total}</small><h3>${esc(queue()[0])}</h3></div>` : ''}
    <div class="bottom"><button data-do="done">${next ? 'Pause' : 'Done'}</button><button class="primary" data-do="${next ? 'next' : 'another'}">${next ? 'Sign in to next' : 'Add another'} ${icon('arrow-right')}</button></div>`,
  );
  $('name').onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finishLabel('done');
    }
  };
  $('name').select();
}
function rename() {
  show(
    'Rename account',
    `<p>Choose a display name for this Mac. Your ChatGPT login stays the same.</p><input class="dialog-email" id="name" aria-label="Display name" maxlength="254" value="${esc(selected.email)}"><div class="error" id="error"></div><div class="bottom"><button data-do="back">Cancel</button><button class="primary" data-do="done">Save name</button></div>`,
  );
  $('name').select();
  $('name').onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finishLabel('done');
    }
  };
}
function finishLabel(action) {
  const name = $('name').value.trim() || selected.email;
  if (
    !validLabel(name) ||
    db.accounts.some(
      (a) => a !== selected && [key(a.email), key(a.address || '')].includes(key(name)),
    ) ||
    (key(selected.email) !== key(name) && queue().some((q) => key(q) === key(name)))
  ) {
    $('error').textContent = 'Choose a different name. Each account needs its own label.';
    return;
  }
  if (!selected.address && selected.email.includes('@')) selected.address = selected.email;
  selected.email = name;
  save();
  modal.close();
  render();
  if (action === 'another') add();
  if (action === 'next') connect(true);
}
function inspect(a) {
  selected = a;
  const prices = a.plans
    .map(
      (name) =>
        '<div class="row result"><strong class="flex">' +
        esc(name) +
        (name === 'Business' && a.period ? ' · ' + esc(a.period) : '') +
        '</strong><span>' +
        esc(a.prices?.[name]?.join('  /  ') || 'Price unavailable') +
        '</span></div>',
    )
    .join('');
  const results = deals(a)
    .map(
      (o) =>
        `<div class="row result deal">${icon('tag')}<strong>${esc(o.plan)} · ${esc(o.deal)}</strong></div>`,
    )
    .join('');
  show(
    a.email,
    `<div class="row"><small class="flex">${a.address && a.address !== a.email ? esc(a.address) : 'Local profile'}</small><button class="link" data-do="rename">Rename</button></div><p>${esc(status[a.state] || 'Review account')} · Last successful check ${time(a.checked)}</p>
  ${a.plans.length ? '<h3 class="detail-heading">Prices shown</h3>' : ''}
  ${prices}
  ${results || (a.checked ? '<div class="note">No matching offer appeared on these plan cards.</div>' : '')}
  ${attention(a) ? `<div class="note warn">${icon('circle-alert')}<div>${a.state === 'login' || !a.linked ? 'Sign in to ChatGPT for this profile.' : 'Open ChatGPT and complete any verification. If the plan cards are missing, choose Upgrade plan from the profile menu.'} Then choose <b>Done & check</b>.${a.checked ? ' Previous results may be out of date.' : ''}</div></div>` : ''}
  <p>Verify the active account and final price in ChatGPT. Offers can change or require another eligibility check.</p>
  <div class="bottom"><button class="link danger" data-do="remove">${icon('trash-2')}Remove</button><span class="flex"></span>${a.linked ? '<button data-do="one">Check now</button>' : ''}<button class="primary" data-do="login">${a.linked ? 'Open ChatGPT' : 'Sign in'} ${icon('arrow-up-right')}</button></div>`,
  );
}
function applyResult(a, r) {
  if (r.state === 'cancelled') return;
  a.state = r.state || 'review';
  if (r.state === 'login') a.linked = false;
  else if (!['invalid', 'busy'].includes(r.state)) a.linked = true;
  if (!['ready', 'partial'].includes(r.state)) return;
  const valid = new Set(['Plus', 'Pro', 'Business', 'Edu', 'Enterprise']);
  const plans = r.plans.filter((x) => valid.has(x));
  if (!plans.length) {
    a.state = 'unreadable';
    return;
  }
  a.checked = Date.now();
  a.plans = plans;
  a.prices = r.prices || {};
  a.period = r.period || '';
  a.offers = r.offers.filter((o) => plans.includes(o.plan) && typeof o.deal === 'string');
}
async function run(group, mode = 'scan') {
  if (busy || !group.length || fault) return;
  modal.close();
  busy = true;
  stop = false;
  $('notice').hidden = true;
  scanIndex = 0;
  scanTotal = group.length;
  let issues = 0,
    found = 0;
  for (const a of group) {
    if (stop) break;
    scanIndex++;
    current = a;
    render();
    const r = await bridge('browser', { email: a.email, id: a.id, mode }).catch(() => ({
      state: 'network',
    }));
    if (stop || r.state === 'cancelled') {
      stop = true;
      if (mode === 'scan') db.enabledAt = Date.now();
      break;
    }
    applyResult(a, r);
    if (r.state !== 'ready') issues++;
    if (['ready', 'partial'].includes(r.state) && a.offers.length) found++;
    save();
  }
  busy = false;
  current = null;
  if (!stop && mode === 'scan' && db.accounts.every((x) => !x.linked || group.includes(x)))
    db.last = Date.now();
  save();
  render();
  if (stop) {
    notice('Check stopped. Completed results were saved.');
    return;
  }
  if (group.length === 1) {
    const a = group[0];
    notice(
      a.email +
        ' · ' +
        (attention(a)
          ? (status[a.state] || 'Review account') + '. Open the profile to retry.'
          : deals(a).length
            ? deals(a)
                .map((o) => o.plan + ' ' + o.deal)
                .join(', ')
            : 'No promotion seen on ' + a.plans.join(', ') + '.'),
      attention(a),
    );
  } else
    notice(
      `${group.length} profiles checked · ${found} with offers · ${db.accounts.filter(attention).length} need attention`,
      issues > 0,
    );
}
function settings() {
  show(
    'Automatic checks',
    `<p>Check saved sessions one at a time while Offer Scout is open and your Mac is awake. The Dock badge shows how many accounts have an offer in their last results.</p>
    <div class="section row"><strong class="flex">Check all signed-in profiles</strong><select id="hours"><option value="0">Off</option><option value="6">Every 6 hours</option><option value="12">Every 12 hours</option><option value="24">Every 24 hours</option></select></div>
    <p>Checks only look for plan cards. They stop at sign-in, verification or an unrecognized page. No offer is redeemed.</p>
    <p class="small">OpenAI’s terms restrict automated data extraction. Enable scheduled checks only if your use is permitted.</p>
    <div class="bottom"><button class="link" data-do="terms">Read terms ${icon('arrow-up-right')}</button><span class="flex"></span><button data-do="close">Cancel</button><button class="primary" data-do="prefs">Save</button></div>`,
  );
  $('hours').value = String(db.hours);
}
function help() {
  show(
    'How Offer Scout works',
    `<p><b>Connect.</b> Choose Add account and sign in directly in ChatGPT. Your plan check starts when the profile menu appears. If needed, choose I’m signed in. Name the account after the check, or choose the account row to rename it later.</p><p><b>Several accounts.</b> Paste email addresses into Add several. Sign in once per address in order. The list remembers where you paused. Labels help you track profiles. Verify the active account in ChatGPT.</p>
  <p><b>Check all.</b> Check saved profiles in sequence or set a schedule using the clock in the toolbar. Stay signed in until ChatGPT expires your session. The dashboard keeps your last successful results if a check fails.</p>
  <p><b>Review.</b> Select an account and choose Open ChatGPT to sign in again or open Upgrade plan yourself. Embedded browsers may be blocked by some sign-in providers. Complete any security checks yourself.</p>
  <p><b>Coverage.</b> English plan cards only. Go is excluded. Email-only deals, checkout-only offers, and unsupported page layouts can be missed. Always verify pricing and renewal terms at checkout.</p>
  <p>Anyone with access to your unlocked Mac may access these sessions. Remove a profile to clear its local browser data.</p>
  <div class="bottom"><button class="link" data-do="helpLink">OpenAI’s offer FAQ ${icon('arrow-up-right')}</button><span class="flex"></span><button data-do="close">Done</button></div>`,
  );
}
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-do]');
  if (!el || fault) return;
  const id = Number(el.dataset.id),
    name = el.dataset.do;
  if (
    busy &&
    !['check', 'hide', 'view', 'close', 'focus', 'theme', 'settheme', 'help', 'helpLink'].includes(name)
  )
    return;
  switch (name) {
    case 'theme':
      chooseTheme();
      break;
    case 'settheme':
      db.theme = el.dataset.theme;
      styleTheme();
      save();
      modal.close();
      break;
    case 'add':
      add();
      break;
    case 'first':
      db.configured = true;
      db.hours = $('daily').checked ? 24 : 0;
      db.enabledAt = Date.now();
      connect(false);
      break;
    case 'several':
      several();
      break;
    case 'clearbatch':
      $('batch').value = '';
      parseQueue();
      $('batch').focus();
      break;
    case 'endqueue':
      endQueue();
      break;
    case 'start': {
      const list = parseQueue();
      if (!list.length) return;
      db.queue = list;
      db.total = list.length;
      if (!db.configured) {
        db.hours = $('dailyBatch').checked ? 24 : 0;
        db.configured = true;
        db.enabledAt = Date.now();
      }
      connect(true);
      break;
    }
    case 'resume':
      connect(!!queue().length);
      break;
    case 'discard': {
      modal.close();
      busy = true;
      await dropPending();
      busy = false;
      render();
      break;
    }
    case 'focus':
      bridge('focus');
      break;
    case 'rename':
      rename();
      break;
    case 'done':
    case 'another':
    case 'next':
      finishLabel(name);
      break;
    case 'view':
      view(id);
      break;
    case 'inspect':
      inspect(db.accounts[id]);
      break;
    case 'close':
      modal.close();
      break;
    case 'hide':
      $('notice').hidden = true;
      break;
    case 'help':
      help();
      break;
    case 'terms':
      bridge('terms');
      break;
    case 'helpLink':
      bridge('help');
      break;
    case 'settings':
      settings();
      break;
    case 'prefs':
      db.configured = true;
      db.hours = Number($('hours').value);
      db.last = 0;
      db.enabledAt = 0;
      save();
      modal.close();
      render();
      window.tick();
      break;
    case 'login':
      run([selected], selected.linked ? 'open' : 'login');
      break;
    case 'one':
      run([selected]);
      break;
    case 'check':
      if (busy) {
        stop = true;
        bridge('stop');
      } else run(db.accounts.filter((a) => a.linked));
      break;
    case 'remove':
      show(
        'Remove this profile?',
        `<p>Clear the saved session, site data and results for ${esc(selected.email)} on this Mac? Your ChatGPT account will stay intact.</p><div class="error" id="error"></div><div class="bottom"><button data-do="back">Cancel</button><button class="danger" data-do="forget">Remove profile</button></div>`,
      );
      break;
    case 'back':
      inspect(selected);
      break;
    case 'forget': {
      const a = selected;
      el.disabled = true;
      busy = true;
      const res = await bridge('remove', { id: a.id }).catch(() => ({
        error: 'Could not clear this profile. Please retry.',
      }));
      busy = false;
      if (res.error) {
        notice(res.error, true);
        modal.close();
        break;
      }
      db.accounts = db.accounts.filter((x) => x !== a);
      modal.close();
      save();
      $('notice').hidden = true;
      view(0);
      break;
    }
  }
});
$('query').oninput = table;
$('plan').onchange = table;
document.querySelectorAll('[data-i]').forEach((el) => (el.innerHTML = icon(el.dataset.i)));
window.focusSearch = () => {
  if (!modal.open && !$('tools').hidden) {
    $('query').focus();
    $('query').select();
  }
};
document.addEventListener('keydown', (e) => {
  if (e.metaKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    window.focusSearch();
  }
  if (e.key === 'Escape' && document.activeElement === $('query')) {
    $('query').value = '';
    table();
    $('query').blur();
  }
});
window.startSetup = (multiple) => {
  if (busy || fault || modal.open) return;
  if (multiple) several();
  else add();
};
window.tick = () => {
  if (fault || busy || modal.open) return;
  if (
    db.hours &&
    Date.now() >= Math.max(db.last || 0, db.enabledAt || 0) + db.hours * 3600000 &&
    db.accounts.some((a) => a.linked)
  )
    run(db.accounts.filter((a) => a.linked));
  else render();
};
(async () => {
  try {
    const stored = await bridge('load');
    if (stored.error) throw Error(stored.error);
    Object.assign(db, stored);
    if (!Array.isArray(db.accounts)) throw Error('Unexpected account data.');
    render();
    tick();
  } catch (e) {
    fault = true;
    notice('Could not load local data. Please reopen Offer Scout. ' + e.message, true);
  }
})();
