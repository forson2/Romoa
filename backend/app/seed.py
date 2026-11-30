"""Load sample data for development:  python -m app.seed

Adds 4 destinations, a demo business owner with 8 verified stays, and a demo traveller.
Safe to run more than once. Never run this against the live database.
"""

from __future__ import annotations

import sys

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
        demo_hash = hash_password(DEMO_PASSWORD)
        for email, name, role in (("hosts@demo.romoa.app", "Demo Hosts", "business"), ("amina@demo.romoa.app", "Amina", "traveller")):
            conn.execute(
                """INSERT INTO users (email, full_name, password_hash, role, needs, email_verified_at)
                   VALUES (%s, %s, %s, %s, %s, now())
                   ON CONFLICT (email) DO NOTHING""",
                (email, name, demo_hash, role, ["kids", "halal"] if role == "traveller" else []),
            )
        owner = conn.execute("SELECT id FROM users WHERE email = 'hosts@demo.romoa.app'").fetchone()[0]
        if conn.execute("SELECT 1 FROM businesses WHERE owner_id = %s", (owner,)).fetchone():
            print("Sample stays already loaded.")
            return
        for dest, name, kind, address, lat, lng, needs, about, rooms, extras in STAYS:
            biz = conn.execute(
                """INSERT INTO businesses (owner_id, destination_id, kind, name, about, address, lat, lng, status,
                                           needs_supported, needs_verified, submitted_at, verified_at)
                   VALUES (%s, (SELECT id FROM destinations WHERE slug = %s), %s, %s, %s, %s, %s, %s, 'verified',
                           %s, true, now(), now())
                   RETURNING id""",
                (owner, dest, kind, name, about, address, lat, lng, needs),
            ).fetchone()[0]
            for room_name, sleeps, units, cents in rooms:
                conn.execute(
                    "INSERT INTO rooms (business_id, name, sleeps, units, price_cents) VALUES (%s, %s, %s, %s, %s)",
                    (biz, room_name, sleeps, units, cents),
                )
            for extra_name, cents in extras:
                conn.execute("INSERT INTO extras (business_id, name, price_cents) VALUES (%s, %s, %s)", (biz, extra_name, cents))
    print(f"Sample data loaded. Demo sign-ins use the password {DEMO_PASSWORD!r}:")
    print("  traveller  amina@demo.romoa.app")
    print("  business   hosts@demo.romoa.app")


def main() -> int:
    seed(get_settings().database_url)
    return 0


if __name__ == "__main__":
    sys.exit(main())
