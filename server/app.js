// The web server: public API for the website, a key-protected admin API, and the static front end.
const express = require('express');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const path = require('path');
const { open, CITIES, POINTS, seatIds, distanceKm, fareFor } = require('./db');

const MAX_SEATS = 5;
const tz = 'Asia/Colombo';
function colomboNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
const bad = (res, code, msg, extra) => res.status(code).json({ error: msg, ...extra });
const cleanPhone = (p) => { const d = String(p || '').replace(/[^\d+]/g, ''); return /^\+?\d{9,15}$/.test(d) ? d : null; };

function createApp({ dbFile, adminKey }) {
  const db = open(dbFile);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));
  app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });

  // ---------- helpers ----------
  const getSchedule = db.prepare(`SELECT s.*, b.name AS bus_name, b.description, b.layout, b.fare_per_km, b.ladies_seats
    FROM schedules s JOIN buses b ON b.id = s.bus_id WHERE s.id = ?`);
  const ensureTrip = db.prepare('INSERT OR IGNORE INTO trips (schedule_id, date) VALUES (?, ?)');
  const findTrip = db.prepare('SELECT * FROM trips WHERE schedule_id = ? AND date = ?');
  const takenSeats = db.prepare('SELECT seat FROM booked_seats WHERE trip_id = ?');
  const tripInfo = (trip) => {
    const s = getSchedule.get(trip.schedule_id);
    const km = distanceKm(s.from_city, s.to_city);
    return { trip, s, km, fare: fareFor(km, s.fare_per_km) };
  };
  const departed = (date, time) => { const n = colomboNow(); return date < n.date || (date === n.date && time <= n.time); };
  const bookingView = (b) => {
    const t = db.prepare('SELECT * FROM trips WHERE id = ?').get(b.trip_id);
    const s = getSchedule.get(t.schedule_id);
    const seats = db.prepare('SELECT seat FROM booked_seats WHERE booking_id = ?').all(b.id).map((r) => r.seat);
    return { ref: b.ref, status: b.status, name: b.name, from: s.from_city, to: s.to_city, date: t.date, departs: s.depart_time,
      bus: s.bus_name, seats, boarding: b.boarding, drop: b.drop_point, total: b.total, paymentStatus: b.payment_status };
  };

  // ---------- public API ----------
  app.get('/api/cities', (req, res) => res.json(Object.entries(CITIES).map(([name, [km, lat, lon]]) => ({ name, km, lat, lon }))));

  // Cheapest fare per popular route out of Colombo, for the home page cards.
  app.get('/api/popular', (req, res) => {
    const out = [];
    for (const to of ['Galle', 'Kandy', 'Jaffna', 'Ella', 'Nuwara Eliya', 'Trincomalee']) {
      const r = db.prepare(`SELECT MIN(b.fare_per_km) AS rate, COUNT(*) AS buses FROM schedules s JOIN buses b ON b.id = s.bus_id
        WHERE s.from_city = 'Colombo' AND s.to_city = ? AND s.active = 1`).get(to);
      if (!r.buses) continue;
      const km = distanceKm('Colombo', to);
      out.push({ from: 'Colombo', to, km, hours: Math.max(2, km / 38), fromFare: fareFor(km, r.rate), buses: r.buses });
    }
    res.json(out);
  });

  app.get('/api/trips', (req, res) => {
    const { from, to, date } = req.query;
    if (!CITIES[from] || !CITIES[to] || from === to) return bad(res, 400, 'Choose two different cities.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || date < colomboNow().date) return bad(res, 400, 'Choose today or a later date.');
    const rows = db.prepare('SELECT id FROM schedules WHERE from_city = ? AND to_city = ? AND active = 1 ORDER BY depart_time').all(from, to);
    const out = [];
    for (const { id } of rows) {
      const s = getSchedule.get(id);
      if (departed(date, s.depart_time)) continue;
      ensureTrip.run(id, date);
      const trip = findTrip.get(id, date);
      const km = distanceKm(from, to);
      const total = seatIds(s.layout).length;
      out.push({ tripId: trip.id, bus: s.bus_name, description: s.description, tags: s.description.split(' · ').slice(1), departs: s.depart_time, km,
        hours: Math.max(2, km / 38), fare: fareFor(km, s.fare_per_km), seatsTotal: total, seatsLeft: total - takenSeats.all(trip.id).length });
    }
    res.json(out);
  });

  app.get('/api/trips/:id', (req, res) => {
    const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(req.params.id);
    if (!trip) return bad(res, 404, 'Trip not found.');
    const { s, fare } = tripInfo(trip);
    const taken = new Set(takenSeats.all(trip.id).map((r) => r.seat));
    const ladies = new Set(JSON.parse(s.ladies_seats));
    res.json({ tripId: trip.id, date: trip.date, from: s.from_city, to: s.to_city, bus: s.bus_name, description: s.description,
      departs: s.depart_time, fare, maxSeats: MAX_SEATS, boardingPoints: POINTS[s.from_city], dropPoints: POINTS[s.to_city],
      seats: seatIds(s.layout).map((id) => ({ id, booked: taken.has(id), ladies: ladies.has(id) })) });
  });

  const bookLimit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Please wait a minute.' } });
  const insBooking = db.prepare('INSERT INTO bookings (ref, trip_id, name, phone, boarding, drop_point, total) VALUES (?,?,?,?,?,?,?)');
  const insSeat = db.prepare('INSERT INTO booked_seats (trip_id, seat, booking_id) VALUES (?,?,?)');
  const newRef = () => 'LL-' + crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();

  app.post('/api/bookings', bookLimit, (req, res) => {
    const { tripId, seats, name, phone, boarding, drop, ladiesConfirmed } = req.body || {};
    const trip = db.prepare('SELECT * FROM trips WHERE id = ?').get(Number(tripId));
    if (!trip) return bad(res, 404, 'Trip not found.');
    const { s, fare } = tripInfo(trip);
    if (departed(trip.date, s.depart_time)) return bad(res, 400, 'This bus has already left.');
    const nm = String(name || '').trim(), ph = cleanPhone(phone);
    if (nm.length < 2 || nm.length > 80) return bad(res, 400, 'Please enter the passenger name.');
    if (!ph) return bad(res, 400, 'Please enter a valid mobile number.');
    if (!Array.isArray(seats) || !seats.length || seats.length > MAX_SEATS || new Set(seats).size !== seats.length) return bad(res, 400, `Choose 1 to ${MAX_SEATS} seats.`);
    const valid = new Set(seatIds(s.layout));
    if (!seats.every((x) => valid.has(x))) return bad(res, 400, 'Unknown seat.');
    const ladies = new Set(JSON.parse(s.ladies_seats));
    if (seats.some((x) => ladies.has(x)) && ladiesConfirmed !== true) return bad(res, 400, 'Ladies-only seats need confirmation that the passenger is a woman.');
    if (!(POINTS[s.from_city] || []).includes(boarding) || !(POINTS[s.to_city] || []).includes(drop)) return bad(res, 400, 'Choose a boarding and drop point.');
    try {
      const booking = db.transaction(() => {
        let ref;
        do ref = newRef(); while (db.prepare('SELECT 1 FROM bookings WHERE ref = ?').get(ref));
        const id = insBooking.run(ref, trip.id, nm, ph, boarding, drop, fare * seats.length).lastInsertRowid;
        for (const x of seats) insSeat.run(trip.id, x, id); // throws if someone else already holds the seat
        return db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
      })();
      res.status(201).json(bookingView(booking));
    } catch (e) {
      if (e.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
        const taken = takenSeats.all(trip.id).map((r) => r.seat).filter((x) => seats.includes(x));
        return bad(res, 409, 'Sorry, someone just booked ' + taken.join(', ') + '. Please choose another seat.', { taken });
      }
      console.error(e); bad(res, 500, 'Something went wrong. Please try again.');
    }
  });

  const byRef = (ref, phone) => {
    const b = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(String(ref).toUpperCase());
    return b && cleanPhone(phone) === b.phone ? b : null; // phone must match, so refs can't be browsed
  };
  const cancel = db.transaction((b) => {
    db.prepare('DELETE FROM booked_seats WHERE booking_id = ?').run(b.id);
    db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(b.id);
  });
  app.get('/api/bookings/:ref', bookLimit, (req, res) => {
    const b = byRef(req.params.ref, req.query.phone);
    b ? res.json(bookingView(b)) : bad(res, 404, 'Booking not found. Check the reference and phone number.');
  });
  app.post('/api/bookings/:ref/cancel', bookLimit, (req, res) => {
    const b = byRef(req.params.ref, req.body && req.body.phone);
    if (!b) return bad(res, 404, 'Booking not found. Check the reference and phone number.');
    if (b.status === 'cancelled') return bad(res, 400, 'This booking is already cancelled.');
    cancel(b);
    res.json(bookingView(db.prepare('SELECT * FROM bookings WHERE id = ?').get(b.id)));
  });

  // ---------- admin API (send the key in the x-admin-key header) ----------
  const admin = express.Router();
  admin.use((req, res, next) => {
    if (!adminKey) return bad(res, 503, 'Admin is switched off. Set ADMIN_KEY in .env.');
    const a = Buffer.from(String(req.get('x-admin-key') || '')), b = Buffer.from(adminKey);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return bad(res, 401, 'Wrong admin key.');
    next();
  });
  admin.get('/bookings', (req, res) => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : colomboNow().date;
    const rows = db.prepare(`SELECT b.* FROM bookings b JOIN trips t ON t.id = b.trip_id WHERE t.date = ? ORDER BY b.created_at DESC`).all(date);
    res.json(rows.map((b) => ({ ...bookingView(b), phone: b.phone, paymentStatus: b.payment_status })));
  });
  admin.post('/bookings/:ref/cancel', (req, res) => {
    const b = db.prepare('SELECT * FROM bookings WHERE ref = ?').get(String(req.params.ref).toUpperCase());
    if (!b || b.status === 'cancelled') return bad(res, 404, 'Booking not found or already cancelled.');
    cancel(b); res.json({ ok: true });
  });
  admin.post('/bookings/:ref/paid', (req, res) => {
    const r = db.prepare("UPDATE bookings SET payment_status = 'paid' WHERE ref = ? AND status = 'confirmed'").run(String(req.params.ref).toUpperCase());
    r.changes ? res.json({ ok: true }) : bad(res, 404, 'Booking not found.');
  });
  admin.get('/schedules', (req, res) => res.json(db.prepare(`SELECT s.id, s.from_city, s.to_city, s.depart_time, s.active, b.name AS bus FROM schedules s JOIN buses b ON b.id = s.bus_id ORDER BY s.from_city, s.to_city, s.depart_time`).all()));
  admin.get('/buses', (req, res) => res.json(db.prepare('SELECT id, name, description, layout, fare_per_km FROM buses').all()));
  admin.post('/schedules', (req, res) => {
    const { busId, from, to, time } = req.body || {};
    if (!db.prepare('SELECT 1 FROM buses WHERE id = ?').get(Number(busId))) return bad(res, 400, 'Unknown bus.');
    if (!CITIES[from] || !CITIES[to] || from === to || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) return bad(res, 400, 'Check the cities and the time (HH:MM).');
    try { res.status(201).json({ id: db.prepare('INSERT INTO schedules (bus_id, from_city, to_city, depart_time) VALUES (?,?,?,?)').run(Number(busId), from, to, time).lastInsertRowid }); }
    catch { bad(res, 409, 'That departure already exists.'); }
  });
  admin.post('/schedules/:id/active', (req, res) => {
    db.prepare('UPDATE schedules SET active = ? WHERE id = ?').run(req.body && req.body.active ? 1 : 0, Number(req.params.id));
    res.json({ ok: true });
  });
  app.use('/api/admin', admin);

  app.use('/api', (req, res) => bad(res, 404, 'Not found.'));
  app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));
  app.use((err, req, res, next) => { if (err.type === 'entity.parse.failed') return bad(res, 400, 'Invalid request.'); console.error(err); bad(res, 500, 'Something went wrong.'); });
  app.locals.db = db;
  return app;
}
module.exports = { createApp };
