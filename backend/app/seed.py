"""Load sample data for development:  python -m app.seed --demo   (remove it with: python -m app.clean_demo --yes)

Adds 4 destinations, a demo business owner with verified stays and services, places for the map,
sample reviews and comments, and a demo traveller.
Safe to run more than once. Never run this against the live database.
"""

from __future__ import annotations

import sys
from datetime import UTC, datetime, timedelta

import psycopg
from psycopg.types.json import Jsonb

from .config import get_settings
from .security import hash_password

DEMO_PASSWORD = "romoa-demo-2026"

DESTINATIONS = [
    {
        "slug": "kyoto",
        "interests": ["culture", "nature", "spa"],
        "name": "Kyoto",
        "country": "Japan",
        "city": "Kyoto",
        "lat": 35.0116,
        "lng": 135.7681,
        "summary": "Temples, tea houses and quiet gardens.",
        "emergency": [{"label": "Police", "number": "110"}, {"label": "Ambulance & fire", "number": "119"}],
        "know": [
            {"label": "Currency", "value": "Japanese yen"},
            {"label": "Plugs", "value": "Type A and B"},
            {"label": "Entry", "value": "Check visa rules for your passport"},
        ],
    },
    {
        "slug": "zanzibar",
        "interests": ["beach", "culture", "nature", "adventure"],
        "name": "Zanzibar",
        "country": "Tanzania",
        "city": "Stone Town",
        "lat": -6.1659,
        "lng": 39.2026,
        "summary": "Spice farms, white beaches and old carved doors.",
        "emergency": [{"label": "Emergency (all)", "number": "112"}],
        "know": [
            {"label": "Currency", "value": "Tanzanian shilling"},
            {"label": "Plugs", "value": "Type D and G"},
            {"label": "Entry", "value": "Check visa rules for your passport"},
        ],
    },
    {
        "slug": "mombasa",
        "interests": ["beach", "culture", "spa"],
        "name": "Mombasa",
        "country": "Kenya",
        "city": "Mombasa",
        "lat": -4.0435,
        "lng": 39.6682,
        "summary": "Swahili history, reefs and beach days.",
        "emergency": [{"label": "Police & ambulance", "number": "999 or 112"}],
        "know": [
            {"label": "Currency", "value": "Kenyan shilling"},
            {"label": "Plugs", "value": "Type G"},
            {"label": "Entry", "value": "Kenya eTA: check rules for your passport"},
        ],
    },
    {
        "slug": "lisbon",
        "interests": ["culture", "night"],
        "name": "Lisbon",
        "country": "Portugal",
        "city": "Lisbon",
        "lat": 38.7223,
        "lng": -9.1393,
        "summary": "Hills, trams and tiled streets.",
        "emergency": [{"label": "Emergency (all)", "number": "112"}],
        "know": [
            {"label": "Currency", "value": "Euro"},
            {"label": "Plugs", "value": "Type F"},
            {"label": "Entry", "value": "Schengen rules apply"},
        ],
    },
]

# (destination, name, kind, address, lat, lng, needs, about, rooms[(name, sleeps, units, cents)], extras[(name, cents)])
STAYS = [
    (
        "kyoto",
        "Kaede House",
        "hotel",
        "Higashiyama, Kyoto",
        34.9949,
        135.7850,
        ["kids", "halal", "stepfree", "quiet"],
        "Quiet garden rooms a short walk from the temples, with an evening tea ceremony for guests.",
        [("Family garden room", 4, 3, 18500), ("Tatami double", 2, 6, 14000)],
        [("Spa & massage", 6000), ("Airport pickup", 4500)],
    ),
    (
        "kyoto",
        "Gion Garden Inn",
        "guesthouse",
        "Gion, Kyoto",
        35.0037,
        135.7788,
        ["quiet", "vegan", "solo"],
        "A small inn on a lantern-lit lane in Gion, with a plant-based breakfast every morning.",
        [("Garden single", 1, 4, 9500), ("Lantern double", 2, 4, 13000)],
        [("Kimono rental", 4000), ("Airport pickup", 4500)],
    ),
    (
        "zanzibar",
        "Coral Lane Hotel",
        "hotel",
        "Stone Town",
        -6.1630,
        39.1890,
        ["halal", "solo", "kids"],
        "A restored merchant house with a rooftop terrace over the old town and the harbour.",
        [("Family suite", 4, 2, 12000), ("Courtyard double", 2, 5, 9000)],
        [("Spice farm tour", 3500), ("Airport pickup", 2500)],
    ),
    (
        "zanzibar",
        "Paje Breeze Lodge",
        "guesthouse",
        "Paje beach",
        -6.2667,
        39.5333,
        ["stepfree", "vegan", "quiet"],
        "Beach bungalows on flat ground, steps from the sand, with a vegan-friendly kitchen.",
        [("Beach bungalow", 2, 6, 9500), ("Garden room", 2, 4, 7000)],
        [("Kitesurf lesson", 6000), ("Airport pickup", 4000)],
    ),
    (
        "mombasa",
        "Nyali Shore Hotel",
        "hotel",
        "Nyali beach",
        -4.0435,
        39.7137,
        ["kids", "halal", "stepfree"],
        "A family beach hotel with a kids' pool, ramps throughout and a halal restaurant.",
        [("Family sea-view room", 4, 8, 11000), ("Garden double", 2, 10, 8000)],
        [("Spa & massage", 3000), ("Airport pickup", 2000)],
    ),
    (
        "mombasa",
        "Old Town Courtyard",
        "guesthouse",
        "Old Town",
        -4.0626,
        39.6797,
        ["halal", "solo", "quiet"],
        "A calm Swahili house with a shaded courtyard, five minutes from Fort Jesus.",
        [("Courtyard double", 2, 4, 7000), ("Single room", 1, 3, 4500)],
        [("Old Town guide", 2500), ("Airport pickup", 2000)],
    ),
    (
        "lisbon",
        "Alfama Rooftop Suites",
        "apartment",
        "Alfama",
        38.7114,
        -9.1305,
        ["solo", "vegan", "quiet"],
        "Bright suites on a quiet lane, with a rooftop over the river and a 24-hour desk.",
        [("River suite", 2, 3, 16000), ("City double", 2, 5, 12500)],
        [("Fado night tickets", 3500), ("Airport pickup", 3000)],
    ),
    (
        "lisbon",
        "Belém Family Apartments",
        "apartment",
        "Belém",
        38.6972,
        -9.2063,
        ["kids", "stepfree", "vegan"],
        "Step-free apartments near the river park, with cots and high chairs on request.",
        [("Two-bed apartment", 5, 4, 13000), ("Studio", 2, 6, 9000)],
        [("Bike rental", 2000), ("Airport pickup", 3000)],
    ),
]


