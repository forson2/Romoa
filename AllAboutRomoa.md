# Romoa — Product Plan

Nov 28, 2026 · @berry

## What Romoa is

Romoa is one travel app for the whole trip: plan it, book a stay posted by the place itself, book local services, find the best photo spots, and get help fast if something goes wrong.

**One-line pitch:** Pick where you want to go; Romoa shows you stays and services that fit your needs, lets you book them in one place, and keeps you safe while you are there.

**The twist:** other apps show you a hotel and a star rating. Romoa shows you how well each place fits *you*. A parent travelling with kids, a Muslim traveller who needs halal food, a wheelchair user, or a woman travelling alone sees a **Fit For Me score** on every stay, built from details the business itself confirms ("Family rooms, cots", "Step-free entrance", "24h desk").

**What it replaces:** a trip planner (Wanderlog, TripIt), a booking site (Booking.com, Airbnb), an activities and services app (Klook, Fresha), a safety app (GeoSure, Sitata), a photo-spot guide (Locationscout), and needs apps (HappyCow, HalalTrip, Wheelmap). Most travellers jump between five or more of these on one trip.

**Who it's for:** travellers everywhere, and the local businesses that serve them: hotels, guesthouses, lodges, spas, salons, photographers, drivers and guides.

**Platforms:** Android and iPhone (React Native) and the web (Next.js), from the start.

**Name check:** Romoa is free of a direct clash in app-store searches, but Expedia's AI assistant is called **Romie**, a similar sound in the same industry. A trademark search is needed before public launch ([Expedia, 2024](https://www.expedia.com/newsroom/spring-product-release-2024)).

## The problem

Planning and taking a trip is spread across too many apps, and none of them knows what the traveller actually needs.

- **Too many apps for one trip:** one app to plan, another to book the room, another for tours, another for a massage or a driver, another for safety, and Google Maps for everything else. Details get lost between them.
- **Listings don't answer personal questions:** a star rating doesn't tell a parent whether there is a cot, a wheelchair user whether there are steps at the door, or a Muslim traveller whether there is halal food. People dig through reviews or message the hotel and wait.
- **Hotel details are often written by someone else:** booking sites mix the hotel's own facts with guesses and old reviews. Prices, rooms and rules change, and the traveller finds out at check-in.
- **Small local businesses are invisible:** the guesthouse, the massage therapist, the photographer or the trusted driver often has no way to be found by visitors, or pays high commissions to big platforms.
- **Safety help is scattered:** emergency numbers differ by country. In a crisis, travellers don't know who to call, how to share where they are, or which embassy or hospital is near.
- **The best views are hard to find:** great photo spots live in blogs and social posts, with no timing, directions or safety notes.

Travel apps help you *book*. None of them plans the whole trip around *you* and stays with you when you arrive.

## How other apps are doing

The travel market is crowded, but every app owns one slice of the trip; the giants are adding services, and nobody combines booking, personal needs and safety.

