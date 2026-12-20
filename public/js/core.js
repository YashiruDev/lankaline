// Shared helpers, API client, dates and the hash router.
const $ = (id) => document.getElementById(id);
const SITE = window.SITE || {};
const CITIES = ['Colombo', 'Kandy', 'Galle', 'Jaffna', 'Ella', 'Matara', 'Trincomalee', 'Batticaloa', 'Anuradhapura', 'Nuwara Eliya'];
const lkr = (n) => 'LKR ' + Number(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// GET by default, POST when a body is given. Throws Error(message) with .data from the server.
async function api(url, body) {
  const r = await fetch(url, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Please try again.'), { data: j });
  return j;
}

// ----- dates (Sri Lanka time) -----
const fmtYMD = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(d);
const today = () => fmtYMD(new Date());
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const fmtDate = (ymd, long) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' });
function arrival(departs, hours) {
  const [h, m] = departs.split(':').map(Number), t = h * 60 + m + Math.round(hours * 60);
  return { time: String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'), nextDay: t >= 1440 };
}

// ----- device storage (never required; may be blocked) -----
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

// ----- confirm dialog -----
let askBack = null;
function ask(title, msg, yes, no, fn) {
  askBack = document.activeElement;
  $('askt').textContent = title; $('askm').textContent = msg; $('asky').textContent = yes; $('askn').textContent = no;
  $('ask').hidden = false; $('askn').focus();
  const done = () => { $('ask').hidden = true; askBack && askBack.focus && askBack.focus(); };
  $('asky').onclick = () => { done(); fn(); };
  $('askn').onclick = done;
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('ask').hidden) $('askn').click(); });

// ----- steps bar -----
const STEPS = ['Search', 'Choose bus', 'Seats & details', 'Ticket'];
document.querySelectorAll('.steps').forEach((ol) => {
  const n = Number(ol.dataset.step);
  ol.innerHTML = STEPS.map((s, i) => `<li class="${i + 1 < n ? 'done' : i + 1 === n ? 'now' : ''}"${i + 1 === n ? ' aria-current="step"' : ''}><span>${i + 1 < n ? '✓' : i + 1}</span><b class="lbl">${s}</b></li>`).join('');
});

// ----- router: #/home, #/results?from=&to=&date=, #/seats/12, #/ticket/LL-ABC123, #/bookings, #/help -----
const pages = {};
const nav = (path, q) => { location.hash = '/' + path + (q ? '?' + new URLSearchParams(q) : ''); };
async function route() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const [name, arg] = (path || 'home').split('/');
  const page = pages[name] ? name : 'home';
  document.querySelectorAll('.page').forEach((p) => { p.hidden = p.id !== 'p-' + page; });
  document.body.dataset.page = page;
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === page));
  scrollTo(0, 0);
  document.title = ({ home: 'Lankaline · Sri Lanka bus booking', results: 'Choose a bus', seats: 'Choose your seats', ticket: 'Your ticket', bookings: 'My bookings', help: 'Help' }[page]) + (page === 'home' ? '' : ' · Lankaline');
  await pages[page](arg, Object.fromEntries(new URLSearchParams(qs || '')));
}
addEventListener('hashchange', route);