# (destination, name, kind, tagline, about, address, lat, lng, needs, duration, cancellation, offers[(name, cents)])
SERVICES = [
    (
        "mombasa",
        "Nyali Spa & Massage",
        "spa",
        "Female therapist available",
        "Relaxing massage for adults while kids play in the supervised corner. Halal-friendly products.",
        "Nyali",
        -4.0391,
        39.7166,
        ["kids", "halal", "solo", "quiet"],
        "60 min",
        "free_3_days",
        [("Family massage & spa", 3000), ("Couples massage", 5500)],
    ),
    (
        "mombasa",
        "Golden Hour Family Photos",
        "photographer",
        "1-hour shoot at golden hour",
        "Family photos on Nyali beach at golden hour. 30 edited photos sent within 2 days.",
        "Nyali beach",
        -4.0458,
        39.7199,
        ["kids", "photo"],
        "1 hour",
        "free_3_days",
        [("Beach family shoot", 5000)],
    ),
    (
        "mombasa",
        "Pwani Family Drivers",
        "driver",
        "Car seats for kids",
        "Air-conditioned car with child seats. Your driver can wait while you visit places.",
        "Picks you up",
        -4.0520,
        39.6950,
        ["kids", "solo", "stepfree"],
        "8 hours",
        "free_3_days",
        [("Driver for the day", 4500), ("Airport transfer", 2000)],
    ),
    (
        "mombasa",
        "Creek Sunset Dhow",
        "guide",
        "Life jackets for kids",
        "A traditional dhow sail along Tudor Creek with snacks. Kids' life jackets included.",
        "Tudor Creek",
        -4.0560,
        39.6720,
        ["kids", "photo", "halal"],
        "2 hours",
        "free_3_days",
        [("Sunset dhow trip", 4000)],
    ),
    (
        "mombasa",
        "Old Town Walks with Saida",
        "guide",
        "Small groups, women guides",
        "A slow walk through the Old Town lanes and Fort Jesus, with stories from a local guide.",
        "Old Town",
        -4.0618,
        39.6790,
        ["solo", "halal", "kids"],
        "2.5 hours",
        "free_3_days",
        [("Old Town walk for 4", 6000)],
    ),
    (
        "mombasa",
        "Swahili Kitchen at Home",
        "chef",
        "Cooks at your stay",
        "A home-style Swahili dinner cooked at your stay, all halal, with a kids menu.",
        "Comes to you",
        -4.0480,
        39.7050,
        ["halal", "kids", "gluten"],
        "Dinner",
        "free_7_days",
        [("Swahili dinner for 4", 3500)],
    ),
    (
        "zanzibar",
        "Stone Town Heritage Walks",
        "guide",
        "History, doors and spice market",
        "Two hours through Stone Town's carved doors, markets and the old slave market memorial.",
        "Stone Town",
        -6.1622,
        39.1880,
        ["solo", "kids", "halal"],
        "2 hours",
        "free_3_days",
        [("Stone Town walk", 2500)],
    ),
    (
        "zanzibar",
        "Spice Island Massage",
        "spa",
        "Beach massage, female therapists",
        "Coconut-oil massage in a shaded beach hut. Quiet, unhurried and calm.",
        "Paje",
        -6.2650,
        39.5340,
        ["solo", "quiet", "halal"],
        "60 min",
        "free_3_days",
        [("Beach massage", 3500)],
    ),
    (
        "zanzibar",
        "Island Photo Walks",
        "photographer",
        "Sunset at Forodhani",
        "A relaxed photo walk ending at Forodhani at sunset. 25 edited photos.",
        "Stone Town",
        -6.1595,
        39.1870,
        ["photo", "kids"],
        "1.5 hours",
        "free_3_days",
        [("Sunset photo walk", 4500)],
    ),
    (
        "kyoto",
        "Higashiyama Tea & Walks",
        "guide",
        "Quiet temple routes",
        "An early walk through Higashiyama before the crowds, with a tea stop.",
        "Higashiyama",
        34.9980,
        135.7810,
        ["quiet", "stepfree", "solo"],
        "3 hours",
        "free_3_days",
        [("Morning temple walk", 6500)],
    ),
    (
        "kyoto",
        "Kimono Portraits Kyoto",
        "photographer",
        "Portraits in old lanes",
        "Portraits in the lanes of Gion with kimono help included.",
        "Gion",
        35.0030,
        135.7760,
        ["photo", "solo"],
        "1 hour",
        "free_7_days",
        [("Kimono portrait session", 9000)],
    ),
    (
        "lisbon",
        "Alfama Food Walk",
        "guide",
        "Small tastings, vegan options",
        "A slow walk through Alfama with tastings at family-run places. Vegan options at every stop.",
        "Alfama",
        38.7120,
        -9.1300,
        ["vegan", "solo", "gluten"],
        "3 hours",
        "free_3_days",
        [("Food walk", 5500)],
    ),
    (
        "lisbon",
        "Lisbon Family Drivers",
        "driver",
        "Child seats, step-free vans",
        "Day trips to Sintra and Cascais in step-free vans with child seats.",
        "Picks you up",
        38.7250,
        -9.1500,
        ["kids", "stepfree"],
        "8 hours",
        "free_3_days",
        [("Day trip with driver", 18000)],
    ),
]