| Group | Examples | What they do | Where they stop |
| --- | --- | --- | --- |
| Booking giants | [Airbnb](https://news.airbnb.com/en-in/2025-summer-release-now-you-can-airbnb-more-than-an-airbnb/), Booking.com, [Expedia](https://www.expedia.com/newsroom/spring-product-release-2024) | Stays at huge scale. In May 2025 Airbnb added Services in 10 categories (chefs, photography, massage, spa, training, hair, makeup, nails, meals, catering) in 260 cities. Expedia added an AI assistant, Romie | No needs-based fit score; no safety tools; services in selected cities only |
| Trip planners | [Wanderlog](https://apps.apple.com/app/id1476732439), [TripIt](https://www.tripit.com/es/node/91) | Itineraries, maps, budgets, group plans; TripIt reads booking emails. Wanderlog Pro is about $40–60 a year; TripIt Pro is $49 a year | Plan only, booking happens elsewhere; no local services; no needs |
| AI planners | [Mindtrip](https://www.traveldailynews.com/technology/mindtrip-launches-ai-powered-flight-booking-platform/), Expedia Romie | Chat to plan; Mindtrip now books flights in chat with Sabre and PayPal | Recommendations, not verified business facts; little local or safety help |
| Activities | [Klook](https://skift.com/2024/10/02/klook-at-10-expanding-beyond-travel-experiences), GetYourGuide, Viator | Tours, tickets, transport, eSIMs; Klook is strongest in Asia-Pacific | No stays from small owners; no personal needs; no safety |
| Local services | [Fresha](https://fresha.com/et/business-homepage) | Beauty and wellness booking: 120,000+ businesses in 120+ countries | Not built for visitors or trips |
| Safety | [GeoSure](https://apps.apple.com/app/id811335043), [Sitata](https://apps.apple.com/us/app/id963253974), bSafe | Neighbourhood safety scores (including women and LGBTQ+), travel alerts, SOS to contacts | Separate app; no link to where you are staying |
| Photo spots | [Locationscout](https://locationscout.net/) | 277,000+ photo spots shared by photographers, with directions | Photographers only; no booking, no trip |
| Needs apps | [HappyCow](https://apps.apple.com/cv/app/id435871950) (vegan, 240,000+ listings), [HalalTrip](https://apps.apple.com/app/id680194589) (halal, prayer times), [Wheelmap](https://apps.apple.com/mz/app/wheelmap/id399239476) (2 million+ places rated for wheelchairs) | Each serves one need very well | One need each; mostly no booking |

**What this tells us:** big players believe travellers want one app for stays *and* services; Airbnb's move proves demand. But every app still handles one need at a time, and safety sits in its own corner. Romoa's room is the traveller who wants the whole trip to fit them.

## The gap

No app we found matches stays and services to a traveller's personal needs, from facts the business confirms, and keeps them safe in the same place.

1. **Nobody scores places for the person.** Ratings are averages of strangers. No booking app tells *this* traveller how well *this* stay fits their kids, faith, mobility or comfort.
2. **Needs live in separate apps.** Vegan in HappyCow, halal in HalalTrip, wheelchair access in Wheelmap, and none of them books a room.
3. **Booking and safety never meet.** Your booking app knows where you sleep tonight but can't call the local police; your safety app can't see your booking.
4. **Small local businesses can't reach visitors.** Guesthouses, therapists, photographers and drivers in Africa, Asia and Latin America are often missing from the big platforms.
5. **Business-owned truth is rare.** Few apps let the business post and keep its own rooms, prices, rules and photos, with a clear "verified" mark.
6. **Trips end at check-in.** Planners stop when you arrive. Nothing guides you to the best view at sunset or the nearest hospital at night.

Romoa fills all six.

## How Romoa is different

Romoa is the only one that combines stays, local services, personal-needs scoring, photo spots and safety, with the business posting its own details.

| Feature | Airbnb | Booking.com | Wanderlog / TripIt | Klook | GeoSure / Sitata | Romoa |
| --- | --- | --- | --- | --- | --- | --- |
| Book stays | Yes | Yes | No | Some | No | Yes |
| Details posted by the business itself | Hosts | Yes | No | Partners | No | Yes, with a verified mark |
| Fit For Me score per traveller | No | No | No | No | No | Yes |
| Local services (massage, beauty, photographer, driver) | Yes, 260 cities | No | No | Some | No | Yes |
| Plan the whole trip | Some | Some | Yes | Some | No | Yes |
| Photo spots with best times | No | No | No | No | No | Yes |
| SOS, local emergency numbers, share location | No | No | No | No | Yes | Yes |
| Built for small local businesses worldwide | Some | Some | No | Partners | No | Yes, free to list |
| Android, iPhone and web | Yes | Yes | Yes | Yes | Mostly iPhone | Yes |

**The one sentence that sells it:** Other apps show you places to stay. Romoa shows you the places that fit you, and stays with you when you get there.

## Who it helps and the benefits

Romoa serves two sides: travellers get trips that fit them, and local businesses get found and paid.

| User | Their pain | What Romoa gives them |
| --- | --- | --- |
| Families with children | Will there be a cot, a family room, a safe pool? | "Travelling with kids" need; family-ready stays scored first |
| Muslim travellers | Finding halal food and prayer-friendly places | "Halal food" need; stays and services confirmed by the business |
| Wheelchair users and older travellers | Steps at the door, no lift | "Step-free access" need, confirmed by the place itself |
| Women travelling alone | Feeling safe on arrival and at night | "Solo woman" need (lit entrance, 24h desk) plus SOS and location sharing |
| Vegans and special diets | Food that fits, without hours of searching | "Vegan options" need |
| Rest and wellness travellers | Noise, crowds | "Quiet & calm" need; massage and spa services |
| Photographers and content creators | Finding the best view at the right time | Photo spots with best time of day and directions |
| First-time international travellers | Unknown rules, numbers and risks | Destination guide: emergency numbers, "know before you go" |
| Hotels, lodges, guesthouses | High commissions, wrong details on other sites | Post and control their own listing; verified mark; payout on completion |
| Therapists, salons, photographers, drivers, guides | Visitors can't find them | Listed beside the stays travellers book (services stage) |

**Benefits in short:**

- **For travellers:** the right place on the first try, one app for the whole trip, clear prices and cancellation rules, and help in one tap.
- **For businesses:** free to list, their own words and photos, guests who already know the place fits them, fewer surprises and refunds.
- **For destinations:** money goes to small local businesses, not only to big chains.

## Every feature

Romoa has nine feature areas; Fit For Me, stays posted by the business and safety are the core, and the first two are already built.

### 1. Account and Fit For Me profile (built)

- Sign up as a **traveller** or a **business**, with email and password; Google and Apple sign-in later.
- Opening flow: Romoa logo, welcome screen, sign up or log in, then **choose your needs**. Skip is allowed; needs can be changed anytime in Profile.
- Six needs at launch: travelling with kids, halal food, step-free access, solo woman, quiet & calm, vegan options. More can be added (gluten-free, pet-friendly, LGBTQ+ friendly, medical access).
- Login stays saved securely on the phone; the app opens straight to Home next time.

### 2. Discover and plan (built, planner next)

- **Trending destinations** on Home, swipeable, ranked by bookings once real data exists.
- Search by city or country.
- **Destination guide:** a summary, local emergency numbers, and "know before you go" facts (currency, plugs, tipping, dress, transport).
- **Near me:** stays within a chosen distance (1–50 km), using the phone's location.
- **Trip planner (next):** dates, places, bookings and notes on one day-by-day plan, shareable with travel partners.
- **AI planner (later):** "5 days in Zanzibar with kids, halal food, mid budget" becomes a draft trip built only from verified places.

### 3. Stays posted by the business (built)

- The hotel, lodge or guesthouse writes its own listing: name, type, address, map pin, photos, rooms, prices, extras (breakfast, airport pickup) and rules.
- Each need is a fact the business confirms, shown as met or not met ("Family rooms, cots" or "No family rooms").
- Listings go live only after Romoa checks them; verified listings carry a mark.
- **Fit For Me score** on every stay: 55 + 45 × (needs met ÷ your needs). A stay meeting all your needs scores 100; with no needs picked, no score is shown.
- Live availability by date, nights and guests; prices in the local currency.

### 4. Booking and payments (built with test payments)

- Pick dates, guests and extras; the total updates as you go.
- A booking **holds the room for 15 minutes** while you pay; if you don't pay, it is released automatically.
- No double bookings: the database locks the room while a booking is made.
- Three cancellation policies, shown before you pay: free up to 3 days before, free up to 7 days before, or non-refundable.
- Booking timeline: pending payment → held → checked in → completed (or cancelled, refunded, expired).
- Romoa keeps a platform fee (10% at launch, set by admins); the business is paid when the stay is completed.
- Today payments are test-only. Real payments will go through a licensed payment partner (cards and mobile money).

### 5. Local services (next stage)

- Book massage, spa, hair, nails and makeup, photographers, private drivers, local guides and chefs.
- Each provider posts its own services, prices, hours and needs facts (female therapist available, halal kitchen, wheelchair-friendly car).
- Services show on the destination and next to your stay: "3 massage therapists within 2 km of your hotel".
- Same fit score, booking rules, reviews and payout system as stays.

### 6. Photo spots (later)

- Best views in each destination with the best time of day, how to get there, entry fee and a safety note.
- "Golden hour today at 18:12" timing.
- Book a local photographer at the spot.
- Travellers can add spots; Romoa checks them before they appear.

### 7. Safety and SOS (built, alerts next)

- **One-tap calls** to local police, ambulance and fire for the destination.
- **SOS button:** hold for 3 seconds to open an emergency call, so it can't fire by accident.
- **Share my location** with anyone through the phone's share menu.
- Next: emergency contacts get an alert with your location; "I'm safe" check-ins; nearest hospital, police and embassy; your stay's address and host contact in one card.

### 8. Business tools (built in the backend, dashboard next)

- Create and edit listings, photos, rooms and extras; submit for checking.
- See guest bookings, mark guests as checked in and stays as completed.
- Payout status per booking.
- Web dashboard (Next.js) for businesses: calendar, prices, reviews, earnings.

### 9. Admin and trust (built)

- Admins review new listings, verify or suspend them, and issue refunds.
- Platform fee set in one place.
- Every booking change is logged (who, what, when).
- An automatic job releases unpaid holds after 15 minutes.

## How a user uses Romoa

Every trip follows the same loop (choose needs, discover, book, arrive, stay safe), and a new user should see stays that fit them within 1 minute.

### First time: onboarding in 1 minute

1. Open the app: the Romoa logo, then the welcome screen.
2. Tap **Create account**: name, email, password, and "I am travelling" or "I am a business".
3. **What matters to you?** Tap any of the six needs, or skip.
4. Home opens on **Trending destinations**, with every stay already scored for those needs.

### Journey 1: Amina's family trip to Mombasa

1. Amina picked "Travelling with kids" and "Halal food" at sign-up.
2. She opens Mombasa from Trending. The stays are sorted with the best fit first; the top one scores 100 with "Family rooms, cots" and "Halal menu" confirmed by the hotel.
3. She picks 3 nights, 4 guests, adds airport pickup, and sees the total and "Free cancellation up to 7 days before".
4. She books; the room is held for 15 minutes while she pays.
5. On arrival the hotel marks her checked in. After the stay it is marked completed and the hotel is paid.

### Journey 2: Grace travelling alone to Zanzibar

1. Grace picked "Solo woman". Romoa shows stays with a lit entrance and a 24-hour desk.
2. Before going she reads the destination guide: emergency numbers and local tips.
3. One evening a taxi takes a wrong turn. She holds the SOS button for 3 seconds and calls the police, then shares her live location with her sister.

### Journey 3: Brian books a massage near his stay (services stage)

1. Brian's booking page shows "Massage therapists within 2 km".
2. He books a 60-minute massage at 18:00 at his guesthouse and pays in the app.
3. The therapist confirms; both see the booking in their Trips.

### Journey 4: a guesthouse owner joins

1. Joyce signs up as a business and creates her listing: rooms, prices, photos and which needs she meets.
2. She submits it; Romoa checks it and gives it the verified mark.
3. Bookings arrive in her dashboard. She checks guests in and gets paid after each stay.

### Everyday use

- **Before a trip:** browse, compare fit scores, book.
- **During a trip:** check the booking, find services and photo spots nearby, keep SOS one tap away.
- **After a trip:** review the stay and services, which helps the next traveller with the same needs.

## How it works behind the scenes

The mobile app and the website talk to one FastAPI backend; only the backend touches the PostgreSQL database, and the money rules live inside the database so no app can break them.

&#91;embedded content: Romoa architecture · built today, plus later services (dashed)\]

The phone app and the website never touch the database directly; the dashed parts are added in Phase 2 and later.

**Stack:** React Native + Expo (TypeScript) mobile app; Next.js website and business dashboard; FastAPI (Python) backend; PostgreSQL database. Later: Redis for background jobs, S3-compatible storage for photos, Expo push notifications, an email service, and a licensed payment partner.

**Rules kept in the database:**

- Prices are stored as whole cents, so totals never have rounding errors.
- A booking locks the room while it is made, so two people can never book the last room at once.
- Unpaid bookings expire after 15 minutes and free the room.
- Confirming a payment twice does nothing the second time, so a retry can't charge twice.
- Cancellation refunds follow the policy shown at booking; refunds and payouts are recorded with every step in a booking history.
- The platform fee is one setting (10% at launch).

**Search:** stays near a point are found by distance on the map (within the km the user picks), with a quick map-box filter first so it stays fast as listings grow.

**Fit For Me:** each business confirms which needs it meets; the score is worked out on the server for each traveller, so it is the same on phone and web.

**Security:** passwords hashed with scrypt; sign-in tokens signed with a long secret and stored in the phone's secure storage; test payments switched off in production; secrets never committed to code; every admin action logged.

**Quality:** automatic checks on every change (code style, database rule tests and API tests) run on GitHub.

## Business model and costs

Romoa is free for travellers and free for businesses to list; it earns a fee on each completed booking.

| Income | Who pays | How it works |
| --- | --- | --- |
| Booking fee | Taken from the business payout | 10% of each stay at launch, set by admins; paid only when the stay is completed |
| Services fee (services stage) | Taken from the provider payout | Same model as stays, rate to test |
| Romoa Plus (later, to test) | Travellers | Optional: AI planner, offline trip pack, extra safety alerts for contacts |
| Featured listings (later) | Businesses | Clearly marked "Featured"; never changes the Fit For Me score |

The fit score is never for sale: a business cannot pay to look like a better fit.

For comparison, [Fresha](https://www.zenoti.com/thecheckin/alternatives/fresha) charges businesses 20% of a first booking from its marketplace, so a 10% fee is a strong offer to small owners.

**Main running costs:**

- Servers and database hosting.
- Payment partner fees on each payment.
- Photo storage.
- Checking new listings (people time).
- Push notifications, email and, later, SMS for safety alerts.
- Maps and location data.

While building, costs can stay near zero on the free tiers of hosting providers. Check each provider's current prices before choosing.

## Growth plan

Romoa grows city by city: sign up the local businesses first, then bring travellers with needs-based guides they can't find elsewhere.

1. **Start in a few cities and go deep.** Launch with a small set of destinations (for example Mombasa, Zanzibar, Nairobi and one more) and list most of the good small stays and services there before adding cities.
2. **Businesses bring travellers.** Every listed business gets a shareable "Book us on Romoa" link and QR code for its own social pages, WhatsApp and front desk.
3. **Needs-based guide pages (search traffic).** Public web pages such as "Family-friendly stays in Mombasa with halal food" or "Step-free hotels in Zanzibar", built with Next.js so search engines rank them. Each ends with "See your fit score in Romoa".
4. **Communities that travel with a need.** Partner with parent groups, Muslim travel groups, disability groups and women's travel groups; they share lists that fit their members.
5. **Photo spots as content.** Spot pages and short videos of the best views, each linking to nearby stays and photographers.
6. **Safety as a reason to keep the app.** Travellers keep Romoa on the phone for SOS and local numbers even when they booked elsewhere, so they come back to book next time.
7. **Android and web first.** Most of the world's travellers outside the US use Android; many competitors lead with iPhone.
8. **Later partners.** Tourism boards, airlines, tour operators and employers that send staff abroad.

**Numbers to watch:** businesses listed per city, verified listings, sign-ups, share of travellers who pick needs, search-to-booking rate, completed stays, repeat bookings, and SOS uses that ended well.

## Risks and how we handle them

The biggest risk is trust: if a stay says "step-free" and has stairs, the traveller is hurt and Romoa loses them, so needs facts must be checked and reported fast.

| Risk | Why it matters | How we handle it |
| --- | --- | --- |
| Wrong needs facts | A parent or wheelchair user arrives to the wrong room | Business confirms each need; Romoa checks before verifying; guests report wrong facts; repeated wrong facts suspend the listing |
| Fake or unsafe listings | Money lost, people at risk | Every listing checked before it goes live; verified mark; suspend and refund tools |
| Payments and fraud | Lost money, legal trouble | Licensed payment partner only; no card numbers stored by Romoa; payouts only after completion; full booking history |
| SOS fails when needed | Life-safety feature | Uses the phone's own call; numbers checked per country; clear note that Romoa doesn't replace emergency services |
| Big platforms copy us | Airbnb already sells services in 260 cities | Lead on needs, small local businesses, safety and Africa/Asia cities the giants cover thinly |
| Too few listings at launch | Empty app, no bookings | Go deep in a few cities before adding more |
| Double bookings | Angry guests and hosts | Room locked in the database during booking; tested rules |
| Name conflict | Expedia's assistant is called Romie | Trademark search before launch; adjust if needed |
| Privacy laws | Location and needs (such as faith or disability) are sensitive | Needs only used for scoring; never sold; delete account and data on request |
| Hosting and data costs grow | Each user costs a little | Fee only on completed bookings; free tiers while building |

## Launch roadmap and what is already built

Phase 1 is built and running on a real phone; Phase 2 (first cities, real payments, business dashboard) is where we go next. Dates are not set yet.

&#91;embedded content: Romoa roadmap · 5 phases, 4 gates\]

Each phase opens only when the gate before it is met, so new features arrive on top of bookings people already trust.

**Already built (Phase 1):**

- FastAPI backend with PostgreSQL, the booking and money rules, and automatic tests.
- Mobile app on Expo SDK 58: animated logo, welcome, sign up and log in, needs picker, Home with trending destinations, Explore and Near me, destination guides, stay pages with Fit For Me, booking with a 15-minute hold, Trips, SOS and Profile.
- Business and admin tools in the backend: listings, rooms, extras, checking, check-in, completion, refunds and fee setting.
- Demo data: 4 destinations and 8 verified stays.

**Open questions:**

- Which 3–5 cities to launch in first.
- Which payment partner (cards and mobile money) for the first countries.
- Final name after the trademark search.

## Sources

Competitor facts checked on the web on 28 November 2026.

- [Airbnb 2025 Summer Release: Services and Experiences](https://news.airbnb.com/en-in/2025-summer-release-now-you-can-airbnb-more-than-an-airbnb/)
- [Skift: Airbnb relaunches Experiences, adds services in 10 categories, 260 cities](https://skift.com/2025/05/13/airbnb-relaunches-experiences-adds-hotel-style-services-latest-move-to-go-beyond-rentals/)
- [Expedia 2024 Spring Release: Romie AI assistant](https://www.expedia.com/newsroom/spring-product-release-2024)
- [Wanderlog on the App Store](https://apps.apple.com/app/id1476732439)
- [TripIt Pro pricing](https://www.tripit.com/es/node/91)
- [Mindtrip Flights launch](https://www.traveldailynews.com/technology/mindtrip-launches-ai-powered-flight-booking-platform/)
- [Skift: Klook at 10](https://skift.com/2024/10/02/klook-at-10-expanding-beyond-travel-experiences)
- [Fresha for business](https://fresha.com/et/business-homepage)
- [Zenoti: Fresha marketplace fee](https://www.zenoti.com/thecheckin/alternatives/fresha)
- [GeoSure on the App Store](https://apps.apple.com/app/id811335043)
- [Sitata Travel Safe on the App Store](https://apps.apple.com/us/app/id963253974)
- [Locationscout](https://locationscout.net/)
- [HappyCow on the App Store](https://apps.apple.com/cv/app/id435871950)
- [HalalTrip on the App Store](https://apps.apple.com/app/id680194589)
- [Wheelmap on the App Store](https://apps.apple.com/mz/app/wheelmap/id399239476)
