// Seat selection page: photo preview, seat map, booking summary, and the fly-into-your-seat animation.
const S = { detail: null, sel: [], mine: null };
const VIEWS = {
  out: ['img/outside.jpg', 'Your coach (AI illustration)'],
  top: ['img/top.jpg', 'Seat layout from above (AI illustration)'],
  in: ['img/inside.jpg', 'Inside the coach (AI illustration)'],
};
function viewFor(id) { // which photo matches where the seat is
  const r = parseInt(id), l = id.slice(-1);
  return r === 13 ? ['back', '50%', 'the back row'] : r === 1 ? ['front', '50%', 'the front row'] : l === 'A' ? ['left', '25%', 'a left window seat'] : l === 'D' ? ['seat', '62%', 'a right window seat'] : ['aisle', '55%', 'an aisle seat'];
}
const isNight = () => S.detail && S.detail.departs >= '18:00';
let curView = 'out';
function setView(v) {
  curView = v;
  document.querySelectorAll('.vtabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  let src, cap, pos = '50%';
  if (v === 'seat') {
    const id = S.sel[S.sel.length - 1], w = viewFor(id || '2D'); src = `img/${w[0]}.jpg`; pos = w[1];
    cap = id ? `View from seat ${id}, ${w[2]} (AI illustration)` : 'Pick a seat to see your view (example shown)';
  } else [src, cap] = VIEWS[v];
  const im = $('vimg'); im.className = isNight() && (v === 'in' || v === 'seat') ? 'night' : '';
  im.style.objectPosition = pos; $('vcap').textContent = cap; im.alt = cap;
  if (!im.src.endsWith(src)) { im.style.opacity = 0; im.onload = () => { im.style.opacity = 1; }; im.src = src; }
}
document.querySelectorAll('.vtabs button').forEach((b) => b.onclick = () => setView(b.dataset.v));

pages.seats = async (id) => {
  S.sel = []; $('perr').textContent = '';
  try { S.detail = await api('/api/trips/' + encodeURIComponent(id)); }
  catch (e) { $('stitle').textContent = 'Trip not found'; $('smeta').textContent = e.message; $('sback').href = '#/'; $('sback').textContent = '← Search again'; document.querySelector('.sgrid').hidden = true; return; }
  document.querySelector('.sgrid').hidden = false; $('sback').textContent = '← Back to buses';
  const d = S.detail;
  $('sback').href = '#/results?' + new URLSearchParams({ from: d.from, to: d.to, date: d.date });
  $('stitle').textContent = d.bus; $('smeta').textContent = `${d.from} → ${d.to} · ${fmtDate(d.date, true)} · departs ${d.departs}`;
  $('sumroute').textContent = `${d.from} → ${d.to}`; $('sumwhen').textContent = `${fmtDate(d.date)} · ${d.departs}`;
  for (const [el, l] of [['board', d.boardingPoints], ['drop', d.dropPoints]]) $(el).replaceChildren(...l.map((x) => new Option(x)));
  const south = ['Galle', 'Matara'];
  const tip = isNight() ? '🌙 Night bus: the seat views are shown after dark.' : d.from === 'Colombo' && south.includes(d.to) ? '🌊 On the coastal road south, the sea is on your right.' : d.to === 'Colombo' && south.includes(d.from) ? '🌊 On the coastal road north, the sea is on your left.' : '';
  $('tip').textContent = tip; $('tip').hidden = !tip;
  buildMap(); update(); setView('top');
};

function buildMap() {
  const g = $('map'), by = Object.fromEntries(S.detail.seats.map((x) => [x.id, x]));
  g.replaceChildren();
  for (let row = 1; row <= 13; row++) for (let c = 0; c < 5; c++) {
    const bench = row === 13, sid = row + (bench ? 'ABCDE'[c] : c === 2 ? '' : 'ABCD'[c > 2 ? c - 1 : c]), d = by[sid];
    if (!d) { g.append(document.createElement('span')); continue; }
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = sid; b.dataset.id = sid; b.disabled = d.booked;
    b.className = 's' + (d.ladies ? ' l' : ''); b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', `Seat ${sid}${d.ladies ? ', ladies only' : ''}${d.booked ? ', booked' : ''}`);
    b.onclick = () => pick(sid); g.append(b);
  }
}
function pick(id, ladiesOk) {
  const d = S.detail, seat = d.seats.find((x) => x.id === id);
  if (S.sel.includes(id)) { S.sel = S.sel.filter((x) => x !== id); return update(); }
  if (S.sel.length >= d.maxSeats) { $('perr').textContent = `You can book up to ${d.maxSeats} seats at a time.`; return; }
  if (seat.ladies && !ladiesOk) return ask('Ladies-only seat', `Seat ${id} is reserved for women. Is this seat for a female passenger?`, 'Yes, for a woman', 'Choose another', () => pick(id, true));
  $('perr').textContent = ''; S.sel.push(id); update(); fly(id);
}
function update() {
  const d = S.detail, n = S.sel.length, total = n * d.fare;
  document.querySelectorAll('#map .s').forEach((b) => { const on = S.sel.includes(b.dataset.id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('sel').textContent = n ? S.sel.join(', ') : 'None yet';
  $('fareline').textContent = n ? `${n} × ${lkr(d.fare)}` : 'Fare per seat'; $('farenum').textContent = n ? lkr(total) : lkr(d.fare); $('tot').textContent = lkr(total);
  $('pay').disabled = !n; $('pay').textContent = n ? `Reserve ${n} seat${n > 1 ? 's' : ''} · ${lkr(total)}` : 'Choose a seat to continue';
  $('mbar').hidden = !n; $('mbs').textContent = S.sel.join(', '); $('mbt').textContent = ' · ' + lkr(total);
  if (curView === 'seat') setView('seat');
}
$('mbgo').onclick = () => { $('pax').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('name').focus({ preventScroll: true }); };

// ----- fly into the seat -----
{
  let an = [], back = null;
  const run = (id, k, o) => { const a = $(id).animate(k, Object.assign({ fill: 'both', easing: 'ease-in-out' }, o)); an.push(a); return a; };
  const close = (v) => { an.forEach((a) => a.cancel()); an = []; $('fx').classList.remove('on'); $('fxp').classList.remove('on'); $('fx').setAttribute('aria-hidden', 'true'); setView(v); back && back.focus && back.focus(); };
  window.fly = (id) => {
    back = document.activeElement; an.forEach((a) => a.cancel()); an = [];
    const w = viewFor(id); $('fx2').src = `img/${w[0]}.jpg`; $('fx2').style.objectPosition = w[1];
    $('fx1').className = $('fx2').className = isNight() ? 'night' : '';
    $('fxs').textContent = $('fxn').textContent = id; $('fxr').textContent = `${S.detail.from} → ${S.detail.to} · ${S.detail.bus}`; $('fxf').textContent = `Seats ${S.sel.join(', ')} · ${lkr(S.sel.length * S.detail.fare)}`;
    $('fx').classList.add('on'); $('fx').setAttribute('aria-hidden', 'false'); $('fxp').classList.remove('on'); $('fxk').hidden = false; $('fxk').focus();
    run('fx1', [{ opacity: 0, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.25)', offset: 0.15 }, { opacity: 1, transform: 'scale(2.3)', offset: 0.8 }, { opacity: 0, transform: 'scale(3.2)' }], { duration: 4200 });
    $('fx1').style.transformOrigin = '50% 42%';
    run('fxt', [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'scale(1)', offset: 0.25 }, { opacity: 1, transform: 'scale(1.05)', offset: 0.75 }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 2600, delay: 500 });
    run('fx2', [{ opacity: 0, transform: 'scale(1.7)', filter: 'blur(10px)' }, { opacity: 1, transform: 'scale(1)', filter: 'blur(0)' }], { duration: 2600, delay: 3200 }).onfinish = () => { $('fxp').classList.add('on'); $('fxk').hidden = true; $('fxgo').focus(); };
  };
  $('fxk').onclick = () => an.forEach((a) => a.finish());
  $('fxgo').onclick = () => { close('seat'); $('pax').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('name').focus({ preventScroll: true }); };
  $('fxmore').onclick = () => close('seat');
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('fx').classList.contains('on') && $('ask').hidden) ($('fxk').hidden ? $('fxmore') : $('fxk')).click(); });
}

// ----- reserve -----
$('pax').onsubmit = async (e) => {
  e.preventDefault(); if (!S.sel.length) return;
  const b = $('pay'), phone = $('tel').value, d = S.detail; $('perr').textContent = ''; b.disabled = true; b.textContent = 'Reserving…';
  try {
    const j = await api('/api/bookings', { tripId: d.tripId, seats: S.sel, name: $('name').value, phone, boarding: $('board').value, drop: $('drop').value, ladiesConfirmed: true });
    S.mine = { ...j, phone }; remember(j, phone); $('pax').reset(); nav('ticket/' + j.ref);
  } catch (x) {
    $('perr').textContent = x.message;
    if (x.data && x.data.taken) { S.detail = await api('/api/trips/' + d.tripId); S.sel = S.sel.filter((v) => !x.data.taken.includes(v)); buildMap(); }
    update();
  }
};