# (destination, kind, tag, name, note, best_time, lat, lng)
PLACES = [
    ("mombasa", "photo", "Beaches", "Nyali beach", "Calm water and wide sand", "golden hour ~18:10", -4.0420, 39.7225),
    ("mombasa", "photo", "Culture", "Fort Jesus", "16th-century fort on the harbour", "late afternoon", -4.0627, 39.6795),
    ("mombasa", "quiet", "Nature", "Haller Park", "Nature park with giraffes and shade", "mornings", -4.0060, 39.7290),
    ("mombasa", "quiet", "Calm", "Mama Ngina waterfront", "Sea breeze and benches", "early evening", -4.0730, 39.6760),
    ("mombasa", "todo", "Culture", "Old Town lanes", "Carved doors and coffee sellers", "before 10:00", -4.0610, 39.6785),
    ("mombasa", "todo", "Adventure", "Mombasa Marine Park", "Snorkelling on the reef by boat", "low tide", -4.0300, 39.7450),
    ("zanzibar", "photo", "Culture", "Forodhani Gardens", "Seafront park and food market", "sunset", -6.1590, 39.1875),
    ("zanzibar", "quiet", "Nature", "Jozani Forest", "Shady boardwalks and red colobus monkeys", "mornings", -6.2600, 39.4100),
    ("zanzibar", "todo", "Adventure", "Prison Island", "Giant tortoises and a short boat ride", "morning", -6.1330, 39.1660),
    ("zanzibar", "photo", "Beaches", "Paje beach", "White sand and shallow water", "sunrise", -6.2680, 39.5370),
    ("kyoto", "photo", "Culture", "Fushimi Inari", "Thousands of red gates up the hill", "before 8:00", 34.9671, 135.7727),
    ("kyoto", "quiet", "Calm", "Philosopher's Path", "Canal-side walk under cherry trees", "early morning", 35.0270, 135.7948),
    ("kyoto", "photo", "Nature", "Arashiyama bamboo grove", "Tall bamboo paths", "before 8:00", 35.0170, 135.6713),
    ("kyoto", "todo", "Culture", "Kiyomizu-dera", "Wooden temple terrace over the city", "late afternoon", 34.9949, 135.7850),
    ("lisbon", "photo", "Views", "Miradouro da Senhora do Monte", "Wide view over the city", "sunset", 38.7190, -9.1325),
    ("lisbon", "quiet", "Calm", "Jardim da Estrela", "Shady garden with a pond", "afternoon", 38.7140, -9.1600),
    ("lisbon", "todo", "Culture", "Belém Tower", "Riverside tower and gardens", "morning", 38.6916, -9.2160),
]

