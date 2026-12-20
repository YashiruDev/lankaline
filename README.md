# Lankaline: Sri Lanka bus booking

Search a route, pick a bus, tap your seat, preview the view from it, and get a QR ticket.
Express + SQLite backend, plain HTML/CSS/JS front end (no build step).

## Run it in VS Code

1. Install [Node.js](https://nodejs.org) **22.9 or newer**.
2. Unzip this folder, then in VS Code choose **File > Open Folder**.
3. Open the terminal (**Ctrl+\`**) and run:
   ```bash
   npm install
   cp .env.example .env     # then set ADMIN_KEY in .env (Windows: copy .env.example .env)
   npm run dev
   ```
4. Open http://localhost:3000 (site) and http://localhost:3000/admin (admin, uses ADMIN_KEY).
5. `npm test` runs the API tests. Press **F5** to run or debug from VS Code.

## What works

- **Pages:** home (search, popular routes), results (date strip, filters, sorting), seats (photo preview, seat map, summary), ticket (QR, print, WhatsApp share, cancel), My bookings, Help
- Works on phones: sticky bottom bar on the seat page, stacked layout, large tap targets

- Search by route and date, live seats left, price per seat set by the server
- Seat picker over photos, a seat-view fly-in, boarding and drop points, ladies-seat confirmation
- Bookings stored in SQLite. **A seat can never be sold twice**: the database has one row per seat per trip,
  and a booking that loses a race gets a clear "someone just booked 4D" message with nothing half-saved
- Cancel with booking reference + phone number (cancelled seats go back on sale)
- QR ticket (shows the booking reference; scanning it only shows text, there is no conductor scanner app yet)
- Admin page: bookings by date, mark paid, cancel, add or switch off departures
- Buses never leave in the past (Asia/Colombo time)

## What is NOT built yet (do these before taking real customers)

| Missing | Notes |
|---|---|
| **Online payment** | Bookings are saved as `payment_status = 'unpaid'` ("pay on boarding"); the admin can mark them paid. To take cards, add [PayHere](https://www.payhere.lk) (needs your merchant account): create a pending booking with a 10 minute hold, redirect to PayHere, confirm it in their `notify_url` after checking the `md5sig`. |
| **SMS / WhatsApp tickets** | Send the reference after booking (Dialog, Mobitel or a provider like Twilio). |
| **Phone verification** | Anyone can book with any number. Add an SMS OTP before allowing cancellations or refunds. |
| **Admin accounts** | One shared `ADMIN_KEY`, sent over HTTP. Serve behind HTTPS only; move to real logins for several staff. |
| **Real fleet data** | Buses, fares and stops in `server/db.js` are sample data. Use `/admin` or edit the seed. `fare_per_km` and the distance table are rough estimates. |
| **Support contact** | Add your phone and email in `public/config.js` so the Help page shows them. |
| **Real photos** | Images in `public/img` are AI illustrations, so replace them with photos of your buses. |
| **Live GPS tracking** | "Track my bus" is a simulation. |
| **Sinhala / Tamil** | Text is English only. |

## Project layout

```
server/db.js        schema, seed data, seat layouts, fare rule
server/app.js       API routes (public + /api/admin), validation, rate limits
server/index.js     starts the server
public/             index.html, style.css, config.js, admin.html, img/
public/js/          core.js (api, router), search.js (home, map, results), seats.js, ticket.js (ticket, bookings, help)
test/api.test.js    API tests (double booking, validation, cancel, admin)
data/               SQLite file is created here (git-ignored)
```

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/cities` | cities with km from Colombo |
| GET | `/api/popular` | cheapest fare per popular route from Colombo |
| GET | `/api/trips?from=&to=&date=YYYY-MM-DD` | buses on that day |
| GET | `/api/trips/:id` | seat map, price, boarding and drop points |
| POST | `/api/bookings` | `{tripId, seats[], name, phone, boarding, drop, ladiesConfirmed}` |
| GET | `/api/bookings/:ref?phone=` | look up a booking |
| POST | `/api/bookings/:ref/cancel` | `{phone}` |
| * | `/api/admin/...` | needs header `x-admin-key` |

Seat layouts: 13 rows, 2+2 with a 5-seat back bench. 53 seats (T13E), or 51 for models with a front door (no 12A/12B).
Change in `seatIds()` in `server/db.js`.

## Deploying

Any host that runs Node 22 and keeps a disk (Railway, Render, a small VPS). Set `ADMIN_KEY` and `DB_PATH` on a persistent
volume, put it behind HTTPS, and back up the `.db` file. For several server instances, move to Postgres first.
