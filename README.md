# Romoa

Plan your trip, book trusted local services, and stay safe, all in one app.

```
  Website (Next.js)        Mobile app (React Native + Expo)
     next stage               done: see mobile/README.md
            \                     /
             FastAPI backend (Python)                            <- done
                      |
             PostgreSQL database
```

## Stage 1: the backend (done)

| Area | What works |
|---|---|
| Accounts | Sign up as a traveller or a business, sign in (JWT), profile and "My needs" |
| Destinations | Kyoto, Zanzibar, Mombasa and Lisbon, with emergency numbers and travel basics |
| Stays | Search by destination or "near me", ranked by Fit For Me; stay pages; room availability |
| Businesses | Create a listing, add details, photos, rooms and extras, submit for review, see guests, check in, complete stays |
| Bookings | Live prices, no double-booking, 15-minute hold while paying, payment held by Romoa, cancellation refunds, audit trail |
| Admin | Review queue, verify (with the in-person Fit For Me check), suspend, refunds, platform fee |

### Where the rules live

Money and availability rules live **in the database** (`backend/migrations/001_init.sql`), so the website, the app and
the admin all get exactly the same answers, and two people can never take the last room at the same moment.

- **Price** = each night's price + extras (each extra once). A night can cost more on Friday and Saturday and in the
  holiday season (15 Dec – 5 Jan), by the percentages the business sets. All amounts are whole cents.
- **Answer**: once paid, a booking is a *request*. The business accepts or declines within 24 hours; a decline, or no
  answer in time, refunds the traveller in full.
- **Check-in** needs the 4-digit code from the guest's booking. A guest who never arrives is a *no-show*: the
  cancellation rule decides the refund as if they cancelled on arrival day.
- **Fee** = the admin's platform fee (default 10%) of what the business keeps; **payout** = the rest.
- **Hold**: an unpaid booking holds the room for 15 minutes, then expires.
- **Cancellation**: the business picks *free up to 3 days*, *free up to 7 days* or *non-refundable*.
  A refund goes back to the traveller; with no refund the business is paid.
- **Payout** is released when the business completes the stay (on or after check-out).
- **Fit For Me** = 55% with none of the traveller's needs met, up to 100% with all met.
  Changing the needs a business claims removes its "checked in person" mark until Romoa checks again.

## Run it on your computer

You need Python 3.11+ and Docker (for the database).

```bash
docker compose up -d                      # PostgreSQL on localhost:5432 (also creates romoa_test)
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env                      # then set ROMOA_JWT_SECRET to a long random value
python -m app.migrate                     # create the tables
python -m app.seed --demo                 # made-up sample data for testing (remove: python -m app.clean_demo --yes)
python -m app.add_destinations --yes     # 24 real destinations worldwide, with open-licence photos from Wikimedia Commons
python -m app.make_admin you+admin@example.com "Your Name"   # your admin account (asks for its password)
uvicorn app.main:app --reload --host 0.0.0.0     # --host lets your phone reach it
```

Then run the app on your phone: see **mobile/README.md**.

Open http://localhost:8000/docs to try every endpoint in the browser.
Demo sign-ins (password `romoa-demo-2026`): `amina@demo.romoa.app` (traveller), `hosts@demo.romoa.app` (business).

## Admins

Admins use the same app and log-in screen. After the password, Romoa emails a 6-digit code, every time.
Five wrong codes lock admin sign-in for 15 minutes. An admin account only opens the admin section.
Nobody can become an admin through sign-up; only someone with access to the server can make one:

```bash
python -m app.make_admin EMAIL "FULL NAME"           # new admin (the first one becomes the owner)
python -m app.make_admin EMAIL "FULL NAME" --owner   # owners can also change the booking fee
python -m app.make_admin EMAIL --password            # set a new password
python -m app.make_admin EMAIL --remove              # take admin access away
python -m app.make_admin --list
```

Use an email that isn't already a traveller or business account (Gmail's `you+admin@gmail.com` works).
Every admin action is kept in the activity log.

## Tests

```bash
cd backend
ruff check app tests
psql postgresql://romoa:romoa@localhost:5432/romoa_test -v ON_ERROR_STOP=1 -f migrations/001_init.sql
psql postgresql://romoa:romoa@localhost:5432/romoa_test -v ON_ERROR_STOP=1 -f tests/sql/test_rules.sql
ROMOA_TEST_DATABASE_URL=postgresql://romoa:romoa@localhost:5432/romoa_test pytest -q
```

The API tests wipe and rebuild the test database. Never point them at real data.
GitHub runs all of this automatically on every push (`.github/workflows/backend.yml`).

## API at a glance

| | |
|---|---|
| `POST /auth/register`, `POST /auth/login`, `GET/PATCH /me` | Accounts (needs, interests, budget, business basics) |
| `POST /auth/verify-email`, `/auth/resend-code`, `/auth/change-email` | 6-digit email code after sign-up (booking needs a verified email) |
| `GET /destinations`, `/destinations/{slug}`, `/destinations/{slug}/stays` | Places and stays |
| `GET /stays/nearby?lat=&lng=&km=`, `/stays/{id}`, `/stays/{id}/availability` | Stay pages |
| `POST /bookings`, `GET /bookings`, `/bookings/{id}`, `POST /bookings/{id}/pay-test`, `/cancel` | Traveller bookings |
| `/business/listings…` (photos, rooms, extras, closed days, submit), `/business/bookings…` (accept, decline, check-in with code, no-show, complete, messages, report) | Business side |
| `/business/start`, `/business/dashboard`, `/business/inbox`, `/business/reviews`, `/business/earnings`, `/business/statement`, `/business/team`, `/business/payout` | Business sign-up, dashboard, messages, reviews, money, staff |
| `/conversations…` (list, start, messages, mute, report), `/business/inbox`, `/business/conversations/{id}/messages` | Chats between travellers and places, before or after booking |
| `/admin/listings…` (verify, suspend), `/admin/bookings/{id}/refund`, `/admin/settings/fee`, `/admin/jobs/expire-pending` | Admin |

Errors always look like `{"error": {"code": "room_unavailable", "message": "This room is fully booked for those dates."}}`.

## Before going live

- Set `ROMOA_ALLOW_TEST_PAYMENTS=false`, and connect real payments (M-Pesa Daraja, cards) through a licensed
  payment partner that can hold funds. They call `confirm_payment(...)` in the database, which is safe to call twice.
- Call `POST /admin/jobs/expire-pending` every 5 minutes from a scheduler (stage 2 adds a proper background worker).
- Photos are https links for now; stage 2 adds uploads to file storage.
- Fill in `ROMOA_SMTP_*` in `.env` so verification codes are emailed. Without it, each code is printed in the
  backend terminal (`[romoa] Verification code for …`), which is what you use while testing.

## Next stages

2. Business dashboard and admin panel (Next.js), photo uploads, background jobs (Redis)
3. ~~Mobile app: home, explore, destinations, stay page, booking, trips, SOS, profile~~ (done)
4. ~~Explore, map, services, photo spots, trip planner~~ (done); paying for services on the same held-payment rules is next
5. Safety and SOS (emergency contacts, live location, check-ins), memories with photos
6. Real payments and app-store release