# (business name, author, traveller type, rating, text, days ago)
REVIEWS = [
    (
        "Nyali Shore Hotel",
        "Fatma",
        "family",
        5,
        "Cots were ready and the pool has a shallow end. Staff helped with the stroller every day.",
        12,
    ),
    (
        "Nyali Shore Hotel",
        "Yusuf",
        "halal",
        5,
        "Everything in the restaurant is halal and there is a quiet prayer room near reception.",
        30,
    ),
    ("Nyali Shore Hotel", "Amani", "solo", 4, "Felt safe, the front desk is open all night. Rooms facing the road are a bit noisy.", 41),
    ("Nyali Shore Hotel", "Peter", "family", 4, "The kids' pool kept them busy every morning. Breakfast gets busy after 9.", 70),
    ("Old Town Courtyard", "Wanjiru", "solo", 5, "Quiet courtyard and the host walked me to Fort Jesus on the first day.", 20),
    ("Old Town Courtyard", "Omar", "halal", 4, "Lovely breakfast, all halal. Small rooms but very clean.", 55),
    ("Coral Lane Hotel", "Grace", "friends", 5, "The rooftop at sunset was the best part of our trip.", 18),
    ("Paje Breeze Lodge", "Lena", "access", 5, "Flat paths everywhere, easy with a wheelchair right to the sand.", 25),
    ("Kaede House", "Hana", "family", 5, "Garden rooms were calm and the tea ceremony was lovely for the kids.", 33),
    ("Gion Garden Inn", "Maya", "solo", 5, "Safe lane, kind hosts and a great plant-based breakfast.", 15),
    ("Alfama Rooftop Suites", "Sofia", "couple", 4, "Beautiful rooftop. The hill up is steep, take a tuk-tuk.", 22),
    ("Belém Family Apartments", "Tom", "family", 5, "Cot and high chair waiting for us, and the park is next door.", 40),
    ("Nyali Spa & Massage", "Amani", "solo", 5, "Lovely female therapist and very clean rooms.", 9),
    ("Nyali Spa & Massage", "Hassan", "family", 4, "The kids' corner made it easy for both of us to relax.", 26),
    ("Golden Hour Family Photos", "Fatma", "family", 5, "Patient with our toddler and the photos are beautiful.", 14),
    ("Golden Hour Family Photos", "Joseph", "couple", 4, "Knew the best spots for sunset light.", 48),
    ("Pwani Family Drivers", "Wanjiru", "solo", 5, "Felt safe, and he shared live location with my sister.", 11),
    ("Pwani Family Drivers", "Ali", "family", 4, "Car seats were clean and fitted properly.", 37),
    ("Creek Sunset Dhow", "Grace", "friends", 5, "Best sunset of our trip. Bring a light jacket.", 19),
    ("Creek Sunset Dhow", "Omar", "family", 4, "Calm water and the crew were great with kids.", 44),
    ("Old Town Walks with Saida", "Mary", "family", 5, "Saida made history fun for the kids.", 28),
    ("Swahili Kitchen at Home", "Yusuf", "halal", 5, "Pilau and coconut fish were amazing.", 16),
    ("Swahili Kitchen at Home", "Mary", "family", 4, "Kids loved the mandazi for dessert.", 52),
    ("Stone Town Heritage Walks", "Lena", "solo", 5, "Patient guide, lots of shade stops.", 21),
    ("Spice Island Massage", "Grace", "friends", 5, "So calm, right by the sea.", 13),
    ("Alfama Food Walk", "Sofia", "couple", 5, "Every stop had something vegan. Loved it.", 17),
]

# Starting ratings per destination: (5 stars, 4 stars, 3 stars). Travellers' own ratings add to these.
RATINGS = {"mombasa": (14, 5, 1), "zanzibar": (11, 6, 1), "kyoto": (18, 2, 0), "lisbon": (10, 6, 1)}


def _rows(*rows):
    return [{"item": r[0], "note": r[1], "low": r[2], "high": r[3]} for r in rows]


