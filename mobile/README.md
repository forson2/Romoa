# Romoa mobile app

React Native + Expo + TypeScript. One codebase for Android and iPhone, connected to the Romoa backend.

## What's in it

| Tab / screen | What you can do |
|---|---|
| **Home** | Search destinations, set "My needs", swipe destinations, see your next stay |
| **Explore** | All destinations, or **Near me** (uses your location, 5 / 15 / 50 km) |
| **Destination** | Travel basics, emergency numbers, stays ranked by Fit For Me |
| **Stay** | Fit For Me score, about, pick dates / nights / guests, live room availability, extras, book |
| **Booking** | 15-minute payment countdown, pay (test mode), celebration, timeline, cancel with refund |
| **Trips** | Upcoming and past bookings, pull to refresh |
| **SOS** | Local emergency numbers (tap to call), press-and-hold SOS, share your exact location |
| **Profile** | Your account, needs (saved to your account), sign out |
| **Sign in** | Sign in or create a traveller or business account |

Motion: screens slide, lists rise in one after another, buttons spring when pressed (with haptics), the tab
highlight glides, pictures drift as you scroll, the fit score counts up, the price counts to its new total,
and a paid booking gets a check and confetti.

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
