// Home page (search, popular routes), the Sri Lanka map picker, and the results page with filters.
let cityList = CITIES;
fetch('/api/cities').then((r) => r.json()).then((l) => { cityList = l.map((c) => c.name); window.CKM = Object.fromEntries(l.map((c) => [c.name, c.km])); fillCities(); }).catch(() => {});
function fillCities() {
  const f = $('from').value, t = $('to').value;
  for (const id of ['from', 'to']) $(id).innerHTML = cityList.map((c) => `<option>${esc(c)}</option>`).join('');
  $('from').value = f || 'Colombo'; $('to').value = t || 'Kandy';
}
fillCities();
$('date').min = $('date').value = today();
$('swap').onclick = () => { const f = $('from').value; $('from').value = $('to').value; $('to').value = f; };
document.querySelectorAll('.chips [data-d]').forEach((b) => b.onclick = () => { $('date').value = addDays(today(), Number(b.dataset.d)); });
$('form').onsubmit = (e) => {
  e.preventDefault();
  const f = $('from').value, t = $('to').value, d = $('date').value;
  if (f === t) { $('err').textContent = 'Please choose two different cities.'; return; }
  if (!d || d < today()) { $('err').textContent = 'Please choose today or a later date.'; return; }
  $('err').textContent = ''; nav('results', { from: f, to: t, date: d });
};

pages.home = async () => {
  if ($('popular').dataset.done) return;
  try {
    const l = await api('/api/popular');
    $('popular').innerHTML = l.map((r) => `<a class="card pcard" href="#/results?${new URLSearchParams({ from: r.from, to: r.to, date: today() })}">
      <span class="pr">${esc(r.from)} <i>→</i> ${esc(r.to)}</span><span class="mut">${Math.round(r.km)} km · about ${r.hours.toFixed(1)} h · ${r.buses} bus${r.buses > 1 ? 'es' : ''} a day</span>
      <span class="pp">from <b>${lkr(r.fromFare)}</b></span></a>`).join('');
    $('popular').dataset.done = 1;
  } catch { $('popular').innerHTML = '<p class="mut">Popular routes could not be loaded.</p>'; }
};