# Local know-how per destination. Prices are typical ranges to check against reports from travellers.
LOCAL = {
    "mombasa": {
        "utc_offset": 3,
        "currency": "KES",
        "usd_rate": 0.0077,
        "prices": [
            {
                "icon": "🚕",
                "title": "Getting around",
                "rows": _rows(
                    ("Taxi, airport to Nyali", "About 40 min · agree before you leave", 2000, 3000),
                    ("Ride-hailing app, same trip", "Usually cheaper than street taxis", 1200, 2000),
                    ("Tuk-tuk, short ride", "Under 3 km", 150, 300),
                    ("Matatu (minibus) ride", "Ask the conductor", 50, 100),
                ),
            },
            {
                "icon": "🍽",
                "title": "Food & drink",
                "rows": _rows(
                    ("Bottle of water, 1 L", "Shop price · more at hotels", 60, 100),
                    ("Local lunch (pilau, biryani)", "Small Old Town restaurant", 300, 700),
                    ("Mandazi or samosa", "Street snack", 20, 50),
                    ("Fresh coconut", "At the beach", 50, 100),
                ),
            },
            {
                "icon": "🛍",
                "title": "Shopping & extras",
                "rows": _rows(
                    ("Local SIM card", "Bring your passport", 100, 200),
                    ("Kikoi or kanga cloth", "Bargain at markets", 500, 1200),
                    ("Beach chair & umbrella", "Per day", 300, 500),
                ),
            },
        ],
        "essentials": [
            {"icon": "🔌", "title": "Plugs & power", "body": "Type G (three square pins, like the UK), 240 V. Bring an adapter."},
            {
                "icon": "📶",
                "title": "SIM cards & data",
                "body": "Buy at an official Safaricom or Airtel shop with your passport. Data bundles are cheap.",
            },
            {
                "icon": "💧",
                "title": "Water",
                "body": "Don't drink tap water. Use bottled or filtered water, also for brushing teeth with kids.",
            },
            {
                "icon": "💳",
                "title": "Paying",
                "body": "M-Pesa (mobile money) is everywhere. Carry small notes for tuk-tuks, tips and markets.",
            },
            {"icon": "🆘", "title": "Emergency", "body": "Police & ambulance: 999 or 112."},
        ],
        "customs": [
            {
                "tag": "Dress",
                "title": "Cover up in the Old Town",
                "body": "Mombasa's Old Town is mostly Muslim. Cover shoulders and knees. Swimwear is for the beach and the pool.",
            },
            {
                "tag": "Money",
                "title": "Bargaining is normal at markets",
                "body": "Start around half the first price and meet in the middle. Not in supermarkets or restaurants.",
            },
            {
                "tag": "Tips",
                "title": "Tipping is welcome, not required",
                "body": "About 10% in restaurants if service isn't included. Small tips for porters and guides.",
            },
            {
                "tag": "Manners",
                "title": "Use your right hand",
                "body": "Give and take money and food with your right hand. Greet people before asking for something.",
            },
            {
                "tag": "Photos",
                "title": "Ask before photographing people",
                "body": "Some people ask for a small fee. Never photograph police or government buildings.",
            },
            {
                "tag": "Watch out",
                "title": "Beach sellers offering tours",
                "body": "Friendly but pushy. Book boat trips and guides through verified services instead.",
            },
        ],
        "hours": [
            {"what": "Shops", "when": "About 8:00–18:00"},
            {"what": "Friday midday", "when": "Many Old Town shops close for prayers"},
            {"what": "Banks", "when": "Mon–Fri, Sat mornings"},
            {"what": "Beach sun", "when": "Strongest 11:00–15:00"},
        ],
    },
    "zanzibar": {
        "utc_offset": 3,
        "currency": "TZS",
        "usd_rate": 0.00038,
        "prices": [
            {
                "icon": "🚕",
                "title": "Getting around",
                "rows": _rows(
                    ("Taxi, airport to Stone Town", "About 20 min · agree first", 30000, 50000),
                    ("Taxi, Stone Town to Paje", "About 1 hour", 100000, 150000),
                    ("Dala-dala (shared minibus)", "Local routes", 1000, 2000),
                ),
            },
            {
                "icon": "🍽",
                "title": "Food & drink",
                "rows": _rows(
                    ("Bottle of water, 1.5 L", "Shop price", 1000, 2000),
                    ("Forodhani night market plate", "Seafood and Zanzibar pizza", 10000, 25000),
                    ("Spiced tea or coffee", "Street stall", 500, 1500),
                ),
            },
        ],
        "essentials": [
            {"icon": "🔌", "title": "Plugs & power", "body": "Mostly Type G (UK style), some Type D. 230 V."},
            {"icon": "💧", "title": "Water", "body": "Don't drink tap water. Use bottled water."},
            {
                "icon": "💵",
                "title": "Paying",
                "body": "US dollars and Tanzanian shillings are both used. Cards work in hotels; carry cash for markets.",
            },
            {"icon": "🆘", "title": "Emergency", "body": "Emergency: 112."},
        ],
        "customs": [
            {
                "tag": "Dress",
                "title": "Cover up in Stone Town and villages",
                "body": "Zanzibar is mostly Muslim. Cover shoulders and knees away from the beach.",
            },
            {
                "tag": "Ramadan",
                "title": "During Ramadan",
                "body": "Avoid eating, drinking or smoking in public during the day. Many places open after sunset.",
            },
            {
                "tag": "Money",
                "title": "Agree prices first",
                "body": "For taxis, boats and tours, agree the price and the currency before you start.",
            },
        ],
        "hours": [
            {"what": "Shops", "when": "About 9:00–19:00"},
            {"what": "Forodhani market", "when": "From sunset"},
        ],
    },
    "kyoto": {
        "utc_offset": 9,
        "currency": "JPY",
        "usd_rate": 0.0067,
        "prices": [
            {
                "icon": "🚃",
                "title": "Getting around",
                "rows": _rows(
                    ("City bus ride", "Flat fare in the centre", 230, 230),
                    ("Subway ride", "By distance", 220, 360),
                    ("Taxi, short ride", "Meters are used", 800, 1500),
                ),
            },
            {
                "icon": "🍜",
                "title": "Food & drink",
                "rows": _rows(
                    ("Bowl of ramen or udon", "Casual restaurant", 800, 1300),
                    ("Drink from a vending machine", "Everywhere", 120, 200),
                    ("Matcha and a sweet", "Tea house", 600, 1200),
                ),
            },
        ],
        "essentials": [
            {"icon": "🔌", "title": "Plugs & power", "body": "Type A and B (two flat pins), 100 V. Check your chargers."},
            {"icon": "💧", "title": "Water", "body": "Tap water is safe to drink."},
            {
                "icon": "💳",
                "title": "Paying",
                "body": "Get a rechargeable IC card for trains, buses and convenience stores. Carry some cash.",
            },
            {"icon": "🆘", "title": "Emergency", "body": "Police: 110 · Ambulance & fire: 119."},
        ],
        "customs": [
            {"tag": "Tips", "title": "Don't tip", "body": "Tipping isn't expected and can confuse people. Good service is normal."},
            {"tag": "Manners", "title": "Quiet on buses and trains", "body": "Keep your voice low and don't take phone calls."},
            {
                "tag": "Temples",
                "title": "Shoes off indoors",
                "body": "Take shoes off where you see a step up or slippers. Some temples don't allow photos inside.",
            },
        ],
        "hours": [
            {"what": "Temples", "when": "Many open about 8:30–17:00"},
            {"what": "Shops", "when": "About 10:00–20:00"},
        ],
    },
    "lisbon": {
        "utc_offset": 0,
        "currency": "EUR",
        "usd_rate": 1.08,
        "prices": [
            {
                "icon": "🚋",
                "title": "Getting around",
                "rows": _rows(
                    ("Metro ride", "With a reloadable card", 1.8, 1.8),
                    ("Tram 28 ride, ticket on board", "Cheaper with a card", 3, 3.5),
                    ("Taxi or ride app, airport to centre", "About 20 min", 12, 20),
                ),
            },
            {
                "icon": "🍽",
                "title": "Food & drink",
                "rows": _rows(
                    ("Pastel de nata", "Bakery", 1.2, 1.6),
                    ("Espresso (bica)", "At the counter", 0.8, 1.2),
                    ("Lunch menu of the day", "Small local restaurant", 10, 15),
                ),
            },
        ],
        "essentials": [
            {"icon": "🔌", "title": "Plugs & power", "body": "Type F (two round pins), 230 V."},
            {"icon": "💧", "title": "Water", "body": "Tap water is safe to drink."},
            {"icon": "🆘", "title": "Emergency", "body": "Emergency: 112."},
        ],
        "customs": [
            {"tag": "Watch out", "title": "Pickpockets on busy trams", "body": "Keep bags closed on Tram 28 and in crowded viewpoints."},
            {"tag": "Tips", "title": "Small tips are enough", "body": "Rounding up or about 5–10% in restaurants is plenty."},
            {
                "tag": "Food",
                "title": "Starters on the table aren't free",
                "body": "Bread, olives and cheese brought to the table are charged if you eat them. Say no thanks if you don't want them.",
            },
        ],
        "hours": [
            {"what": "Shops", "when": "About 10:00–19:00, some close Sunday"},
            {"what": "Lunch", "when": "About 12:30–15:00"},
        ],
    },
}

