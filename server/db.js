// Database: schema, seed data and helpers. SQLite file lives in ./data (see DB_PATH in .env).
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const CITIES = {
  Colombo: [0, 6.93, 79.86], Kandy: [115, 7.29, 80.64], Galle: [125, 6.05, 80.22], Jaffna: [395, 9.66, 80.01],
  Ella: [210, 6.87, 81.05], Matara: [160, 5.95, 80.54], Trincomalee: [265, 8.58, 81.21],
  Batticaloa: [315, 7.71, 81.7], Anuradhapura: [205, 8.31, 80.4], 'Nuwara Eliya': [165, 6.95, 80.78],
};
// Where each bus picks up and drops off. Edit these to match your real stops.
const POINTS = {
  Colombo: ['Pettah (Bastian Mawatha)', 'Kadawatha', 'Makumbura'], Kandy: ['Goods Shed', 'Peradeniya'],
  Galle: ['Galle Central', 'Pinnaduwa Interchange'], Jaffna: ['Jaffna Central', 'Chavakachcheri'],
  Ella: ['Ella Town'], Matara: ['Matara Central', 'Godagama'], Trincomalee: ['Trincomalee Central', 'Kanniya'],
  Batticaloa: ['Batticaloa Central'], Anuradhapura: ['New Bus Stand', 'Old Bus Stand'],
  'Nuwara Eliya': ['Nuwara Eliya Central', 'Nanu Oya'],
};
// 12 rows of 2+2 and a 5-seat back bench. Models with a front door lose 12A and 12B (51 seats).
function seatIds(layout) {
  const ids = [];
  for (let row = 1; row <= 13; row++) {
    const letters = row === 13 ? 'ABCDE' : 'ABCD';
    for (const l of letters) {
      if (row === 12 && layout === 51 && (l === 'A' || l === 'B')) continue;
      ids.push(row + l);
    }
  }
  return ids;
}
// Same distance rule the website uses to estimate trips.
function distanceKm(a, b) {
  const x = CITIES[a][0], y = CITIES[b][0];
  return a === 'Colombo' || b === 'Colombo' ? x + y : Math.round((x + y) * 0.7);
}
const fareFor = (km, perKm) => Math.round((km * perKm) / 50) * 50;

function open(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS buses (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
      layout INTEGER NOT NULL CHECK (layout IN (51,53)), fare_per_km REAL NOT NULL,
      ladies_seats TEXT NOT NULL DEFAULT '["2A","2B","3A","3B"]');
    CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY, bus_id INTEGER NOT NULL REFERENCES buses(id),
      from_city TEXT NOT NULL, to_city TEXT NOT NULL, depart_time TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
      UNIQUE (bus_id, from_city, to_city, depart_time));
    CREATE TABLE IF NOT EXISTS trips (
      id INTEGER PRIMARY KEY, schedule_id INTEGER NOT NULL REFERENCES schedules(id), date TEXT NOT NULL,
      UNIQUE (schedule_id, date));
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY, ref TEXT NOT NULL UNIQUE, trip_id INTEGER NOT NULL REFERENCES trips(id),
      name TEXT NOT NULL, phone TEXT NOT NULL, boarding TEXT NOT NULL, drop_point TEXT NOT NULL,
      total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
      payment_status TEXT NOT NULL DEFAULT 'unpaid', created_at TEXT NOT NULL DEFAULT (datetime('now')));
    -- The primary key is what stops double booking: one row per seat per trip, enforced by the database.
    CREATE TABLE IF NOT EXISTS booked_seats (
      trip_id INTEGER NOT NULL REFERENCES trips(id), seat TEXT NOT NULL,
      booking_id INTEGER NOT NULL REFERENCES bookings(id), PRIMARY KEY (trip_id, seat));
    CREATE INDEX IF NOT EXISTS idx_bookings_phone ON bookings(phone);
  `);
  if (!db.prepare('SELECT 1 FROM buses LIMIT 1').get()) seed(db);
  return db;
}

// Sample fleet and timetable so the site works on first run. Replace via the admin page or SQL.
function seed(db) {
  const bus = db.prepare('INSERT INTO buses (name, description, layout, fare_per_km) VALUES (?,?,?,?)');
  const b1 = bus.run('Yutong C12 PRO', '51 seats · AC · WiFi', 51, 9.5).lastInsertRowid;
  const b2 = bus.run('Yutong T12', '51 seats · AC · USB', 51, 7.5).lastInsertRowid;
  const b3 = bus.run('Yutong T13E', '53 seats · Electric · AC', 53, 5.5).lastInsertRowid;
  const sch = db.prepare('INSERT INTO schedules (bus_id, from_city, to_city, depart_time) VALUES (?,?,?,?)');
  db.transaction(() => {
    for (const c of Object.keys(CITIES)) {
      if (c === 'Colombo') continue;
      for (const [from, to] of [['Colombo', c], [c, 'Colombo']]) {
        sch.run(b1, from, to, '06:30'); sch.run(b2, from, to, '13:15'); sch.run(b3, from, to, '21:00');
      }
    }
  })();
}

module.exports = { open, CITIES, POINTS, seatIds, distanceKm, fareFor };