// ----- map picker (also used to show simulated tracking on the ticket) -----
{
  const XY = {"Colombo": [49.2, 362.4], "Kandy": [142.8, 319.2], "Galle": [92.4, 468], "Jaffna": [67.2, 34.8], "Ella": [192, 369.6], "Matara": [130.8, 480], "Trincomalee": [211.2, 164.4], "Batticaloa": [270, 268.8], "Anuradhapura": [114, 196.8], "Nuwara Eliya": [159.6, 360]}, NS = 'http://www.w3.org/2000/svg', LEFT = ['Nuwara Eliya', 'Colombo', 'Galle', 'Kandy', 'Anuradhapura'];
  let a = null, b = null, raf, tk, back = null;
  const el = (t, at, p) => { const e = document.createElementNS(NS, t); for (const k in at) e.setAttribute(k, at[k]); p.append(e); return e; };
  for (const n in XY) {
    const [x, y] = XY[n], g = el('g', { class: 'city', tabindex: 0, role: 'button', 'aria-label': n, 'data-c': n }, $('lkc'));
    el('circle', { class: 'hit', cx: x, cy: y, r: 17 }, g); el('circle', { class: 'dot', cx: x, cy: y, r: 5.5 }, g);
    const l = LEFT.includes(n), t = el('text', { x: x + (l ? -10 : 10), y: y + 3.5, 'text-anchor': l ? 'end' : 'start' }, g); t.textContent = n;
    g.onclick = () => tap(n); g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(n); } };
  }
  const tap = (n) => { if (!a || b) { a = n; b = null; } else if (n === a) a = null; else b = n; draw(); };
  const km = (x, y) => { const K = window.CKM || {}; return x === 'Colombo' || y === 'Colombo' ? K[x] + K[y] : Math.round((K[x] + K[y]) * 0.7); };
  function draw() {
    cancelAnimationFrame(raf);
    document.querySelectorAll('#lk .city').forEach((g) => g.classList.toggle('on', g.dataset.c === a || g.dataset.c === b));
    $('lkgo').disabled = !(a && b); const bs = $('lkbus'), r = $('lkrt');
    if (!(a && b)) { r.setAttribute('d', ''); bs.setAttribute('visibility', 'hidden'); $('lkt').textContent = a ? a + ' → ?' : 'Where are you going?'; $('lkd').textContent = a ? 'Now tap your destination' : 'Tap the city you are leaving from'; return; }
    const [x1, y1] = XY[a], [x2, y2] = XY[b];
    r.setAttribute('d', `M${x1} ${y1}Q${(x1 + x2) / 2 - (y2 - y1) * 0.18} ${(y1 + y2) / 2 + (x2 - x1) * 0.18} ${x2} ${y2}`);
    const d = km(a, b); $('lkt').textContent = a + ' → ' + b; $('lkd').textContent = `about ${d} km · about ${Math.max(2, d / 38).toFixed(1)} h`;
    bs.setAttribute('visibility', 'visible');
    const L = r.getTotalLength(), t0 = performance.now(), f = (now) => { let k = ((now - t0) / 3200) % 1.25; k = Math.min(k, 1); k = k * k * (3 - 2 * k); const q = r.getPointAtLength(L * k); bs.setAttribute('x', q.x); bs.setAttribute('y', q.y - 13); raf = requestAnimationFrame(f); }; f(t0);
  }
  const open = () => { back = document.activeElement; $('lk').hidden = false; $('lkx').focus(); };
  const close = () => { $('lk').hidden = true; cancelAnimationFrame(raf); clearInterval(tk); document.querySelector('#lk .info .r').style.display = ''; back && back.focus && back.focus(); };
  window.trackBus = (f, t) => {
    a = f; b = t; open(); draw(); cancelAnimationFrame(raf); document.querySelector('#lk .info .r').style.display = 'none';
    const r = $('lkrt'), L = r.getTotalLength(), bs = $('lkbus'); let k = 0;
    const step = () => { const q = r.getPointAtLength(L * k / 100); bs.setAttribute('x', q.x); bs.setAttribute('y', q.y - 13); $('lkd').textContent = k < 100 ? `Demo tracking · ${k}% of the way · not live GPS` : 'Arrived in ' + t; if (k < 100) k++; };
    step(); clearInterval(tk); tk = setInterval(step, 250);
  };
  $('mapopen').onclick = () => { a = b = null; open(); draw(); };
  $('lkx').onclick = close; $('lkclear').onclick = () => { a = b = null; draw(); };
  $('lkgo').onclick = () => { $('from').value = a; $('to').value = b; close(); $('form').requestSubmit(); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('lk').hidden) close(); });
}

// ----- results -----
let R = { all: [], q: null, f: { time: new Set(), bus: new Set(), tag: new Set() }, sort: 'time' };
const bucket = (t) => { const h = Number(t.slice(0, 2)); return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : 'night'; };
const BUCKETS = { morning: 'Morning (5am–12pm)', afternoon: 'Afternoon (12–6pm)', night: 'Night (6pm–5am)' };