# (destination, author, traveller type, text, days ago)
COMMENTS = [
    ("mombasa", "Fatma", "family", "Go to Nyali beach early. The water is calm and shallow for little ones before 10.", 3),
    ("mombasa", "Yusuf", "halal", "Easy to find halal food everywhere in the Old Town. Try the biryani near Fort Jesus.", 9),
    ("mombasa", "Wanjiru", "solo", "I felt safe walking in Nyali in the day. Use a booked driver after dark.", 15),
    ("zanzibar", "Grace", "friends", "Forodhani food market at sunset is a must. Bring cash.", 6),
    ("zanzibar", "Lena", "access", "Stone Town lanes are narrow and uneven. Paje is much easier with a wheelchair.", 20),
    ("kyoto", "Maya", "solo", "Start Fushimi Inari before 8 and you will have the gates almost to yourself.", 4),
    ("kyoto", "Hana", "family", "Buses are full at weekends. Walking between temples was easier with kids.", 12),
    ("lisbon", "Sofia", "couple", "Wear good shoes, the hills are steep and the stones are slippery.", 7),
]


def seed(url: str) -> None:
    with psycopg.connect(url) as conn:
        for d in DESTINATIONS:
            conn.execute(
                """INSERT INTO destinations (slug, name, country, city, summary, lat, lng, emergency, know, interests)
                   VALUES (%(slug)s, %(name)s, %(country)s, %(city)s, %(summary)s, %(lat)s, %(lng)s, %(emergency)s, %(know)s,
                           %(interests)s)
                   ON CONFLICT (slug) DO NOTHING""",
                {**d, "emergency": Jsonb(d["emergency"]), "know": Jsonb(d["know"])},
            )
        conn.execute(
            """UPDATE destinations SET
                 tagline = CASE slug WHEN 'mombasa' THEN 'Beaches & Old Town' WHEN 'zanzibar' THEN 'Islands & Stone Town'
                                     WHEN 'kyoto' THEN 'Temples & gardens' WHEN 'lisbon' THEN 'Hills & old trams' ELSE tagline END,
                 best_months = CASE slug WHEN 'mombasa' THEN 'Jan–Mar' WHEN 'zanzibar' THEN 'Jun–Oct'
                                         WHEN 'kyoto' THEN 'Mar–May' WHEN 'lisbon' THEN 'Apr–Jun' ELSE best_months END
               WHERE tagline = ''"""
        )
        demo_hash = hash_password(DEMO_PASSWORD)
        for email, name, role in (("hosts@demo.romoa.app", "Demo Hosts", "business"), ("amina@demo.romoa.app", "Amina", "traveller")):
            conn.execute(
                """INSERT INTO users (email, full_name, password_hash, role, needs, email_verified_at)
                   VALUES (%s, %s, %s, %s, %s, now())
                   ON CONFLICT (email) DO NOTHING""",
                (email, name, demo_hash, role, ["kids", "halal"] if role == "traveller" else []),
            )
        owner = conn.execute("SELECT id FROM users WHERE email = 'hosts@demo.romoa.app'").fetchone()[0]

        # Each part below loads once, so running the seed again after an update only adds what is new.
        if not conn.execute(
            "SELECT 1 FROM businesses WHERE owner_id = %s AND kind IN ('hotel', 'guesthouse', 'apartment')", (owner,)
        ).fetchone():
            for dest, name, kind, address, lat, lng, needs, about, rooms, extras in STAYS:
                biz = _business(conn, owner, dest, kind, name, about, address, lat, lng, needs)
                for room_name, sleeps, units, cents in rooms:
                    conn.execute(
                        "INSERT INTO rooms (business_id, name, sleeps, units, price_cents) VALUES (%s, %s, %s, %s, %s)",
                        (biz, room_name, sleeps, units, cents),
                    )
                for extra_name, cents in extras:
                    conn.execute("INSERT INTO extras (business_id, name, price_cents) VALUES (%s, %s, %s)", (biz, extra_name, cents))
            print("Loaded sample stays.")

        if not conn.execute("SELECT 1 FROM businesses WHERE owner_id = %s AND NOT romoa_is_stay(kind)", (owner,)).fetchone():
            for dest, name, kind, tagline, about, address, lat, lng, needs, duration, cancel, offers in SERVICES:
                biz = _business(conn, owner, dest, kind, name, about, address, lat, lng, needs)
                conn.execute(
                    "UPDATE businesses SET tagline = %s, duration_label = %s, cancellation = %s WHERE id = %s",
                    (tagline, duration, cancel, biz),
                )
                for offer, cents in offers:
                    conn.execute("INSERT INTO extras (business_id, name, price_cents) VALUES (%s, %s, %s)", (biz, offer, cents))
            print("Loaded sample services.")

        for dest, kind, tag, name, note, best, lat, lng in PLACES:
            conn.execute(
                """INSERT INTO places (destination_id, kind, tag, name, note, best_time, lat, lng)
                   VALUES ((SELECT id FROM destinations WHERE slug = %s), %s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT (destination_id, name) DO NOTHING""",
                (dest, kind, tag, name, note, best, lat, lng),
            )

        if not conn.execute("SELECT 1 FROM reviews LIMIT 1").fetchone():
            for biz_name, author, who, rating, text, ago in REVIEWS:
                conn.execute(
                    """INSERT INTO reviews (business_id, author_name, traveller_type, rating, body, created_at)
                       SELECT id, %s, %s, %s, %s, now() - make_interval(days => %s) FROM businesses
                       WHERE owner_id = %s AND name = %s""",
                    (author, who, rating, text, ago, owner, biz_name),
                )
            for dest, author, who, text, ago in COMMENTS:
                conn.execute(
                    """INSERT INTO destination_comments (destination_id, author_name, traveller_type, body, created_at)
                       SELECT id, %s, %s, %s, now() - make_interval(days => %s) FROM destinations WHERE slug = %s""",
                    (author, who, text, ago, dest),
                )
            print("Loaded sample reviews and comments.")

        for slug, info in LOCAL.items():
            conn.execute("UPDATE destinations SET local_info = %s WHERE slug = %s AND local_info = '{}'::jsonb", (Jsonb(info), slug))

        _demo_profile(conn)
        if not conn.execute("SELECT 1 FROM users WHERE email = 'fatma@demo.romoa.app'").fetchone():
            _demo_guests(conn, owner, demo_hash)
            print("Loaded sample guests, requests and messages for the business side.")

        if not conn.execute("SELECT 1 FROM destination_ratings LIMIT 1").fetchone():
            for slug, counts in RATINGS.items():
                for stars, n in zip((5, 4, 3), counts, strict=True):
                    conn.execute(
                        """INSERT INTO destination_ratings (destination_id, rating)
                           SELECT d.id, %s FROM destinations d, generate_series(1, %s) WHERE d.slug = %s""",
                        (stars, n, slug),
                    )
            print("Loaded starting ratings.")
    print(f"Sample data ready. Demo sign-ins use the password {DEMO_PASSWORD!r}:")
    print("  traveller  amina@demo.romoa.app")
    print("  business   hosts@demo.romoa.app")


