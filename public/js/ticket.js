// Ticket page, My bookings page and Help page.
const RK = 'll_recent'; // bookings made on this device (reference + phone) so they can be reopened
function remember(b, phone) {
  const l = store.get(RK, []).filter((x) => x.ref !== b.ref);
  l.unshift({ ref: b.ref, phone, from: b.from, to: b.to, date: b.date, departs: b.departs });
  store.set(RK, l.slice(0, 10));
}
const fetchBooking = (ref, phone) => api(`/api/bookings/${encodeURIComponent(ref)}?phone=${encodeURIComponent(phone)}`);

function renderTicket(b, phone) {
  const ok = b.status === 'confirmed', qr = qrcode(0, 'M');
  qr.addData(`LANKALINE ${b.ref} | ${b.from}-${b.to} | ${b.date} ${b.departs} | Seats ${b.seats.join(',')}`); qr.make();
  const row = (k, v) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
  $('tkt').innerHTML = `
    <div class="banner ${ok ? 'ok' : 'bad'}" role="status">${ok ? '✓ Booking confirmed. Show this ticket when you board.' : 'This booking has been cancelled.'}</div>
    <article class="card pass ${ok ? '' : 'void'}">
      <div class="p1"><span>✦ LANKALINE · BOARDING PASS</span><b>${esc(b.ref)}</b></div>
      <div class="route"><div><b>${esc(b.from)}</b><span>${esc(b.boarding)}</span></div><i aria-hidden="true">🚌</i><div><b>${esc(b.to)}</b><span>${esc(b.drop)}</span></div></div>
      <hr>
      <dl class="gr">${row('Passenger', b.name)}${row('Seats', b.seats.join(', '))}${row('Date', fmtDate(b.date, true))}${row('Departs', b.departs)}${row('Bus', b.bus)}${row('Total', lkr(b.total))}${row('Payment', b.paymentStatus === 'paid' ? 'Paid' : 'Pay on boarding')}${row('Status', ok ? 'Confirmed' : 'Cancelled')}</dl>
      ${ok ? `<div class="qrrow"><img alt="Ticket QR code" src="${qr.createDataURL(4, 0)}"><div><span class="mut small">BOOKING REFERENCE</span><b class="refbig">${esc(b.ref)}</b><span class="mut small">Show this QR code or the reference to the conductor.</span></div></div>` : ''}
    </article>
    <div class="acts noprint">${ok ? `<button type="button" class="btn" id="tprint">Download / print ticket</button>
      <a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`My Lankaline ticket ${b.ref}: ${b.from} to ${b.to}, ${fmtDate(b.date, true)} at ${b.departs}, seats ${b.seats.join(', ')}`)}">Share on WhatsApp</a>
      <button type="button" class="btn ghost" id="ttrack">📍 Track my bus</button><button type="button" class="btn ghost danger" id="tcancel">Cancel booking</button>` : ''}
      <a class="btn ghost" href="#/">Book another trip</a></div>`;
  if (!ok) return;
  $('tprint').onclick = () => window.print();
  $('ttrack').onclick = () => trackBus(b.from, b.to);
  $('tcancel').onclick = () => ask('Cancel this booking?', `Seats ${b.seats.join(', ')} on ${b.from} to ${b.to} (${fmtDate(b.date)}) will be released.`, 'Yes, cancel', 'Keep it', async () => {
    try { const c = await api(`/api/bookings/${encodeURIComponent(b.ref)}/cancel`, { phone }); S.mine = { ...c, phone }; renderTicket(c, phone); scrollTo(0, 0); }
    catch (x) { ask('Could not cancel', x.message, 'OK', 'Close', () => {}); }
  });
}

pages.ticket = async (ref) => {
  $('tkt').innerHTML = '<div class="card sk"></div>';
  let phone = S.mine && S.mine.ref === ref ? S.mine.phone : (store.get(RK, []).find((x) => x.ref === ref) || {}).phone;
  if (!phone) return nav('bookings');
  try { const b = await fetchBooking(ref, phone); S.mine = { ...b, phone }; renderTicket(b, phone); }
  catch (e) { $('tkt').innerHTML = `<div class="card empty"><b>We could not open this ticket</b><p class="mut">${esc(e.message)}</p><a class="btn" href="#/bookings">My bookings</a></div>`; }
};

pages.bookings = async () => {
  $('lerr').textContent = '';
  const l = store.get(RK, []);
  $('recent').innerHTML = l.length ? `<h2 class="sec">On this device</h2><div class="rlist">${l.map((x) => `<a class="card rec" href="#/ticket/${esc(x.ref)}"><b>${esc(x.from)} → ${esc(x.to)}</b><span class="mut">${esc(fmtDate(x.date))} · ${esc(x.departs)} · ${esc(x.ref)}</span></a>`).join('')}</div>
    <button type="button" class="linkbtn" id="rclear">Remove these from this device</button>` : '';
  if (l.length) $('rclear').onclick = () => { store.set(RK, []); pages.bookings(); };
};
$('lookup').onsubmit = async (e) => {
  e.preventDefault(); const ref = $('lref').value.trim().toUpperCase(), phone = $('lphone').value; $('lerr').textContent = '';
  try { const b = await fetchBooking(ref, phone); S.mine = { ...b, phone }; remember(b, phone); nav('ticket/' + b.ref); }
  catch (x) { $('lerr').textContent = x.message; }
};

pages.help = async () => {
  const bits = [SITE.supportPhone && `Call <b>${esc(SITE.supportPhone)}</b>`, SITE.supportEmail && `email <b>${esc(SITE.supportEmail)}</b>`].filter(Boolean);
  $('contact').innerHTML = bits.length ? `<b>Still need help?</b><p>${bits.join(' or ')}.</p>` : '<b>Still need help?</b><p class="mut">Contact your bus operator. Support details have not been added to this site yet (see <code>public/config.js</code>).</p>';
};