pages.results = async (_, q) => {
  if (!q.from || !q.to || !q.date) return nav('');
  R.q = { ...q }; R.f = { time: new Set(), bus: new Set(), tag: new Set() };
  $('rroute').textContent = `${q.from} → ${q.to}`; $('rdate').textContent = fmtDate(q.date, true);
  $('sort').value = R.sort;
  $('filters').open = innerWidth > 860;
  const t0 = today();
  $('dstrip').innerHTML = [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = addDays(t0, i); return `<a role="tab" aria-selected="${d === q.date}" class="${d === q.date ? 'on' : ''}" href="#/results?${new URLSearchParams({ ...q, date: d })}"><b>${fmtDate(d).split(' ').slice(0, 1)}</b>${fmtDate(d).split(' ').slice(1).join(' ')}</a>`; }).join('');
  $('rnote').hidden = true;
  $('rlist').innerHTML = '<div class="card sk"></div><div class="card sk"></div><div class="card sk"></div>'; $('rcount').textContent = 'Searching…';
  try {
    let list = await api(`/api/trips?${new URLSearchParams(q)}`);
    if (!list.length && q.date === t0) { // nothing left today: look at tomorrow
      const next = await api(`/api/trips?${new URLSearchParams({ ...q, date: addDays(t0, 1) })}`);
      if (next.length) { history.replaceState(null, '', '#/results?' + new URLSearchParams({ ...q, date: addDays(t0, 1) })); R.q.date = addDays(t0, 1); list = next; $('rdate').textContent = fmtDate(R.q.date, true); $('rnote').textContent = 'There are no more buses today, so we are showing tomorrow.'; $('rnote').hidden = false; document.querySelectorAll('#dstrip a').forEach((x, i) => { x.classList.toggle('on', i === 1); x.setAttribute('aria-selected', i === 1); }); }
    }
    R.all = list; buildFilters(); showResults();
  } catch (e) { $('rcount').textContent = ''; $('rlist').innerHTML = `<div class="card empty"><b>Could not load buses</b><p class="mut">${esc(e.message)}</p><a class="btn" href="#/">Back to search</a></div>`; }
};
function buildFilters() {
  const buses = [...new Set(R.all.map((b) => b.bus))], tags = [...new Set(R.all.flatMap((b) => b.tags))];
  const grp = (title, key, items) => items.length ? `<fieldset><legend>${title}</legend>${items.map(([v, l]) => `<label class="chk"><input type="checkbox" data-k="${key}" value="${esc(v)}"> ${esc(l)}</label>`).join('')}</fieldset>` : '';
  $('fbody').innerHTML = grp('Departure time', 'time', Object.entries(BUCKETS)) + grp('Bus', 'bus', buses.map((b) => [b, b])) + grp('Features', 'tag', tags.map((t) => [t, t])) + '<button type="button" class="linkbtn" id="fclear">Clear filters</button>';
  $('fbody').querySelectorAll('input').forEach((i) => i.onchange = () => { const s = R.f[i.dataset.k]; i.checked ? s.add(i.value) : s.delete(i.value); showResults(); });
  $('fclear').onclick = () => { for (const k in R.f) R.f[k].clear(); $('fbody').querySelectorAll('input').forEach((i) => i.checked = false); showResults(); };
}
$('sort').onchange = () => { R.sort = $('sort').value; showResults(); };
function showResults() {
  const f = R.f;
  const l = R.all.filter((b) => (!f.time.size || f.time.has(bucket(b.departs))) && (!f.bus.size || f.bus.has(b.bus)) && [...f.tag].every((t) => b.tags.includes(t)))
    .sort((x, y) => R.sort === 'price' ? x.fare - y.fare : R.sort === 'seats' ? y.seatsLeft - x.seatsLeft : x.departs.localeCompare(y.departs));
  $('rcount').textContent = R.all.length ? `${l.length} of ${R.all.length} bus${R.all.length > 1 ? 'es' : ''}` : '';
  if (!l.length) {
    $('rlist').innerHTML = R.all.length ? '<div class="card empty"><b>No buses match your filters</b><p class="mut">Try clearing a filter.</p></div>'
      : `<div class="card empty"><b>No buses on this day</b><p class="mut">Try another date above, or another route. Colombo has the most departures.</p><a class="btn" href="#/">Change search</a></div>`;
    return;
  }
  $('rlist').innerHTML = l.map((b) => {
    const arr = arrival(b.departs, b.hours), pct = Math.round((b.seatsLeft / b.seatsTotal) * 100), low = b.seatsLeft <= 8;
    return `<article class="card bus"><img src="img/outside.jpg" alt="" loading="lazy">
      <div class="bi"><h3>${esc(b.bus)}</h3><div class="tags">${b.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
        <div class="times"><b>${esc(b.departs)}</b><span class="line"><i></i>${b.hours.toFixed(1)} h</span><b>${esc(arr.time)}${arr.nextDay ? '<sup>+1</sup>' : ''}</b></div>
        <div class="mut small">${esc(R.q.from)} → ${esc(R.q.to)} · about ${Math.round(b.km)} km · arrival is an estimate</div></div>
      <div class="bp"><div class="price">${lkr(b.fare)}<span>per seat</span></div>
        <div class="seatsleft ${low ? 'low' : ''}"><div class="meter"><i style="width:${pct}%"></i></div>${b.seatsLeft ? `${b.seatsLeft} of ${b.seatsTotal} seats left` : 'Sold out'}</div>
        ${b.seatsLeft ? `<a class="btn" href="#/seats/${b.tripId}">Select seats</a>` : '<button class="btn" disabled>Sold out</button>'}</div></article>`;
  }).join('');
}