# Guests of Nyali Shore Hotel, so the business side has requests, arrivals, messages and payouts to show.
GUESTS = [
    # email, name, needs, room, check-in offset (days from today), nights, guests, state, answer hours
    ("fatma@demo.romoa.app", "Fatma K.", ["kids", "halal"], 0, 14, 3, 3, "request", 21),
    ("wanjiru@demo.romoa.app", "Wanjiru M.", ["solo", "quiet"], 1, 16, 2, 1, "request", 3),
    ("grace@demo.romoa.app", "Grace O.", [], 1, 4, 2, 2, "accepted", 0),
    ("yuki@demo.romoa.app", "Yuki T.", ["quiet"], 1, 20, 3, 2, "accepted", 0),
    ("hassan@demo.romoa.app", "Hassan A.", ["kids", "halal"], 0, 0, 3, 4, "arriving", 0),
    ("joseph@demo.romoa.app", "Joseph N.", ["quiet"], 1, -4, 4, 2, "completed", 0),
    ("peter@demo.romoa.app", "Peter M.", [], 1, -2, 2, 2, "refunded", 0),
]
GUEST_MESSAGES = {
    "hassan@demo.romoa.app": [
        (True, "en", "Hi! We land at 12:15. Can the driver wait if the flight is late?"),
        (False, "en", "Yes, he tracks your flight. He will hold a sign with your name."),
        (True, "en", "Thank you! Are the 2 cots ready for check-in?"),
    ],
    "yuki@demo.romoa.app": [
        (True, "ja", "こんにちは！チェックアウト後に荷物を預けられますか？フライトは夜です。"),
        (False, "en", "Yes, of course. We keep bags free of charge until you leave."),
        (True, "ja", "ありがとうございます！静かな部屋はありますか？"),
    ],
    "fatma@demo.romoa.app": [(True, "en", "Is breakfast halal? We are travelling with a 4 year old.")],
}


