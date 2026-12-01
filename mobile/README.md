# Romoa mobile app

React Native + Expo + TypeScript. One codebase for Android and iPhone, connected to the Romoa backend.

## What's in it

| Tab / screen | What you can do |
|---|---|
| **Home** | Before a trip: countdown and checklist. During it: "Today" with what's now and next. Trending places with ratings, your plan with checkboxes and weather, rate a past trip, saved places, what's near your stay (or near you) |
| **Memories** | When a day is done: photos, a few words, your mood and notes on each moment; then a day-by-day timeline of the trip |
| **Explore** | Search, moods (beaches, nature, culture, spa, adventure, photo spots), destinations filtered by your needs, popular this month |
| **Mood** | Destinations for one mood, best fit first, with each place's top spot |
| **Destination** | Like and save, why it fits you, key facts, things to do, stays that fit, services, travellers' tips with "helpful" votes, plan a trip here |
| **Map** | Stays, services, photo spots, quiet spaces and things to do as pins; Near me with a 1 / 5 / 10 km circle; measure the distance between two places; directions; add any place to a day; SOS |
| **Book** | Stays and services for your trip (or any destination), add a service to a day in one tap |
| **Stay** | Photo gallery, why it fits you, rooms for your trip dates, extras, what's here, reviews by traveller type, map, book |
| **Service** | About, what you can book, reviews, map, add to your plan |
| **Booking** | 15-minute payment countdown, pay (test mode), celebration, timeline, cancel with refund |
| **Profile** | Trip planner (checklist, "plan a day for me", day-by-day plan you can edit, trip cost), bookings, safety, settings, Fit For Me |
| **Plan a trip** | Pick a destination, dates (or "just an idea"), adults and kids |
| **SOS** | Local emergency numbers (tap to call), press-and-hold SOS with a buzz each second, share your exact location |

Motion and touch: every button and chip springs when pressed and gives a light buzz; adding, saving and
booking give a firmer one, and success a double tap. The tab icon pops and its highlight glides, segment
highlights slide, lists rise in one after another, opening and closing cards glide instead of jumping, the map
sheet can be dragged up and down, totals count to their new value, and short messages slide in from the top.

## Run it on your phone (about 15 minutes the first time)

You need a computer with **Node.js 20+**, the **backend running** (see `../README.md`), and your phone on the
**same Wi-Fi** as the computer.

1. **Install Expo Go** on your phone from the Play Store or App Store.
2. **Start the backend so the phone can reach it** (note `--host 0.0.0.0`):
   ```bash
   cd backend && uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
3. **Find your computer's local IP address**
   - Windows: `ipconfig` → "IPv4 Address" (e.g. `192.168.1.20`)
   - Mac: `ipconfig getifaddr en0`
   - Linux: `hostname -I`
4. **Set up the app**
   ```bash
   cd mobile
   cp .env.example .env          # then set EXPO_PUBLIC_API_URL=http://YOUR-IP:8000
   npm install
   npm run upgrade-expo          # moves to the Expo version your Expo Go app supports
   npm start
   ```
5. **Scan the QR code**: Android → scan inside Expo Go; iPhone → scan with the Camera app.

Sign in with the demo traveller `amina@demo.romoa.app` / `romoa-demo-2026`, or create your own account.

### If something doesn't work

| Problem | Fix |
|---|---|
| "Can't reach Romoa" | Phone and computer on the same Wi-Fi? Backend started with `--host 0.0.0.0`? `EXPO_PUBLIC_API_URL` uses your IP, not `localhost`? Allow Python through the computer's firewall. Open `http://YOUR-IP:8000/health` in the phone's browser: it should say `ok`. |
| Changed `.env` but nothing changed | Stop `npm start` and run `npx expo start -c` (clears the cache). |
| Expo Go says the project is incompatible | Run `npm run upgrade-expo` again, then `npm start`. |
| "Test payments are switched off" | Set `ROMOA_ALLOW_TEST_PAYMENTS=true` in `backend/.env` (development only). |
| Different networks (e.g. phone on mobile data) | `npx expo start --tunnel`, and put the backend online (Railway / Render) so the phone can reach it. |

## Check the code

```bash
npm run typecheck
```

## Coming next

The business dashboard (Next.js), photo uploads, local services booking, live SOS alerts to your contacts,
the AI planner, and an installable build for the Play Store and App Store (`eas build`).