def _demo_profile(conn):
    """What travellers see about Nyali Shore Hotel, so the business profile isn't empty."""
    conn.execute(
        """UPDATE businesses SET tagline = COALESCE(NULLIF(tagline, ''), 'Family beach hotel, 2 minutes from the sand'),
                  amenities = '{wifi,pool,halal_breakfast,airport,beach,kids}', languages = '{en,sw,ar}',
                  directions = 'Next to Nyali Centre, blue gate', whatsapp = true,
                  rules = '{"smoking": false, "parties": false, "pets": false}', phone = '+254 712 345 678'
           WHERE name = 'Nyali Shore Hotel' AND amenities = '{}'"""
    )


def _demo_guests(conn, owner, demo_hash):
    hotel = conn.execute("SELECT id, currency FROM businesses WHERE owner_id = %s AND name = 'Nyali Shore Hotel'", (owner,)).fetchone()
    if hotel is None:
        return
    rooms = conn.execute("SELECT id, price_cents FROM rooms WHERE business_id = %s ORDER BY price_cents DESC", (hotel[0],)).fetchall()
    for email, name, needs, room_ix, offset, nights, guests, state, hours in GUESTS:
        guest = conn.execute(
            """INSERT INTO users (email, full_name, password_hash, needs, email_verified_at)
               VALUES (%s, %s, %s, %s, now()) RETURNING id""",
            (email, name, demo_hash, needs),
        ).fetchone()[0]
        room_id, price = rooms[min(room_ix, len(rooms) - 1)]
        total = price * nights
        fee = round(total * 0.1)
        status = {"request": "held", "accepted": "held", "arriving": "held", "completed": "completed", "refunded": "refunded"}[state]
        refund = total if state == "refunded" else 0
        bk = conn.execute(
            """INSERT INTO bookings (ref, traveller_id, business_id, room_id, check_in, check_out, guests, status, currency,
                                     room_price_cents, total_cents, refund_cents, fee_cents, payout_cents,
                                     accepted_at, answer_by, created_at)
               VALUES (romoa_new_ref(), %s, %s, %s, current_date + %s, current_date + %s, %s, %s, %s, %s, %s, %s, %s, %s,
                       %s, %s, now() - interval '2 days')
               RETURNING id""",
            (
                guest,
                hotel[0],
                room_id,
                offset,
                offset + nights,
                guests,
                status,
                hotel[1],
                price,
                total,
                refund,
                0 if refund else fee,
                0 if refund else total - fee,
                None if state == "request" else datetime.now(UTC) - timedelta(days=1),
                datetime.now(UTC) + timedelta(hours=hours) if state == "request" else None,
            ),
        ).fetchone()[0]
        conn.execute(
            "INSERT INTO payments (booking_id, provider, provider_ref, amount_cents, status) VALUES (%s, 'test', %s, %s, %s)",
            (bk, f"demo-{bk}", total, {"completed": "released", "refunded": "refunded"}.get(state, "held")),
        )
        if state == "refunded":
            conn.execute("UPDATE bookings SET decline_reason = '' WHERE id = %s", (bk,))
            conn.execute(
                "INSERT INTO booking_events (booking_id, from_status, to_status, note) VALUES (%s, 'held', 'refunded', %s)",
                (bk, "Cancelled by the guest inside the free cancellation time, full refund"),
            )
        convo = None
        if GUEST_MESSAGES.get(email):
            convo = conn.execute(
                "INSERT INTO conversations (traveller_id, business_id) VALUES (%s, %s) RETURNING id", (guest, hotel[0])
            ).fetchone()[0]
        for i, (from_guest, lang, body) in enumerate(GUEST_MESSAGES.get(email, [])):
            conn.execute(
                """INSERT INTO messages (conversation_id, booking_id, sender_id, from_guest, body, lang, created_at, read_at)
                   VALUES (%s, %s, %s, %s, %s, %s, now() - make_interval(mins => %s), %s)""",
                (
                    convo,
                    bk,
                    guest if from_guest else owner,
                    from_guest,
                    body,
                    lang,
                    (3 - i) * 40,
                    None if from_guest and i == len(GUEST_MESSAGES[email]) - 1 else datetime.now(UTC),
                ),
            )


def _business(conn, owner, dest, kind, name, about, address, lat, lng, needs):
    return conn.execute(
        """INSERT INTO businesses (owner_id, destination_id, kind, name, about, address, lat, lng, status,
                                   needs_supported, needs_verified, submitted_at, verified_at)
           VALUES (%s, (SELECT id FROM destinations WHERE slug = %s), %s, %s, %s, %s, %s, %s, 'verified',
                   %s, true, now(), now())
           RETURNING id""",
        (owner, dest, kind, name, about, address, lat, lng, needs),
    ).fetchone()[0]


def main() -> int:
    # Sample data is only for trying things out. It never loads by accident.
    if "--demo" not in sys.argv[1:]:
        print("This fills the database with made-up places, people and bookings for testing.")
        print("Nothing was added. To load it anyway:  python -m app.seed --demo")
        print("To remove it later:                    python -m app.clean_demo --yes")
        return 1
    seed(get_settings().database_url)
    return 0


if __name__ == "__main__":
    sys.exit(main())
