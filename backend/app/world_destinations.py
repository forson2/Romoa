"""Ready-made destinations for Romoa: trending places for 2026–27 and the classics, worldwide.

Added by `python -m app.add_destinations` (see that file). Everything here can be changed later in Admin › Destinations.
Prices are in each place's own money, as a guide, from December 2026. Exchange rates are from 18 December 2026.
Photos are found on Wikimedia Commons by the `photos` and `shots` search words, and only open-licence photos are used.
"""

from __future__ import annotations


def _p(item: str, low: float, high: float | None = None, note: str = "") -> dict:
    return {"item": item, "note": note, "low": low, "high": high if high is not None else low}


def _food(*rows: dict) -> dict:
    return {"icon": "🍽️", "title": "Food and drink", "rows": list(rows)}


def _move(*rows: dict) -> dict:
    return {"icon": "🚕", "title": "Getting around and entry", "rows": list(rows)}


def _e(*pairs: tuple[str, str]) -> list[dict]:
    return [{"label": a, "number": b} for a, b in pairs]


# Each destination:
#   photos: (Commons search words, caption) — the first that works becomes the cover
#   todo:   (type, name, one line)
#   shots:  (name, tip for the shot, best time, lat, lng, Commons search words)
DESTINATIONS: list[dict] = [
    # ---------------- Africa ----------------
    {
        "name": "Zanzibar", "country": "Tanzania", "region": "Unguja Island",
        "tagline": "Spice-island beaches, Stone Town alleys and dhows at sunset",
        "summary": (
            "Zanzibar mixes powder-white beaches with one of Africa's oldest living towns. Stone Town, a UNESCO World Heritage "
            "Site, is a maze of carved doors, rooftop cafés and markets that smell of cloves and cardamom. The north (Nungwi, "
            "Kendwa) has calm water you can swim in at any tide; the east (Paje, Jambiani) has wide lagoons, seaweed farms and "
            "some of the best kitesurfing in Africa. Add a spice farm tour, red colobus monkeys in Jozani Forest, snorkelling "
            "at Mnemba Atoll and the Forodhani night food market. Good for couples, friends and families who want beach time "
            "with real culture."
        ),
        "interests": ["beach", "culture", "nature", "spa"], "good_for": ["couples", "families", "friends", "solo_women"],
        "months": [1, 2, 6, 7, 8, 9, 10, 12], "lat": -6.1659, "lng": 39.2026,
        "weather": "26–32°, long rains Apr–May", "plugs": "Type G (and D), 230V", "currency": "TZS", "per_usd": 2767.31,
        "pay_with": "Cash (TZS or US$) and cards in hotels; mobile money widely used", "language": "Swahili, English",
        "hello": "Jambo / Mambo (reply: Poa)",
        "getting_there": "Fly to Abeid Amani Karume Airport (ZNZ), or take the 2-hour fast ferry from Dar es Salaam. Beaches are 1 hour by road.",
        "entry": "Most visitors get a Tanzania eVisa before flying. East Africans need no visa. Zanzibar travel insurance is compulsory (about US$44).",
        "safety": "normal",
        "prices": [
            _food(_p("Street food at Forodhani", 5000, 15000), _p("Meal in a local restaurant", 15000, 30000),
                  _p("Seafood dinner on the beach", 50000, 120000), _p("Fresh juice", 3000, 6000), _p("Bottle of water (1.5 L)", 1000, 2000)),
            _move(_p("Dala-dala (shared minibus)", 1000, 2000), _p("Taxi Stone Town → Nungwi", 100000, 150000),
                  _p("Spice farm tour", 40000, 80000, "per person"), _p("Jozani Forest entry", 30000, 40000)),
        ],
        "emergency": _e(("Emergency (police, fire, ambulance)", "112"), ("Police", "112"), ("Ambulance", "115")),
        "photos": [("Stone Town Zanzibar", "Stone Town rooftops"), ("Nungwi beach Zanzibar", "Nungwi beach"),
                   ("Zanzibar dhow", "A dhow off the coast"), ("Zanzibar door Stone Town", "Carved Zanzibar door"),
                   ("Jozani forest red colobus", "Red colobus in Jozani Forest"), ("Paje beach Zanzibar", "Paje lagoon"),
                   ("Zanzibar beach", "Zanzibar coast")],
        "todo": [("Culture", "Stone Town walking tour", "Carved doors, the Old Fort, House of Wonders and the old slave market"),
                 ("Food", "Forodhani night market", "Zanzibar pizza, grilled seafood and sugarcane juice by the sea"),
                 ("Nature", "Jozani Chwaka Bay Forest", "Red colobus monkeys found only here, and a mangrove boardwalk"),
                 ("Adventure", "Mnemba Atoll snorkelling", "Turtles, dolphins and reef fish in clear water"),
                 ("Culture", "Spice farm tour", "Taste cloves, vanilla and cinnamon straight from the plant")],
        "shots": [("Forodhani Gardens at sunset", "Stand on the sea wall and catch the dhows passing the sun", "Sunset", -6.1617, 39.1880, "Forodhani Gardens Zanzibar"),
                  ("Nungwi beach dhows", "Low tide leaves dhows resting on the sand — shoot along the beach", "Morning", -5.7266, 39.2970, "Nungwi Zanzibar dhow"),
                  ("The Rock Restaurant, Michamvi", "From the beach at low tide the restaurant sits alone on its rock", "Afternoon", -6.2667, 39.5300, "The Rock restaurant Zanzibar")],
    },
    {
        "name": "Maasai Mara", "country": "Kenya", "region": "Narok County",
        "tagline": "Big cats, endless savannah and the Great Migration",
        "summary": (
            "The Maasai Mara is Kenya's most famous reserve and one of the best places on Earth to see wildlife. Lions, cheetahs "
            "and leopards hunt across open grassland, and from July to October more than a million wildebeest and zebra cross "
            "the Mara River from Tanzania. Game drives run at dawn and late afternoon, when animals are most active; hot-air "
            "balloon flights float over the plains at sunrise. Stay in a lodge or tented camp inside the reserve or in the "
            "private conservancies next to it, where vehicles are fewer and walking safaris and night drives are allowed. "
            "Visiting a Maasai village with a local guide shows how the Maasai live alongside the wildlife."
        ),
        "interests": ["nature", "adventure", "culture"], "good_for": ["couples", "families", "friends", "older"],
        "months": [1, 2, 7, 8, 9, 10, 12], "lat": -1.4061, "lng": 35.0110,
        "weather": "Days 25–28°, cool nights 12–15°", "plugs": "Type G, 240V", "currency": "KES", "per_usd": 130.41,
        "pay_with": "M-Pesa and cards in camps; carry some cash for tips", "language": "Swahili, English, Maa",
        "hello": "Jambo / Supa (Maa)",
        "getting_there": "45-minute flight from Nairobi Wilson to a Mara airstrip, or 5–6 hours by road from Nairobi.",
        "entry": "Most visitors apply online for a Kenya ETA before flying; many African passports don't need one. Check before you book.",
        "safety": "normal",
        "prices": [
            _food(_p("Meal in Narok town", 500, 1200), _p("Soda or bottled water", 100, 250), _p("Lodge dinner (if not included)", 3000, 6000)),
            _move(_p("Reserve fee, high season", 26000, 26000, "about US$200 per adult per day, Jul–Dec"),
                  _p("Shared game drive", 6500, 13000, "per person"), _p("Hot-air balloon flight", 58000, 65000, "per person"),
                  _p("Maasai village visit", 2600, 3900), _p("Flight Nairobi → Mara", 26000, 45000, "one way")),
        ],
        "emergency": _e(("Police and ambulance", "999"), ("Emergency", "112"), ("Kenya Wildlife Service", "0800 597 000")),
        "photos": [("Maasai Mara lions", "Lions on the plains"), ("Wildebeest crossing Mara River", "The river crossing"),
                   ("Maasai Mara balloon", "Balloon at sunrise"), ("Maasai Mara savanna acacia", "Acacia and savannah"),
                   ("Maasai Mara cheetah", "Cheetah on the lookout"), ("Maasai Mara elephants", "Elephants in the Mara"),
                   ("Masai Mara", "The Mara")],
        "todo": [("Nature", "Sunrise game drive", "Best time for lions and cheetahs on the move"),
                 ("Adventure", "Hot-air balloon safari", "An hour over the plains, then breakfast in the bush"),
                 ("Nature", "Mara River crossings", "July–October: watch the herds brave the crocodiles"),
                 ("Culture", "Maasai village visit", "Dances, homes and beadwork, with a local guide"),
                 ("Adventure", "Walking safari in a conservancy", "Tracks, birds and plants up close with a Maasai guide")],
        "shots": [("Mara River crossing point", "Arrive early and wait quietly on the bank — crossings can take hours to start", "Morning", -1.5470, 35.0300, "Mara River crossing"),
                  ("Lone acacia at sunset", "Frame a single tree against the sky as the sun drops", "Sunset", -1.4900, 35.1400, "Maasai Mara sunset acacia")],
    },
    {
        "name": "Cape Town", "country": "South Africa", "region": "Western Cape",
        "tagline": "Table Mountain, wine valleys and two oceans in one city",
        "summary": (
            "Cape Town sits between Table Mountain and the Atlantic, and few cities anywhere look this good. Ride the cable car "
            "or hike up Platteklip Gorge for the view, walk the colourful streets of Bo-Kaap, and take the ferry to Robben Island, "
            "where Nelson Mandela was held. Drive the Cape Peninsula past Chapman's Peak to Cape Point and the penguins at "
            "Boulders Beach. Stellenbosch and Franschhoek, an hour away, have some of the world's best-value wine estates. The "
            "food scene is excellent — try the V&A Waterfront, the Old Biscuit Mill market on Saturdays and Cape Malay cooking."
        ),
        "interests": ["nature", "adventure", "culture", "beach"], "good_for": ["couples", "friends", "families", "older"],
        "months": [1, 2, 3, 4, 10, 11, 12], "lat": -33.9249, "lng": 18.4241,
        "weather": "Summer 20–28°, windy; winter 8–18°, rainy", "plugs": "Type M and N (also C), 230V", "currency": "ZAR", "per_usd": 17.67,
        "pay_with": "Cards almost everywhere, tap to pay common", "language": "English, Afrikaans, isiXhosa",
        "hello": "Hello / Molo (isiXhosa) / Hallo (Afrikaans)",
        "getting_there": "Fly into Cape Town International (CPT), 20 minutes from the city. Use Uber or Bolt to get around.",
        "entry": "Many passports, including EU, UK and US, get 90 days visa-free. Others apply ahead; South Africa has an eVisa for some countries.",
        "safety": "care",
        "prices": [
            _food(_p("Coffee", 30, 45), _p("Meal in a mid-range restaurant", 200, 400), _p("Glass of local wine", 50, 90),
                  _p("Gatsby sandwich to share", 80, 150)),
            _move(_p("Table Mountain cable car (return)", 420, 470), _p("Robben Island tour", 600, 650),
                  _p("Uber across the city", 80, 180), _p("Cape Point entry", 450, 450, "foreign adult"),
                  _p("Boulders Beach penguins", 230, 230, "foreign adult")),
        ],
        "emergency": _e(("Police", "10111"), ("Ambulance", "10177"), ("From a mobile", "112"), ("Mountain rescue", "021 937 0300")),
        "photos": [("Table Mountain Cape Town", "Table Mountain over the city"), ("Bo-Kaap Cape Town", "Bo-Kaap houses"),
                   ("Boulders Beach penguins", "Penguins at Boulders Beach"), ("Chapman's Peak Drive", "Chapman's Peak Drive"),
                   ("Camps Bay Cape Town", "Camps Bay"), ("Cape Point lighthouse", "Cape Point"), ("Cape Town waterfront", "V&A Waterfront")],
        "todo": [("Nature", "Table Mountain", "Cable car or a 2–3 hour hike for the city's best view"),
                 ("Culture", "Robben Island", "Tours led by former political prisoners"),
                 ("Adventure", "Cape Peninsula drive", "Chapman's Peak, Cape Point and Boulders Beach penguins in a day"),
                 ("Food", "Stellenbosch wine estates", "Tastings with mountain views, an hour from the city"),
                 ("Culture", "Bo-Kaap and Cape Malay food", "Bright houses, a museum and a cooking class")],
        "shots": [("Signal Hill at sunset", "Look across to Table Mountain and the city lights coming on", "Sunset", -33.9136, 18.4030, "Signal Hill Cape Town view"),
                  ("Bo-Kaap, Wale Street", "The brightest walls are on Wale and Chiappini Streets", "Morning", -33.9206, 18.4150, "Bo-Kaap colourful houses"),
                  ("Bloubergstrand view", "The classic postcard: Table Mountain across the bay", "Afternoon", -33.8070, 18.4630, "Table Mountain from Bloubergstrand")],
    },
    {
        "name": "Marrakech", "country": "Morocco", "region": "Marrakech-Safi",
        "tagline": "Souks, riads and the Atlas Mountains on the horizon",
        "summary": (
            "Marrakech is pure energy: snake charmers and food stalls in Jemaa el-Fnaa, a medina of souks selling lamps, rugs "
            "and spices, and quiet riads with courtyard pools behind plain walls. See the Koutoubia Mosque, the Bahia Palace, "
            "the Saadian Tombs and the cobalt-blue Jardin Majorelle. Stay in a riad inside the medina for the full experience. "
            "Day trips reach the Atlas Mountains and Berber villages of the Ourika Valley, the Agafay stone desert for camel "
            "rides at sunset, or the coast at Essaouira. Bargaining is expected in the souks — smile and take your time."
        ),
        "interests": ["culture", "adventure", "spa", "night"], "good_for": ["couples", "friends", "solo_women", "older"],
        "months": [3, 4, 5, 9, 10, 11], "lat": 31.6295, "lng": -7.9811,
        "weather": "Spring/autumn 20–30°; summer can pass 40°", "plugs": "Type C and E, 220V", "currency": "MAD", "per_usd": 10.31,
        "pay_with": "Cash in the souks; cards in riads and restaurants", "language": "Arabic (Darija), Berber, French",
        "hello": "Salam alaikum / Labas?",
        "getting_there": "Fly to Marrakech Menara (RAK), 15 minutes from the medina. Trains run from Casablanca and Rabat.",
        "entry": "Many passports, including EU, UK, US and many African countries, enter visa-free for 90 days. Others can apply for an e-visa.",
        "safety": "normal",
        "prices": [
            _food(_p("Mint tea", 10, 20), _p("Tagine in a local café", 50, 90), _p("Dinner in a riad restaurant", 200, 450),
                  _p("Fresh orange juice in Jemaa el-Fnaa", 5, 15)),
            _move(_p("Petit taxi in town", 20, 50), _p("Jardin Majorelle entry", 170, 170), _p("Bahia Palace entry", 100, 100),
                  _p("Hammam with scrub", 150, 600), _p("Day trip to Atlas Mountains", 300, 700, "per person")),
        ],
        "emergency": _e(("Police (in cities)", "19"), ("Ambulance and fire", "15"), ("Gendarmerie (outside cities)", "177")),
        "photos": [("Jemaa el-Fnaa", "Jemaa el-Fnaa square"), ("Jardin Majorelle", "Jardin Majorelle"),
                   ("Koutoubia Mosque", "Koutoubia Mosque"), ("Bahia Palace Marrakech", "Bahia Palace"),
                   ("Marrakech souk", "The souks"), ("Ourika valley Atlas", "Atlas Mountains"), ("Marrakech medina", "The medina")],
        "todo": [("Culture", "Jemaa el-Fnaa at night", "The square turns into a huge open-air restaurant after dark"),
                 ("Culture", "Bahia Palace and Saadian Tombs", "Carved cedar, tiles and gardens from the 1500s–1800s"),
                 ("Nature", "Jardin Majorelle", "Cactus garden and the famous blue villa — book a time slot"),
                 ("Adventure", "Agafay Desert sunset", "Camel or quad ride and dinner under the stars, 45 min away"),
                 ("Food", "Hammam and spa", "A traditional steam and black-soap scrub")],
        "shots": [("Café terrace over Jemaa el-Fnaa", "Order a tea on a rooftop and shoot the smoke and lights below", "Sunset", 31.6258, -7.9891, "Jemaa el-Fnaa night"),
                  ("Jardin Majorelle blue villa", "Come at opening time to frame the villa without crowds", "Morning", 31.6417, -8.0033, "Jardin Majorelle villa blue")],
    },
    {
        "name": "Cairo and Giza", "country": "Egypt", "region": "Greater Cairo",
        "tagline": "The Pyramids, the Grand Egyptian Museum and the Nile",
        "summary": (
            "Cairo is where ancient Egypt meets a city of 22 million. The Pyramids of Giza and the Sphinx stand at the edge of "
            "the desert, and next to them the Grand Egyptian Museum — the world's largest museum of one civilisation — shows "
            "the full treasure of Tutankhamun. In the city, wander Islamic Cairo's mosques and the Khan el-Khalili bazaar, see "
            "Coptic Cairo's old churches, and sail a felucca on the Nile at sunset. Saqqara and the Step Pyramid make an easy "
            "half-day trip. Cairo is also the start for trips to Luxor, Aswan and the Red Sea."
        ),
        "interests": ["culture", "adventure", "night"], "good_for": ["couples", "friends", "families", "older"],
        "months": [1, 2, 3, 4, 10, 11, 12], "lat": 29.9773, "lng": 31.1325,
        "weather": "Winter 15–24°; summer 35° and up", "plugs": "Type C and F, 220V", "currency": "EGP", "per_usd": 54.15,
        "pay_with": "Cards in hotels and big shops; cash for taxis, tips and markets", "language": "Arabic; English in tourist areas",
        "hello": "Salam alaikum / Ahlan",
        "getting_there": "Fly to Cairo International (CAI) or Sphinx International (SPX), which is close to Giza. Use Uber or Careem in the city.",
        "entry": "Many passports get an e-visa online or a visa on arrival (about US$25). Some African passports need a visa before travel.",
        "safety": "normal",
        "prices": [
            _food(_p("Koshari", 40, 90), _p("Meal in a local restaurant", 150, 350), _p("Fresh juice", 30, 60), _p("Bottle of water", 10, 20)),
            _move(_p("Giza Pyramids plateau entry", 700, 700, "foreign adult"), _p("Grand Egyptian Museum", 1200, 1700, "foreign adult"),
                  _p("Uber across the city", 100, 300), _p("Felucca hour on the Nile", 300, 600, "per boat"), _p("Metro ride", 8, 20)),
        ],
        "emergency": _e(("Police", "122"), ("Ambulance", "123"), ("Tourist police", "126"), ("Fire", "180")),
        "photos": [("Pyramids of Giza", "The Pyramids of Giza"), ("Great Sphinx of Giza", "The Sphinx"),
                   ("Grand Egyptian Museum", "Grand Egyptian Museum"), ("Khan el-Khalili", "Khan el-Khalili bazaar"),
                   ("Felucca Nile Cairo", "Felucca on the Nile"), ("Step pyramid of Djoser", "Step Pyramid at Saqqara"),
                   ("Muhammad Ali Mosque Cairo", "Citadel mosque")],
        "todo": [("Culture", "Pyramids and Sphinx", "Go at opening time; ride a camel or walk the plateau"),
                 ("Culture", "Grand Egyptian Museum", "Tutankhamun's full collection — allow half a day"),
                 ("Culture", "Islamic Cairo and Khan el-Khalili", "Old mosques, the Citadel and the bazaar's tea houses"),
                 ("Adventure", "Saqqara and Dahshur", "The Step Pyramid and the Bent Pyramid with few crowds"),
                 ("Nature", "Felucca on the Nile", "An hour's sail at sunset")],
        "shots": [("Panorama point, Giza", "All nine pyramids in one frame from the desert viewpoint", "Morning", 29.9720, 31.1270, "Giza pyramids panorama"),
                  ("Al-Azhar Park view", "The old city's domes and minarets at golden hour", "Sunset", 30.0410, 31.2650, "Al-Azhar Park Cairo")],
    },
    {
        "name": "Kigali and Volcanoes", "country": "Rwanda", "region": "Kigali and Musanze",
        "tagline": "A clean, green capital and mountain gorillas in the mist",
        "summary": (
            "Rwanda is small, safe and beautifully green. Kigali is one of Africa's cleanest and calmest capitals, with "
            "excellent cafés, art galleries, the moving Kigali Genocide Memorial and the lively Kimironko market. Two to three "
            "hours north, Volcanoes National Park is home to mountain gorillas — an hour with a gorilla family is one of the "
            "great wildlife experiences anywhere. Golden monkey treks, the hike to Dian Fossey's grave and the twin lakes "
            "Burera and Ruhondo fill more days. Add Lake Kivu's beaches or Akagera's Big Five for a full trip."
        ),
        "interests": ["nature", "adventure", "culture"], "good_for": ["couples", "solo_women", "friends", "older"],
        "months": [1, 2, 6, 7, 8, 9, 12], "lat": -1.9441, "lng": 30.0619,
        "weather": "Mild 17–27° all year; rains Mar–May, Oct–Nov", "plugs": "Type C and J, 230V", "currency": "RWF", "per_usd": 1478.79,
        "pay_with": "Cards and MoMo mobile money; cash in markets", "language": "Kinyarwanda, English, French, Swahili",
        "hello": "Muraho / Amakuru?",
        "getting_there": "Fly to Kigali International (KGL). Volcanoes NP is 2–2.5 hours by road to Musanze.",
        "entry": "Visa on arrival for all nationalities; free for African Union, Commonwealth and Francophonie citizens.",
        "safety": "normal",
        "prices": [
            _food(_p("Coffee in Kigali", 1500, 3500), _p("Buffet lunch", 3000, 6000), _p("Dinner in a good restaurant", 12000, 30000),
                  _p("Brochettes and a drink", 4000, 8000)),
            _move(_p("Gorilla trekking permit", 2218000, 2218000, "US$1,500 per person"), _p("Golden monkey trek", 148000, 148000, "US$100"),
                  _p("Moto taxi in Kigali", 500, 1500), _p("Bus Kigali → Musanze", 2500, 3500), _p("Genocide Memorial", 0, 0, "free; donations welcome")),
        ],
        "emergency": _e(("Emergency", "112"), ("Ambulance (SAMU)", "912"), ("Traffic police", "113")),
        "photos": [("Mountain gorilla Volcanoes National Park", "Mountain gorilla"), ("Kigali skyline", "Kigali"),
                   ("Volcanoes National Park Rwanda", "Virunga volcanoes"), ("Golden monkey Rwanda", "Golden monkey"),
                   ("Lake Kivu Rwanda", "Lake Kivu"), ("Kigali Convention Centre", "Kigali Convention Centre")],
        "todo": [("Nature", "Gorilla trekking", "One hour with a habituated gorilla family — book months ahead"),
                 ("Culture", "Kigali Genocide Memorial", "A powerful, essential visit to understand Rwanda today"),
                 ("Nature", "Golden monkey trek", "Playful monkeys in the bamboo forest"),
                 ("Adventure", "Dian Fossey's grave hike", "Steep forest hike to the research site"),
                 ("Food", "Kimironko market", "Fabrics, fruit and tailors who make clothes in a day")],
        "shots": [("Twin Lakes viewpoint", "Lakes Burera and Ruhondo with the volcanoes behind", "Morning", -1.4800, 29.7500, "Lake Ruhondo"),
                  ("Kigali hills at dusk", "City lights spread over the hills from Kigali Heights", "Sunset", -1.9536, 30.0928, "Kigali night")],
    },
    # ---------------- Europe ----------------
    {
        "name": "Madeira", "country": "Portugal", "region": "Atlantic Ocean",
        "tagline": "Cliff-top levada walks and spring all year in the Atlantic",
        "summary": (
            "Madeira, Tripadvisor's top trending destination for 2026, is a green volcanic island where it feels like spring "
            "all year. Walk the levadas — old water channels that run along cliffs and through laurel forest, a UNESCO site — "
            "or hike between the peaks of Pico do Arieiro and Pico Ruivo above the clouds. Funchal, the capital, has a lively "
            "old town, the Mercado dos Lavradores, botanical gardens and the famous toboggan ride down from Monte. Swim in the "
            "natural lava pools of Porto Moniz, watch whales and dolphins offshore, and taste Madeira wine and poncha."
        ),
        "interests": ["nature", "adventure", "beach"], "good_for": ["couples", "older", "friends", "families"],
        "months": [4, 5, 6, 7, 8, 9, 10], "lat": 32.6669, "lng": -16.9241,
        "weather": "19–26° most of the year", "plugs": "Type F (and C), 230V", "currency": "EUR", "per_usd": 0.93,
        "pay_with": "Cards everywhere, tap to pay", "language": "Portuguese; English widely spoken",
        "hello": "Olá / Bom dia",
        "getting_there": "Fly to Madeira Airport (FNC), 25 minutes from Funchal. Rent a car to explore — roads are steep.",
        "entry": "Schengen area rules. EU citizens need only an ID card; many passports get 90 days visa-free; others need a Schengen visa.",
        "safety": "normal",
        "prices": [
            _food(_p("Espresso (bica)", 1, 1.5), _p("Lunch prato do dia", 10, 15), _p("Espetada dinner", 18, 30),
                  _p("Poncha", 3, 5), _p("Bolo do caco sandwich", 4, 7)),
            _move(_p("Car hire per day", 30, 60), _p("Monte cable car (one way)", 18, 20), _p("Toboggan ride", 30, 50, "for two"),
                  _p("Levada walk fee (some trails)", 3, 3), _p("Whale-watching trip", 50, 70)),
        ],
        "emergency": _e(("Emergency", "112"), ("Tourist help line", "+351 291 211 900")),
        "photos": [("Pico do Arieiro", "Pico do Arieiro above the clouds"), ("Funchal Madeira", "Funchal"),
                   ("Levada Madeira", "A levada walk"), ("Porto Moniz natural pools", "Porto Moniz lava pools"),
                   ("Ponta de São Lourenço", "Ponta de São Lourenço"), ("Seixal Madeira", "Seixal coast"), ("Madeira", "Madeira")],
        "todo": [("Adventure", "Pico do Arieiro to Pico Ruivo", "The island's classic high-mountain hike, about 3 hours one way"),
                 ("Nature", "Levada do Caldeirão Verde", "Walk a water channel through laurel forest to a waterfall"),
                 ("Beaches", "Porto Moniz lava pools", "Swim in natural pools carved by the sea"),
                 ("Culture", "Funchal old town", "Painted doors on Rua de Santa Maria and the farmers' market"),
                 ("Adventure", "Monte toboggan", "Slide down the hill in a wicker sledge steered by two runners")],
        "shots": [("Pico do Arieiro sunrise", "Get there before dawn and shoot the sun rising over a sea of clouds", "Sunrise", 32.7356, -16.9286, "Pico do Arieiro sunrise"),
                  ("Ponta de São Lourenço", "The jagged red-and-green ridge at the island's eastern tip", "Afternoon", 32.7440, -16.7000, "Ponta de Sao Lourenco"),
                  ("Fanal forest", "Twisted old laurel trees in the fog — magic on misty days", "Morning", 32.8100, -17.1450, "Fanal Madeira")],
    },
    {
        "name": "Tbilisi", "country": "Georgia", "region": "Caucasus",
        "tagline": "Sulphur baths, wine bars and an old town of wooden balconies",
        "summary": (
            "Tbilisi, ranked second on Tripadvisor's trending list for 2026, is one of the most exciting cities between Europe "
            "and Asia. The old town tumbles down to the Mtkvari River with carved wooden balconies, sulphur bathhouses under "
            "brick domes, and the Narikala Fortress above. Georgia invented wine 8,000 years ago — try amber qvevri wines in "
            "small bars, with khachapuri and khinkali. The city's food, art and nightlife scene is young and cheap. Day trips "
            "reach the cave city of Uplistsikhe, the old capital Mtskheta and the wine villages of Kakheti; Kazbegi's mountain "
            "church is a long day or a night away."
        ),
        "interests": ["culture", "night", "spa", "adventure"], "good_for": ["friends", "couples", "solo_women"],
        "months": [4, 5, 6, 9, 10], "lat": 41.7151, "lng": 44.8271,
        "weather": "Spring/autumn 15–25°; summer hot, 30°+", "plugs": "Type C and F, 220V", "currency": "GEL", "per_usd": 2.59,
        "pay_with": "Cards widely accepted; cash in small shops", "language": "Georgian; Russian and English common",
        "hello": "Gamarjoba",
        "getting_there": "Fly to Tbilisi International (TBS), 25 minutes from the centre. Bolt and Yandex taxis are cheap.",
        "entry": "Citizens of about 95 countries, including the EU, UK and US, can stay visa-free for up to a year. Others apply for an e-visa.",
        "safety": "normal",
        "prices": [
            _food(_p("Khachapuri", 8, 18), _p("Khinkali (per piece)", 1, 2), _p("Dinner with wine", 35, 70), _p("Glass of qvevri wine", 8, 15)),
            _move(_p("Metro ride", 1, 1), _p("Bolt across the city", 5, 15), _p("Sulphur bath private room (1 hour)", 60, 150),
                  _p("Narikala cable car", 3, 3), _p("Day tour to Kazbegi", 60, 120, "per person")),
        ],
        "emergency": _e(("Emergency", "112")),
        "photos": [("Tbilisi Old Town", "Old Tbilisi"), ("Narikala Fortress", "Narikala Fortress"), ("Abanotubani Tbilisi", "Sulphur baths"),
                   ("Bridge of Peace Tbilisi", "Bridge of Peace"), ("Gergeti Trinity Church", "Gergeti Trinity Church, Kazbegi"),
                   ("Tbilisi balconies", "Wooden balconies"), ("Tbilisi", "Tbilisi")],
        "todo": [("Culture", "Old town and Narikala", "Cable car up, walk down through the lanes"),
                 ("Spa", "Sulphur baths", "Book a private room in Abanotubani's domed bathhouses"),
                 ("Food", "Georgian wine tasting", "Amber qvevri wines in a small natural-wine bar"),
                 ("Culture", "Mtskheta day trip", "Georgia's old capital and Jvari Monastery, 30 minutes away"),
                 ("Adventure", "Kazbegi and Gergeti Trinity", "The mountain church under Mount Kazbek")],
        "shots": [("Narikala Fortress walls", "The whole city and river from the fortress at golden hour", "Sunset", 41.6880, 44.8085, "Narikala view Tbilisi"),
                  ("Gergeti Trinity Church", "The church on its hill with Mount Kazbek behind", "Morning", 42.6624, 44.6200, "Gergeti Trinity Church Kazbek")],
    },
    {
        "name": "Albanian Riviera", "country": "Albania", "region": "Vlorë County",
        "tagline": "Turquoise coves and mountain villages at half the Med's prices",
        "summary": (
            "Albania is Europe's breakout destination for 2027, and its south coast shows why. The Riviera runs from the Llogara "
            "Pass down past Dhërmi, Himarë and Sarandë to Ksamil, with Caribbean-blue water, small islands you can swim to, and "
            "prices far below Greece or Italy. Visit the ancient city of Butrint, a UNESCO site in a lagoon forest; the Blue Eye "
            "spring; and the Ottoman stone town of Gjirokastër. Fresh seafood, olive groves and very warm hospitality make it "
            "easy to stay longer. Go in June or September to avoid the August crowds."
        ),
        "interests": ["beach", "culture", "nature", "adventure"], "good_for": ["friends", "couples", "families"],
        "months": [5, 6, 7, 8, 9, 10], "lat": 39.8750, "lng": 20.0050,
        "weather": "Summer 28–33°, sea 24–26°", "plugs": "Type C and F, 230V", "currency": "ALL", "per_usd": 83.66,
        "pay_with": "Cash is king (lek); euros often accepted; cards in hotels", "language": "Albanian; Italian and English spoken",
        "hello": "Përshëndetje / Tungjatjeta",
        "getting_there": "Fly to Tirana (TIA) and drive 4–5 hours south, or fly to Corfu and take the 30-minute ferry to Sarandë.",
        "entry": "EU, UK and many others visit visa-free for 90 days (US citizens up to a year). Check rules for your passport.",
        "safety": "normal",
        "prices": [
            _food(_p("Espresso", 80, 150), _p("Byrek", 100, 200), _p("Seafood dinner", 1500, 3000), _p("Local beer", 200, 350)),
            _move(_p("Two sunbeds and umbrella", 1000, 2500, "per day in Ksamil"), _p("Butrint entry", 1000, 1000),
                  _p("Bus Sarandë → Ksamil", 100, 150), _p("Boat to Ksamil islands", 500, 1000), _p("Car hire per day", 2500, 5000)),
        ],
        "emergency": _e(("Emergency", "112"), ("Police", "129"), ("Ambulance", "127"), ("Fire", "128")),
        "photos": [("Ksamil islands", "Ksamil islands"), ("Butrint", "Butrint ancient city"), ("Dhërmi beach", "Dhërmi"),
                   ("Blue Eye spring Albania", "The Blue Eye"), ("Gjirokastër", "Gjirokastër old town"), ("Sarandë", "Sarandë"),
                   ("Albanian Riviera", "The Riviera coast")],
        "todo": [("Beaches", "Ksamil and its islands", "Swim or paddle to the little islands in clear water"),
                 ("Culture", "Butrint National Park", "Greek, Roman and Venetian ruins in a lagoon forest"),
                 ("Nature", "The Blue Eye", "A spring so blue it looks unreal, 30 minutes inland"),
                 ("Culture", "Gjirokastër", "The 'City of Stone' with an Ottoman castle"),
                 ("Adventure", "Llogara Pass", "Mountain road with paragliding over the coast")],
        "shots": [("Ksamil islands from the shore", "Shoot from the hill above the bay to get all four islands", "Morning", 39.7690, 19.9990, "Ksamil beach"),
                  ("Llogara Pass viewpoint", "The whole Riviera coast from 1,000 m up", "Sunset", 40.2060, 19.5850, "Llogara pass")],
    },
    {
        "name": "Sardinia", "country": "Italy", "region": "Mediterranean",
        "tagline": "Caribbean-clear sea, ancient nuraghi and slow island food",
        "summary": (
            "Sardinia, one of Expedia's top trending places for 2026, has some of the clearest water in the Mediterranean. "
            "The Costa Smeralda and La Maddalena islands in the north are famous for turquoise coves; the Gulf of Orosei on "
            "the east coast has cliffs and beaches you reach by boat or on foot, like Cala Goloritzé. Inland you'll find "
            "3,500-year-old stone towers called nuraghi, mountain villages and some of the world's longest-lived people. "
            "Cagliari and Alghero are relaxed, walkable towns with good food — try fregola, culurgiones and pecorino."
        ),
        "interests": ["beach", "nature", "culture", "adventure"], "good_for": ["couples", "families", "friends", "older"],
        "months": [5, 6, 7, 8, 9, 10], "lat": 40.1209, "lng": 9.0129,
        "weather": "Summer 27–32°, sea 23–26°", "plugs": "Type F and L (also C), 230V", "currency": "EUR", "per_usd": 0.93,
        "pay_with": "Cards widely accepted; some cash for small bars", "language": "Italian, Sardinian",
        "hello": "Ciao / Buongiorno",
        "getting_there": "Fly to Cagliari (CAG), Olbia (OLB) or Alghero (AHO). Ferries from mainland Italy and France. Rent a car.",
        "entry": "Schengen area rules. EU citizens need only an ID card; many passports get 90 days visa-free; others need a Schengen visa.",
        "safety": "normal",
        "prices": [
            _food(_p("Espresso at the bar", 1.2, 1.5), _p("Pizza", 8, 14), _p("Seafood pasta", 15, 25), _p("Gelato", 3, 4)),
            _move(_p("Car hire per day", 40, 90), _p("Boat trip Gulf of Orosei", 40, 70), _p("Su Nuraxi di Barumini", 15, 15),
                  _p("Cala Goloritzé trail fee", 6, 6), _p("Beach sunbed and umbrella", 20, 40)),
        ],
        "emergency": _e(("Emergency", "112"), ("Ambulance", "118")),
        "photos": [("Cala Goloritzé", "Cala Goloritzé"), ("La Maddalena archipelago", "La Maddalena"), ("Su Nuraxi di Barumini", "Su Nuraxi nuraghe"),
                   ("Alghero", "Alghero"), ("Cagliari", "Cagliari"), ("Costa Smeralda", "Costa Smeralda"), ("Sardinia beach", "Sardinian coast")],
        "todo": [("Beaches", "Gulf of Orosei by boat", "Coves like Cala Mariolu and Cala Luna, only reachable by sea"),
                 ("Adventure", "Hike to Cala Goloritzé", "About an hour down to a famous arch and white pebbles"),
                 ("Culture", "Su Nuraxi di Barumini", "A UNESCO Bronze Age stone fortress"),
                 ("Beaches", "La Maddalena islands", "Boat day through the national park"),
                 ("Food", "Agriturismo dinner", "Farm feast of roast suckling pig, cheese and Cannonau wine")],
        "shots": [("Cala Goloritzé", "The rock spire and arch from the end of the trail", "Morning", 40.1090, 9.6890, "Cala Goloritze"),
                  ("Alghero sea walls", "The old town ramparts glowing as the sun sets over the sea", "Sunset", 40.5590, 8.3130, "Alghero bastions sunset")],
    },
    {
        "name": "Santorini", "country": "Greece", "region": "Cyclades",
        "tagline": "Whitewashed villages on a volcano's edge and world-famous sunsets",
        "summary": (
            "Santorini is the crescent-shaped rim of a flooded volcano, with white villages clinging to cliffs 300 metres above "
            "a blue caldera. Oia is famous for its sunsets and blue domes; Fira and Imerovigli have the best caldera walks. "
            "Hike the 10 km cliff path from Fira to Oia, sail to the volcano and hot springs, swim at Red Beach or the black-sand "
            "beaches of Perissa and Kamari, and visit Akrotiri, a Bronze Age town buried by an eruption. Try the island's "
            "Assyrtiko wines. Visit in May–June or September–October to avoid the peak crowds."
        ),
        "interests": ["beach", "culture", "spa", "night"], "good_for": ["couples", "friends", "older"],
        "months": [4, 5, 6, 9, 10], "lat": 36.3932, "lng": 25.4615,
        "weather": "Summer 26–30°, windy; spring/autumn 20–25°", "plugs": "Type C and F, 230V", "currency": "EUR", "per_usd": 0.93,
        "pay_with": "Cards everywhere", "language": "Greek; English widely spoken",
        "hello": "Yia sas / Kaliméra",
        "getting_there": "Fly to Santorini (JTR) or take a ferry from Athens' Piraeus (5–8 h) or a fast boat. Buses link the villages.",
        "entry": "Schengen area rules. Cruise visitors pay a €20 fee in summer. Many passports get 90 days visa-free.",
        "safety": "normal",
        "prices": [
            _food(_p("Freddo espresso", 3, 5), _p("Gyros pita", 4, 6), _p("Dinner with caldera view", 40, 90), _p("Wine tasting", 20, 45)),
            _move(_p("Local bus", 2, 3), _p("ATV hire per day", 30, 50), _p("Caldera boat trip", 30, 120),
                  _p("Akrotiri entry", 20, 20), _p("Ferry Athens → Santorini", 45, 110)),
        ],
        "emergency": _e(("Emergency", "112"), ("Tourist police", "1571")),
        "photos": [("Oia Santorini", "Oia"), ("Santorini caldera", "The caldera"), ("Fira Santorini", "Fira"),
                   ("Red Beach Santorini", "Red Beach"), ("Akrotiri Santorini", "Akrotiri"), ("Santorini blue dome", "Blue domes"), ("Santorini", "Santorini")],
        "todo": [("Adventure", "Fira to Oia cliff walk", "10 km on the caldera rim — start early"),
                 ("Beaches", "Volcano and hot springs cruise", "Climb the crater and swim in warm water"),
                 ("Culture", "Akrotiri", "The 'Pompeii of the Aegean' under a huge roof"),
                 ("Food", "Assyrtiko wine tasting", "Volcanic wines at an estate above the sea"),
                 ("Beaches", "Perissa black sand beach", "Long dark beach with calm water")],
        "shots": [("Oia castle at sunset", "The classic windmill-and-houses sunset — arrive an hour early", "Sunset", 36.4613, 25.3753, "Oia sunset"),
                  ("Imerovigli Skaros Rock", "Skaros Rock across the caldera from the cliff path", "Morning", 36.4300, 25.4230, "Skaros rock Imerovigli")],
    },
    {
        "name": "Istanbul", "country": "Türkiye", "region": "Marmara",
        "tagline": "Two continents, Byzantine domes and the Bosphorus at sunset",
        "summary": (
            "Istanbul spans Europe and Asia across the Bosphorus. In Sultanahmet you can walk from Hagia Sophia to the Blue "
            "Mosque, the underground Basilica Cistern and Topkapı Palace in one morning. Get lost in the Grand Bazaar and the "
            "Spice Bazaar, ride a ferry between continents for the price of a bus ticket, and climb the Galata Tower. Over in "
            "Karaköy, Cihangir and Kadıköy you'll find the best cafés, meyhanes and nightlife. Eat simit, balık ekmek by the "
            "water, lahmacun and baklava. A day trip by ferry reaches the car-free Princes' Islands."
        ),
        "interests": ["culture", "night", "spa"], "good_for": ["couples", "friends", "solo_women", "older", "families"],
        "months": [4, 5, 6, 9, 10, 11], "lat": 41.0082, "lng": 28.9784,
        "weather": "Spring/autumn 15–24°; summer 28°; cold, wet winters", "plugs": "Type C and F, 230V", "currency": "TRY", "per_usd": 51.41,
        "pay_with": "Cards everywhere; Istanbulkart for transport", "language": "Turkish",
        "hello": "Merhaba",
        "getting_there": "Fly to Istanbul Airport (IST) or Sabiha Gökçen (SAW). Metro and Havaist buses reach the centre.",
        "entry": "Many passports enter visa-free for 90 days; some need an e-visa from the official site. Check yours before booking.",
        "safety": "normal",
        "prices": [
            _food(_p("Simit", 15, 25), _p("Turkish tea", 15, 40), _p("Kebab meal", 350, 700), _p("Balık ekmek", 200, 350), _p("Baklava portion", 200, 400)),
            _move(_p("Tram, metro or ferry (Istanbulkart)", 30, 45), _p("Hagia Sophia (upper gallery)", 1300, 1400, "about €25"),
                  _p("Topkapı Palace", 2400, 2600), _p("Bosphorus public ferry tour", 200, 400), _p("Turkish bath (hamam)", 1500, 5000)),
        ],
        "emergency": _e(("Emergency", "112"), ("Tourist police (Sultanahmet)", "+90 212 527 4503")),
        "photos": [("Hagia Sophia", "Hagia Sophia"), ("Blue Mosque Istanbul", "Blue Mosque"), ("Galata Tower", "Galata Tower"),
                   ("Grand Bazaar Istanbul", "Grand Bazaar"), ("Bosphorus Istanbul", "The Bosphorus"), ("Basilica Cistern", "Basilica Cistern"),
                   ("Istanbul skyline", "Istanbul skyline")],
        "todo": [("Culture", "Sultanahmet in a day", "Hagia Sophia, Blue Mosque, Basilica Cistern and Topkapı"),
                 ("Culture", "Grand Bazaar and Spice Bazaar", "4,000 shops — tea and bargaining included"),
                 ("Nature", "Bosphorus ferry", "Cross to Asia, or take the long public cruise to the Black Sea"),
                 ("Food", "Kadıköy food walk", "Market lanes, meze and the city's best street food"),
                 ("Spa", "Historic hamam", "A steam, scrub and foam wash in a 500-year-old bath")],
        "shots": [("Galata Bridge at dusk", "Mosques on the skyline and fishermen's lines in the foreground", "Sunset", 41.0200, 28.9730, "Galata Bridge sunset"),
                  ("Süleymaniye Mosque terrace", "Look over the Golden Horn and the city's rooftops", "Afternoon", 41.0162, 28.9637, "Suleymaniye Mosque view")],
    },
    {
        "name": "Reykjavík and the South Coast", "country": "Iceland", "region": "South Iceland",
        "tagline": "Waterfalls, glaciers, black beaches and the northern lights",
        "summary": (
            "Iceland is raw nature on a grand scale, and the south coast puts the best of it within a day's drive of "
            "Reykjavík. Follow the Golden Circle to Þingvellir, the Geysir field and Gullfoss, then head east past the "
            "waterfalls Seljalandsfoss and Skógafoss to the black-sand beach at Reynisfjara and the iceberg lagoon at "
            "Jökulsárlón. Walk on a glacier with a guide, snorkel between two continental plates at Silfra, and soak in geothermal "
            "pools. From September to April, dark clear nights can bring the northern lights; in summer, it never gets dark."
        ),
        "interests": ["nature", "adventure", "spa"], "good_for": ["couples", "friends", "older", "families"],
        "months": [2, 3, 6, 7, 8, 9, 10], "lat": 64.1466, "lng": -21.9426,
        "weather": "Summer 10–15°; winter around 0°, windy", "plugs": "Type C and F, 230V", "currency": "ISK", "per_usd": 127.13,
        "pay_with": "Cards everywhere — you rarely need cash", "language": "Icelandic; everyone speaks English",
        "hello": "Halló / Góðan daginn",
        "getting_there": "Fly to Keflavík (KEF), 45 minutes from Reykjavík by Flybus. Rent a car (4x4 in winter) or join tours.",
        "entry": "Schengen area rules. Many passports get 90 days visa-free; others need a Schengen visa.",
        "safety": "normal",
        "prices": [
            _food(_p("Coffee", 650, 900), _p("Hot dog (pylsa)", 700, 900), _p("Soup in a bread bowl", 2500, 3500), _p("Dinner main", 4500, 8000), _p("Beer", 1500, 2000)),
            _move(_p("Flybus airport → city", 4000, 4500), _p("Car hire per day", 9000, 25000), _p("Sky Lagoon or Blue Lagoon", 10000, 20000),
                  _p("Glacier walk", 15000, 22000), _p("Northern lights tour", 10000, 15000)),
        ],
        "emergency": _e(("Emergency", "112"), ("Road and weather info", "1777"), ("Safetravel (register trips)", "safetravel.is")),
        "photos": [("Skógafoss", "Skógafoss"), ("Seljalandsfoss", "Seljalandsfoss"), ("Jökulsárlón", "Jökulsárlón iceberg lagoon"),
                   ("Reynisfjara", "Reynisfjara black beach"), ("Gullfoss", "Gullfoss"), ("Hallgrímskirkja", "Hallgrímskirkja, Reykjavík"),
                   ("Aurora borealis Iceland", "Northern lights")],
        "todo": [("Nature", "Golden Circle", "Þingvellir, Geysir and Gullfoss in one day"),
                 ("Nature", "South Coast waterfalls", "Walk behind Seljalandsfoss, climb beside Skógafoss"),
                 ("Adventure", "Glacier hike", "Crampons on Sólheimajökull with a certified guide"),
                 ("Nature", "Jökulsárlón and Diamond Beach", "Icebergs drifting out to sea"),
                 ("Spa", "Geothermal lagoon", "Sky Lagoon near the city or the Blue Lagoon by the airport")],
        "shots": [("Seljalandsfoss from behind", "Take the path behind the falls with the low sun shining through", "Sunset", 63.6156, -19.9886, "Seljalandsfoss sunset"),
                  ("Diamond Beach", "Ice chunks on black sand — get low and use the surf", "Sunrise", 64.0440, -16.1770, "Diamond Beach Iceland ice"),
                  ("Kirkjufell", "The 'arrowhead' mountain with its waterfall — 2.5 h north of the city", "Night", 64.9420, -23.3070, "Kirkjufell")],
    },
    # ---------------- Asia ----------------
    {
        "name": "Okinawa", "country": "Japan", "region": "Ryukyu Islands",
        "tagline": "Subtropical Japan: coral seas, Ryukyu castles and long lives",
        "summary": (
            "Okinawa, Expedia's number two trending destination for 2026, is Japan's tropical south — a chain of islands with "
            "coral reefs, white beaches and a culture all its own from the old Ryukyu Kingdom. In Naha, walk Kokusai-dori and "
            "the Makishi market and visit Shuri Castle, which is being rebuilt. Up north, the Churaumi Aquarium has whale "
            "sharks, and the Yanbaru forest is a UNESCO site. Take a ferry to the Kerama Islands for some of the clearest water "
            "in Asia, with turtles and coral close to shore. Okinawa is also known for people who live to 100 — eat like them "
            "with goya champuru, sea grapes and Okinawa soba."
        ),
        "interests": ["beach", "nature", "culture", "adventure"], "good_for": ["families", "couples", "older", "friends"],
        "months": [3, 4, 5, 10, 11], "lat": 26.2124, "lng": 127.6809,
        "weather": "Warm all year, 17–32°; typhoons Jul–Sep", "plugs": "Type A and B, 100V", "currency": "JPY", "per_usd": 161.48,
        "pay_with": "Cards and IC cards widely; some small places cash only", "language": "Japanese",
        "hello": "Haisai (Okinawan) / Konnichiwa",
        "getting_there": "Fly to Naha (OKA) from Tokyo (2.5 h), Osaka, Seoul, Taipei or Hong Kong. Rent a car to explore the main island.",
        "entry": "Visa-free short stays for about 70 countries; others need a visa. Fill in Visit Japan Web before you fly.",
        "safety": "normal",
        "prices": [
            _food(_p("Okinawa soba", 700, 1200), _p("Taco rice", 600, 1000), _p("Izakaya dinner with drinks", 3000, 6000), _p("Blue Seal ice cream", 350, 500)),
            _move(_p("Yui Rail ride", 230, 370), _p("Car hire per day", 5000, 9000), _p("Churaumi Aquarium", 2180, 2180),
                  _p("Ferry Naha → Kerama Islands", 3000, 5000, "one way"), _p("Snorkel or dive trip", 6000, 15000)),
        ],
        "emergency": _e(("Police", "110"), ("Ambulance and fire", "119"), ("Japan Visitor Hotline", "050 3816 2787"), ("Coast guard", "118")),
        "photos": [("Kerama Islands", "Kerama Islands"), ("Shurijo", "Shuri Castle"), ("Okinawa Churaumi Aquarium", "Churaumi Aquarium"),
                   ("Cape Manzamo", "Cape Manzamo"), ("Kouri Bridge Okinawa", "Kouri Bridge"), ("Kokusai Street Naha", "Kokusai-dori, Naha"),
                   ("Okinawa beach", "Okinawa beach")],
        "todo": [("Beaches", "Kerama Islands day trip", "Snorkel with turtles at Zamami or Tokashiki"),
                 ("Nature", "Churaumi Aquarium", "Whale sharks and manta rays in one of the world's biggest tanks"),
                 ("Culture", "Shuri Castle and Naha", "The Ryukyu kings' castle, then Makishi market for lunch"),
                 ("Nature", "Yanbaru forest", "Subtropical jungle walks and waterfalls in the north"),
                 ("Food", "Okinawan food crawl", "Goya champuru, sea grapes, soba and awamori")],
        "shots": [("Cape Manzamo", "The 'elephant trunk' cliff over turquoise water", "Sunset", 26.5050, 127.8500, "Cape Manzamo"),
                  ("Kouri Bridge", "The 2 km bridge across bright blue shallows", "Morning", 26.6830, 128.0200, "Kouri Bridge")],
    },
    {
        "name": "Kyoto", "country": "Japan", "region": "Kansai",
        "tagline": "Temples, gardens and geisha lanes in Japan's old capital",
        "summary": (
            "Kyoto was Japan's capital for a thousand years and still has around 1,600 temples and 400 shrines. Walk through "
            "thousands of orange torii gates at Fushimi Inari, see the golden pavilion Kinkaku-ji, the bamboo grove of "
            "Arashiyama and the wooden stage of Kiyomizu-dera. In Gion, wooden teahouses line stone lanes where geiko and "
            "maiko still work. Stay in a ryokan, try kaiseki dinner and matcha, and shop at Nishiki Market. Cherry blossoms in "
            "early April and red maples in November are spectacular but busy — start very early to beat the crowds. Nara's "
            "deer and giant Buddha are 45 minutes away."
        ),
        "interests": ["culture", "nature", "spa"], "good_for": ["couples", "older", "solo_women", "families", "friends"],
        "months": [3, 4, 5, 10, 11], "lat": 35.0116, "lng": 135.7681,
        "weather": "Spring/autumn 12–24°; hot, humid summers", "plugs": "Type A and B, 100V", "currency": "JPY", "per_usd": 161.48,
        "pay_with": "Cards and IC cards (ICOCA, Suica); some temples cash only", "language": "Japanese",
        "hello": "Konnichiwa / Ookini (thank you, Kyoto)",
        "getting_there": "Fly to Osaka Kansai (KIX) — 75 min by Haruka train — or take the Shinkansen from Tokyo (2 h 15).",
        "entry": "Visa-free short stays for about 70 countries; others need a visa. Fill in Visit Japan Web before you fly.",
        "safety": "normal",
        "prices": [
            _food(_p("Matcha and sweet", 800, 1500), _p("Ramen", 900, 1400), _p("Kaiseki dinner", 8000, 25000), _p("Nishiki Market snacks", 300, 800)),
            _move(_p("City bus ride", 230, 230), _p("Kinkaku-ji entry", 500, 500), _p("Kiyomizu-dera entry", 500, 500),
                  _p("Fushimi Inari", 0, 0, "free"), _p("Kimono rental per day", 3000, 6000)),
        ],
        "emergency": _e(("Police", "110"), ("Ambulance and fire", "119"), ("Japan Visitor Hotline", "050 3816 2787")),
        "photos": [("Fushimi Inari-taisha torii", "Fushimi Inari's torii gates"), ("Kinkaku-ji", "Kinkaku-ji, the Golden Pavilion"),
                   ("Kiyomizu-dera", "Kiyomizu-dera"), ("Arashiyama bamboo", "Arashiyama bamboo grove"), ("Gion Kyoto", "Gion"),
                   ("Yasaka Pagoda", "Yasaka Pagoda"), ("Kyoto autumn", "Autumn in Kyoto")],
        "todo": [("Culture", "Fushimi Inari at dawn", "Climb through the torii gates before the crowds"),
                 ("Culture", "Kinkaku-ji and Ryōan-ji", "The golden pavilion and Japan's most famous rock garden"),
                 ("Nature", "Arashiyama", "Bamboo grove, monkey park and a boat on the river"),
                 ("Culture", "Gion evening walk", "Hanamikoji and Shirakawa lanes at dusk"),
                 ("Food", "Nishiki Market", "'Kyoto's kitchen' — pickles, tofu, matcha sweets")],
        "shots": [("Yasaka Pagoda from Ninenzaka", "The five-storey pagoda over the old lanes — come at 7am", "Sunrise", 34.9986, 135.7785, "Yasaka Pagoda street"),
                  ("Fushimi Inari torii tunnel", "Walk 20 minutes up for empty tunnels of gates", "Morning", 34.9671, 135.7727, "Fushimi Inari torii tunnel"),
                  ("Kiyomizu-dera stage", "The wooden temple stage over a sea of maples", "Afternoon", 34.9949, 135.7850, "Kiyomizu-dera autumn")],
    },
    {
        "name": "Bangkok", "country": "Thailand", "region": "Central Thailand",
        "tagline": "Golden temples, street food and rooftop bars that never sleep",
        "summary": (
            "Bangkok is the world's most-booked city for 2026 and still one of its most exciting. See the Grand Palace and the "
            "Emerald Buddha, the giant reclining Buddha at Wat Pho and Wat Arun glowing on the river at sunset. Ride the "
            "Chao Phraya Express boats, explore Chinatown's night food stalls and Chatuchak's 15,000 weekend market stalls, "
            "and get a Thai massage at Wat Pho's school. Modern Bangkok has huge malls, sky-high rooftop bars and some of "
            "Asia's best restaurants, from Michelin-star street food to fine dining. Ayutthaya's ancient temples are a day trip."
        ),
        "interests": ["culture", "night", "spa"], "good_for": ["friends", "couples", "solo_women", "families"],
        "months": [1, 2, 11, 12], "lat": 13.7563, "lng": 100.5018,
        "weather": "Hot all year, 26–35°; rainy May–Oct", "plugs": "Type A, B, C and O, 220V", "currency": "THB", "per_usd": 34.06,
        "pay_with": "Cards in malls and hotels; cash and QR pay for street food", "language": "Thai",
        "hello": "Sawasdee kha (women) / krub (men)",
        "getting_there": "Fly to Suvarnabhumi (BKK) or Don Mueang (DMK). The Airport Rail Link reaches the city in 30 minutes.",
        "entry": "Many passports get a visa-free stay on arrival; others need an e-visa. Fill in the Thailand Digital Arrival Card online before you fly.",
        "safety": "normal",
        "prices": [
            _food(_p("Pad thai at a stall", 50, 100), _p("Mango sticky rice", 80, 150), _p("Thai iced tea", 30, 60), _p("Rooftop bar cocktail", 400, 700)),
            _move(_p("BTS Skytrain ride", 17, 65), _p("River boat ride", 16, 30), _p("Grand Palace entry", 500, 500),
                  _p("Wat Pho entry", 300, 300), _p("Thai massage (1 hour)", 300, 600)),
        ],
        "emergency": _e(("Tourist police", "1155"), ("Police", "191"), ("Ambulance", "1669"), ("Fire", "199")),
        "photos": [("Wat Arun", "Wat Arun"), ("Grand Palace Bangkok", "The Grand Palace"), ("Wat Pho reclining Buddha", "Wat Pho's reclining Buddha"),
                   ("Chao Phraya River Bangkok", "The Chao Phraya River"), ("Bangkok skyline", "Bangkok skyline"),
                   ("Yaowarat Road", "Chinatown at night"), ("Ayutthaya temple", "Ayutthaya")],
        "todo": [("Culture", "Grand Palace and Wat Pho", "Go at opening; cover shoulders and knees"),
                 ("Food", "Chinatown street food", "Yaowarat Road after dark — follow the queues"),
                 ("Culture", "Wat Arun by boat", "Cross the river and climb the temple's steep steps"),
                 ("Culture", "Chatuchak Weekend Market", "Everything from plants to vintage — go early"),
                 ("Spa", "Thai massage at Wat Pho", "The home of traditional Thai massage")],
        "shots": [("Wat Arun from the river", "Shoot from a riverside bar on the opposite bank as the lights come on", "Sunset", 13.7437, 100.4889, "Wat Arun sunset"),
                  ("Mahanakhon SkyWalk", "Glass floor 314 m up over the whole city", "Night", 13.7233, 100.5283, "King Power Mahanakhon")],
    },
    {
        "name": "Phu Quoc", "country": "Vietnam", "region": "Kiên Giang",
        "tagline": "Vietnam's island of sunsets, coral and the world's longest cable car",
        "summary": (
            "Phu Quoc, Vietnam's largest island and a 2026 trending pick, has long sandy beaches, clear water in the south and "
            "spectacular sunsets on the west coast. Ride the Hon Thom cable car — nearly 8 km over the sea — to the An Thoi "
            "islands for snorkelling, visit pepper farms and the fish-sauce factories the island is famous for, and eat "
            "seafood at the Duong Dong night market. Sao Beach in the south is one of Vietnam's prettiest. The north has a "
            "national park and quieter resorts. Phu Quoc also lets every nationality visit for 30 days visa-free when flying in directly."
        ),
        "interests": ["beach", "nature", "spa", "adventure"], "good_for": ["families", "couples", "friends"],
        "months": [11, 12, 1, 2, 3, 4], "lat": 10.2899, "lng": 103.9840,
        "weather": "27–32° all year; dry Nov–Apr", "plugs": "Type A and C (also F), 220V", "currency": "VND", "per_usd": 26119.89,
        "pay_with": "Cash (dong) for markets; cards and QR in resorts", "language": "Vietnamese",
        "hello": "Xin chào",
        "getting_there": "Fly to Phu Quoc International (PQC) from Ho Chi Minh City (1 h), Hanoi or abroad. Ferries run from Rach Gia and Ha Tien.",
        "entry": "Every nationality gets 30 days visa-free on Phu Quoc when arriving directly. For the mainland, apply for Vietnam's e-visa.",
        "safety": "normal",
        "prices": [
            _food(_p("Bánh mì", 20000, 40000), _p("Phở", 40000, 70000), _p("Seafood dinner at night market", 200000, 500000), _p("Vietnamese coffee", 20000, 45000)),
            _move(_p("Hon Thom cable car (return)", 600000, 700000), _p("Scooter hire per day", 120000, 200000),
                  _p("Island-hopping snorkel trip", 500000, 900000), _p("Grab across the island", 150000, 400000)),
        ],
        "emergency": _e(("Police", "113"), ("Fire", "114"), ("Ambulance", "115")),
        "photos": [("Phu Quoc", "Phu Quoc"), ("Hon Thom cable car", "Hon Thom cable car"), ("Sao Beach Phu Quoc", "Sao Beach"),
                   ("An Thoi islands", "An Thoi islands"), ("Phu Quoc sunset", "West-coast sunset"), ("Duong Dong", "Duong Dong town")],
        "todo": [("Adventure", "Hon Thom cable car", "Ride nearly 8 km over the sea to Pineapple Island"),
                 ("Beaches", "Sao Beach", "Fine white sand and shallow turquoise water"),
                 ("Beaches", "An Thoi snorkel trip", "Boat day around the southern islands"),
                 ("Food", "Duong Dong night market", "Grilled seafood, sea urchin and sweet treats"),
                 ("Culture", "Pepper farm and fish sauce house", "See how the island's famous products are made")],
        "shots": [("Sunset Town", "The pastel Mediterranean-style town and its 'Kiss Bridge' at dusk", "Sunset", 10.0215, 104.0110, "Sunset Town Phu Quoc"),
                  ("Hon Thom cable car", "Cable cars over the fishing boats of An Thoi harbour", "Morning", 10.0340, 104.0080, "Hon Thom cable car")],
    },
    {
        "name": "Bali", "country": "Indonesia", "region": "Lesser Sunda Islands",
        "tagline": "Rice terraces, temples, surf and island calm",
        "summary": (
            "Bali is the island of the gods, with Hindu temples on every corner and offerings of flowers on every step. Ubud in "
            "the hills has rice terraces, yoga, the Monkey Forest and craft villages; the south has surf at Uluwatu and "
            "Canggu, and the cliff-top temple of Uluwatu with its Kecak fire dance. Climb Mount Batur for sunrise, visit the "
            "water temples of Tirta Empul and Ulun Danu Bratan, and take a fast boat to Nusa Penida for its dramatic cliffs "
            "and manta rays. Pay Bali's tourist levy online before you go."
        ),
        "interests": ["beach", "culture", "spa", "nature"], "good_for": ["couples", "friends", "solo_women", "families"],
        "months": [4, 5, 6, 7, 8, 9, 10], "lat": -8.4095, "lng": 115.1889,
        "weather": "27–31°; dry Apr–Oct, wet Nov–Mar", "plugs": "Type C and F, 230V", "currency": "IDR", "per_usd": 18434.45,
        "pay_with": "Cards in most places; cash for warungs and markets", "language": "Indonesian, Balinese; English in tourist areas",
        "hello": "Om swastiastu (Balinese) / Halo",
        "getting_there": "Fly to Ngurah Rai International (DPS). Hire a driver or use Grab and Gojek — traffic is slow.",
        "entry": "Many passports get a visa on arrival or e-VOA online. Pay the Bali tourist levy (IDR 150,000) online before you fly.",
        "safety": "normal",
        "prices": [
            _food(_p("Nasi goreng at a warung", 25000, 50000), _p("Smoothie bowl", 50000, 90000), _p("Dinner in a nice restaurant", 200000, 450000), _p("Bintang beer", 35000, 60000)),
            _move(_p("Driver for a day", 600000, 900000), _p("Scooter hire per day", 70000, 120000), _p("Uluwatu temple and Kecak dance", 200000, 250000),
                  _p("Mount Batur sunrise trek", 500000, 900000), _p("Fast boat to Nusa Penida", 200000, 400000, "one way")),
        ],
        "emergency": _e(("Emergency", "112"), ("Police", "110"), ("Ambulance", "118"), ("Tourist police (Bali)", "+62 361 754 599")),
        "photos": [("Tegallalang rice terraces", "Tegallalang rice terraces"), ("Pura Ulun Danu Bratan", "Ulun Danu Bratan temple"),
                   ("Uluwatu Temple", "Uluwatu"), ("Kelingking beach Nusa Penida", "Kelingking, Nusa Penida"), ("Mount Batur", "Mount Batur"),
                   ("Tirta Empul", "Tirta Empul"), ("Bali", "Bali")],
        "todo": [("Nature", "Ubud rice terraces", "Walk Tegallalang or the quieter Jatiluwih UNESCO terraces"),
                 ("Culture", "Uluwatu Kecak dance", "Fire dance on the cliff top at sunset"),
                 ("Adventure", "Mount Batur sunrise trek", "Start at 4am, breakfast on the volcano"),
                 ("Beaches", "Nusa Penida day trip", "Kelingking cliff and snorkelling with manta rays"),
                 ("Spa", "Balinese massage and yoga", "Ubud is full of good, affordable spas")],
        "shots": [("Kelingking Beach viewpoint", "The 'T-Rex' cliff — come early before the crowds", "Morning", -8.7505, 115.4740, "Kelingking Beach"),
                  ("Lempuyang 'Gates of Heaven'", "Mount Agung framed by the temple gate on a clear day", "Sunrise", -8.3910, 115.6310, "Pura Lempuyang gate"),
                  ("Tanah Lot", "The sea temple on its rock as the tide comes in", "Sunset", -8.6212, 115.0868, "Tanah Lot sunset")],
    },
    {
        "name": "Dubai", "country": "United Arab Emirates", "region": "Persian Gulf",
        "tagline": "Record-breaking towers, desert dunes and old souks",
        "summary": (
            "Dubai is a city of superlatives: the Burj Khalifa, the world's tallest building; the Dubai Mall and its fountain "
            "shows; and the palm-shaped islands out at sea. But there's more — cross the creek by abra to the old gold and "
            "spice souks of Deira, wander the wind-tower houses of Al Fahidi, and see the Museum of the Future. Head into the "
            "desert for dune drives, camel rides and dinner under the stars. Winter is perfect beach weather, and the food "
            "scene runs from Emirati breakfasts to stalls in Al Karama to world-class restaurants."
        ),
        "interests": ["beach", "night", "adventure", "spa"], "good_for": ["families", "couples", "friends", "solo_women", "stepfree"],
        "months": [1, 2, 3, 4, 10, 11, 12], "lat": 25.2048, "lng": 55.2708,
        "weather": "Winter 20–28°; summer 40°+", "plugs": "Type G, 230V", "currency": "AED", "per_usd": 3.67,
        "pay_with": "Cards and Apple/Google Pay everywhere", "language": "Arabic; English everywhere",
        "hello": "Marhaba / As-salamu alaykum",
        "getting_there": "Fly to Dubai International (DXB). The Metro reaches Downtown in 30 minutes.",
        "entry": "Many passports get a free visa on arrival; others apply online before travel. Check for your passport.",
        "safety": "normal",
        "prices": [
            _food(_p("Karak tea", 1, 3), _p("Shawarma", 10, 20), _p("Dinner in a mid-range restaurant", 100, 250), _p("Brunch with drinks", 300, 700)),
            _move(_p("Metro ride", 3, 8), _p("Abra across the creek", 1, 1), _p("Burj Khalifa At the Top", 169, 400),
                  _p("Desert safari with dinner", 150, 400), _p("Museum of the Future", 149, 149)),
        ],
        "emergency": _e(("Police", "999"), ("Ambulance", "998"), ("Fire", "997"), ("Tourist police", "901")),
        "photos": [("Burj Khalifa", "Burj Khalifa"), ("Dubai Marina", "Dubai Marina"), ("Dubai Creek abra", "Abra on Dubai Creek"),
                   ("Al Fahidi Dubai", "Al Fahidi old quarter"), ("Dubai desert dunes", "Desert dunes"), ("Museum of the Future", "Museum of the Future"),
                   ("Dubai skyline", "Dubai skyline")],
        "todo": [("Adventure", "Burj Khalifa at sunset", "Book the 124th/125th floor for sunset"),
                 ("Culture", "Old Dubai by abra", "Al Fahidi, the creek and the gold and spice souks"),
                 ("Adventure", "Desert safari", "Dune drive, camels and a BBQ under the stars"),
                 ("Beaches", "JBR and Kite Beach", "Free public beaches with skyline views"),
                 ("Culture", "Museum of the Future", "Immersive exhibits in the city's most striking building")],
        "shots": [("Dubai Fountain from the bridge", "The fountain show with Burj Khalifa lit up behind", "Night", 25.1955, 55.2750, "Dubai Fountain Burj Khalifa"),
                  ("Dubai Marina walk", "Towers reflected in the marina at blue hour", "Sunset", 25.0800, 55.1400, "Dubai Marina night")],
    },
    # ---------------- Americas ----------------
    {
        "name": "Rio de Janeiro", "country": "Brazil", "region": "Southeast Brazil",
        "tagline": "Sugarloaf, samba and beaches between mountains and sea",
        "summary": (
            "Rio is one of the world's most beautiful cities — green mountains dropping into the Atlantic, with Copacabana and "
            "Ipanema beaches in between. Ride the cable car up Sugarloaf Mountain, see Christ the Redeemer above the clouds on "
            "Corcovado, and hike through Tijuca, one of the largest city forests on Earth. Lapa's arches and Santa Teresa's "
            "hills come alive with samba at night; the Selarón Steps are a riot of tiles. Carnival in February or March is "
            "the biggest party on the planet. Keep valuables out of sight on beaches and use ride apps after dark."
        ),
        "interests": ["beach", "night", "nature", "culture"], "good_for": ["friends", "couples", "solo_women"],
        "months": [3, 4, 5, 6, 8, 9, 10], "lat": -22.9068, "lng": -43.1729,
        "weather": "Summer 28–35°, humid; winter 20–26°", "plugs": "Type N (and C), 127/220V", "currency": "BRL", "per_usd": 5.67,
        "pay_with": "Cards and Pix everywhere; little cash needed", "language": "Portuguese",
        "hello": "Olá / Tudo bem?",
        "getting_there": "Fly to Galeão (GIG) or Santos Dumont (SDU). Use Uber; the metro links Copacabana, Ipanema and the centre.",
        "entry": "EU and UK citizens visit visa-free; US, Canadian and Australian citizens need an e-visa. Check your passport's rules.",
        "safety": "care",
        "prices": [
            _food(_p("Açaí bowl", 15, 30), _p("Pão de queijo", 5, 10), _p("Prato feito lunch", 30, 50), _p("Caipirinha", 20, 40), _p("Coconut water on the beach", 8, 15)),
            _move(_p("Metro ride", 7.5, 7.5), _p("Sugarloaf cable car", 190, 200), _p("Christ the Redeemer (train)", 120, 160),
                  _p("Uber Copacabana → Centro", 20, 40), _p("Samba night entry in Lapa", 30, 80)),
        ],
        "emergency": _e(("Police", "190"), ("Ambulance", "192"), ("Fire", "193"), ("Tourist police (DEAT)", "+55 21 2332 2924")),
        "photos": [("Sugarloaf Mountain", "Sugarloaf Mountain"), ("Christ the Redeemer statue", "Christ the Redeemer"), ("Copacabana beach", "Copacabana"),
                   ("Ipanema beach", "Ipanema"), ("Selarón Steps", "Selarón Steps"), ("Rio de Janeiro panorama", "Rio from above"), ("Lapa arches", "Lapa arches")],
        "todo": [("Nature", "Sugarloaf at sunset", "Two cable cars up for the city's best view"),
                 ("Culture", "Christ the Redeemer", "Take the cog train through the forest; go early for clear views"),
                 ("Beaches", "Ipanema and Copacabana", "Beach culture, volleyball and Arpoador sunset"),
                 ("Culture", "Santa Teresa and Selarón Steps", "Hilly arts district and its famous tiled stairs"),
                 ("Night", "Samba in Lapa", "Live samba from Thursday to Saturday nights")],
        "shots": [("Arpoador rock at sunset", "Locals clap as the sun sets behind the Two Brothers mountain", "Sunset", -22.9890, -43.1920, "Arpoador sunset"),
                  ("Mirante Dona Marta", "Christ, Sugarloaf and the bay all in one frame", "Morning", -22.9460, -43.1960, "Mirante Dona Marta")],
    },
    {
        "name": "Bariloche", "country": "Argentina", "region": "Patagonia",
        "tagline": "Alpine lakes, Andes peaks and chocolate in northern Patagonia",
        "summary": (
            "San Carlos de Bariloche sits on Lake Nahuel Huapi with the Andes all around — Tripadvisor called it one of 2026's "
            "trending destinations. In summer, drive the Circuito Chico past lakes and forests, take the chairlift up Cerro "
            "Campanario for one of the world's great views, kayak, fish and hike to mountain refugios. In winter, Cerro Catedral "
            "is South America's biggest ski area. The town is famous for chocolate shops and craft beer, and the Seven Lakes "
            "Road to San Martín de los Andes is one of Argentina's most beautiful drives."
        ),
        "interests": ["nature", "adventure"], "good_for": ["couples", "families", "friends", "older"],
        "months": [1, 2, 3, 7, 8, 11, 12], "lat": -41.1335, "lng": -71.3103,
        "weather": "Summer 20–25°; winter −2–8° with snow", "plugs": "Type I (and C), 220V", "currency": "ARS", "per_usd": 1619.51,
        "pay_with": "Cards widely; foreign cards get a near-market rate", "language": "Spanish",
        "hello": "Hola / ¿Qué tal?",
        "getting_there": "Fly to Bariloche (BRC) from Buenos Aires (2 h 20). Buses and rental cars for the lakes.",
        "entry": "Many passports, including EU, UK, US and most of South America, visit visa-free for 90 days.",
        "safety": "normal",
        "prices": [
            _food(_p("Coffee", 2500, 4500), _p("Craft beer", 4000, 7000), _p("Steak dinner", 25000, 45000), _p("Chocolate box (250 g)", 15000, 30000)),
            _move(_p("Cerro Campanario chairlift", 18000, 25000), _p("Car hire per day", 60000, 110000),
                  _p("Ski lift pass, Cerro Catedral", 80000, 120000, "per day, winter"), _p("Nahuel Huapi boat trip", 60000, 100000)),
        ],
        "emergency": _e(("Police", "911"), ("Ambulance", "107"), ("Fire", "100"), ("Mountain rescue (CAB)", "103")),
        "photos": [("Bariloche Nahuel Huapi", "Lake Nahuel Huapi"), ("Cerro Campanario", "View from Cerro Campanario"),
                   ("Llao Llao", "Llao Llao"), ("Cerro Catedral", "Cerro Catedral"), ("Bariloche centro cívico", "Bariloche's civic centre"),
                   ("San Carlos de Bariloche", "Bariloche")],
        "todo": [("Nature", "Cerro Campanario", "Chairlift to a 360° view of lakes and peaks"),
                 ("Adventure", "Circuito Chico", "A 60 km loop by car or bike past Llao Llao"),
                 ("Adventure", "Refugio Frey hike", "Full-day hike to a mountain hut below granite spires"),
                 ("Adventure", "Skiing at Cerro Catedral", "July–September, South America's biggest ski area"),
                 ("Food", "Chocolate and craft beer", "Rapanui and Mamuschka on Calle Mitre")],
        "shots": [("Cerro Campanario summit", "The lakes and Llao Llao peninsula spread below", "Afternoon", -41.0640, -71.4790, "Cerro Campanario view"),
                  ("Llao Llao bay", "The hotel, the lake and Cerro López on a still morning", "Morning", -41.0560, -71.5290, "Llao Llao hotel lake")],
    },
    {
        "name": "Oaxaca", "country": "Mexico", "region": "Southern Mexico",
        "tagline": "Mole, mezcal and colour in Mexico's food capital",
        "summary": (
            "Oaxaca City is the heart of Mexico's food and craft culture. Its colonial centre is a UNESCO site, with the gilded "
            "Santo Domingo church and busy markets where you can try seven kinds of mole, tlayudas, chapulines and hot "
            "chocolate. Day trips reach the Zapotec ruins of Monte Albán and Mitla, the petrified waterfalls of Hierve el "
            "Agua, weaving and pottery villages, and mezcal distilleries. Día de Muertos (late October to 2 November) and "
            "July's Guelaguetza festival are unforgettable. The Pacific beaches of Puerto Escondido are a short flight away."
        ),
        "interests": ["culture", "adventure", "nature"], "good_for": ["friends", "couples", "solo_women", "older"],
        "months": [10, 11, 12, 1, 2, 3], "lat": 17.0732, "lng": -96.7266,
        "weather": "Warm days 25–30°, cool nights; rains Jun–Sep", "plugs": "Type A and B, 127V", "currency": "MXN", "per_usd": 19.93,
        "pay_with": "Cash for markets; cards in restaurants and hotels", "language": "Spanish; Zapotec and Mixtec",
        "hello": "Hola / Buenos días",
        "getting_there": "Fly to Oaxaca (OAX) from Mexico City (1 h) or US cities. Taxis and colectivos for day trips.",
        "entry": "Many passports enter visa-free for up to 180 days (the officer decides). Others need a visa; some can use a US or Schengen visa.",
        "safety": "normal",
        "prices": [
            _food(_p("Tlayuda", 60, 120), _p("Mole in a restaurant", 180, 300), _p("Mezcal tasting", 150, 400), _p("Hot chocolate", 40, 70)),
            _move(_p("Monte Albán entry", 100, 100), _p("Hierve el Agua entry", 50, 100), _p("Colectivo to Mitla", 30, 40),
                  _p("Taxi in the city", 60, 120), _p("Cooking class", 1200, 2000)),
        ],
        "emergency": _e(("Emergency", "911"), ("Tourist police (Oaxaca)", "+52 951 516 0123"), ("Tourist assistance (Ángeles Verdes)", "078")),
        "photos": [("Santo Domingo Oaxaca", "Santo Domingo church"), ("Monte Albán", "Monte Albán"), ("Hierve el Agua", "Hierve el Agua"),
                   ("Oaxaca market", "Oaxaca market"), ("Mitla", "Mitla"), ("Oaxaca city street", "Oaxaca streets"), ("Oaxaca", "Oaxaca")],
        "todo": [("Culture", "Monte Albán", "Hill-top Zapotec city, 25 minutes from the centre"),
                 ("Nature", "Hierve el Agua", "Mineral 'frozen waterfalls' and cliff-edge pools"),
                 ("Food", "Mercado 20 de Noviembre", "The smoke-filled meat hall and mole stalls"),
                 ("Food", "Mezcal distillery visit", "See agave roasted in earth pits in Santiago Matatlán"),
                 ("Culture", "Teotitlán del Valle", "Zapotec weavers using natural dyes")],
        "shots": [("Hierve el Agua pools", "The infinity pools at the cliff edge, valley beyond", "Morning", 16.8655, -96.2760, "Hierve el Agua pools"),
                  ("Santo Domingo at dusk", "The church lit up against a deep blue sky", "Sunset", 17.0657, -96.7232, "Santo Domingo de Guzman Oaxaca")],
    },
    {
        "name": "Cusco and Machu Picchu", "country": "Peru", "region": "Andes",
        "tagline": "The Inca capital, the Sacred Valley and the lost city in the clouds",
        "summary": (
            "Cusco was the capital of the Inca Empire, and its stone walls still hold up Spanish churches and colonial balconies. "
            "Spend a few days here to get used to the 3,400 m altitude: see Qorikancha, Sacsayhuamán, the San Pedro market and "
            "the artists' quarter of San Blas. The Sacred Valley below has the Inca towns of Pisac and Ollantaytambo and the salt "
            "pans of Maras. Then take the train or walk the four-day Inca Trail to Machu Picchu. Rainbow Mountain is a tough but "
            "unforgettable day hike. Book Machu Picchu tickets, trains and Inca Trail permits well ahead."
        ),
        "interests": ["culture", "adventure", "nature"], "good_for": ["friends", "couples", "solo_women"],
        "months": [4, 5, 6, 7, 8, 9, 10], "lat": -13.5319, "lng": -71.9675,
        "weather": "Dry Apr–Oct: sunny 18–20°, cold nights near 0°", "plugs": "Type A and C, 220V", "currency": "PEN", "per_usd": 3.47,
        "pay_with": "Cards in hotels and restaurants; cash for markets and tips", "language": "Spanish, Quechua",
        "hello": "Hola / Allillanchu (Quechua)",
        "getting_there": "Fly to Cusco (CUZ) from Lima (1 h 20). Trains to Machu Picchu leave from Poroy and Ollantaytambo.",
        "entry": "Many passports, including EU, UK, US and South American, visit visa-free for up to 90 days.",
        "safety": "normal",
        "prices": [
            _food(_p("Menú del día", 12, 25), _p("Coca tea", 3, 6), _p("Pisco sour", 15, 30), _p("Alpaca steak dinner", 45, 80)),
            _move(_p("Machu Picchu entry", 152, 152, "foreign adult"), _p("Train to Machu Picchu (return)", 350, 1200),
                  _p("Consolidated tourist ticket (Boleto Turístico)", 130, 130), _p("Inca Trail 4-day trek", 2400, 3500, "with a licensed operator"),
                  _p("Taxi in Cusco", 6, 15)),
        ],
        "emergency": _e(("Police", "105"), ("Ambulance (SAMU)", "106"), ("Fire", "116"), ("Tourist protection (iPerú, 24h)", "+51 1 574 8000")),
        "photos": [("Machu Picchu", "Machu Picchu"), ("Plaza de Armas Cusco", "Cusco's Plaza de Armas"), ("Sacsayhuamán", "Sacsayhuamán"),
                   ("Ollantaytambo", "Ollantaytambo"), ("Maras salt ponds", "Maras salt pans"), ("Vinicunca Rainbow Mountain", "Rainbow Mountain"),
                   ("Pisac ruins", "Pisac")],
        "todo": [("Culture", "Machu Picchu", "Take the first bus up for mist rising off the ruins"),
                 ("Adventure", "Inca Trail", "4 days on the original stone path — permits sell out"),
                 ("Culture", "Cusco's San Blas and Qorikancha", "Inca walls under colonial churches"),
                 ("Culture", "Sacred Valley day", "Pisac market, Maras salt pans and Ollantaytambo"),
                 ("Adventure", "Rainbow Mountain", "A 5,000 m hike to striped mineral hills")],
        "shots": [("Machu Picchu guardhouse", "The postcard view from the Guardhouse above the terraces", "Morning", -13.1631, -72.5450, "Machu Picchu panorama"),
                  ("Maras salt pans", "Thousands of white pools on the hillside", "Afternoon", -13.3040, -72.1560, "Salineras de Maras")],
    },
    {
        "name": "Sedona", "country": "United States", "region": "Arizona",
        "tagline": "Red-rock canyons, vortex hikes and starry desert nights",
        "summary": (
            "Sedona's red sandstone towers glow orange at sunrise and sunset, and Expedia's 2027 data shows a big jump in "
            "interest. Hike Cathedral Rock, Devil's Bridge and Bell Rock; take a jeep tour on rough backcountry roads; or soak in "
            "Oak Creek at Slide Rock State Park. The town is known for its 'vortex' energy sites, spas, art galleries and the "
            "Chapel of the Holy Cross built into the rock. Sedona is an official Dark Sky Community — stargazing is superb. "
            "The Grand Canyon's South Rim is just 2 hours north."
        ),
        "interests": ["nature", "adventure", "spa"], "good_for": ["couples", "friends", "older", "families"],
        "months": [3, 4, 5, 9, 10, 11], "lat": 34.8697, "lng": -111.7610,
        "weather": "Spring/autumn 18–27°; summer 35°; mild winters", "plugs": "Type A and B, 120V", "currency": "USD", "per_usd": 1,
        "pay_with": "Cards everywhere; tip 15–20% in restaurants", "language": "English",
        "hello": "Hi / Howdy",
        "getting_there": "Fly to Phoenix (PHX) and drive 2 hours north, or Flagstaff (FLG), 45 minutes away. You need a car.",
        "entry": "Visa Waiver countries need an ESTA before flying; everyone else needs a US visa.",
        "safety": "normal",
        "prices": [
            _food(_p("Coffee", 4, 7), _p("Lunch", 15, 25), _p("Dinner with a view", 45, 90), _p("Prickly pear margarita", 12, 16)),
            _move(_p("Red Rock Pass (day)", 5, 5), _p("Slide Rock State Park", 20, 30, "per car"), _p("Pink Jeep tour", 110, 200),
                  _p("Car hire per day", 50, 100), _p("Grand Canyon park entry", 35, 35, "per car")),
        ],
        "emergency": _e(("Emergency", "911"), ("Coconino County sheriff", "+1 928 774 4523")),
        "photos": [("Cathedral Rock Sedona", "Cathedral Rock"), ("Bell Rock Sedona", "Bell Rock"), ("Devil's Bridge Sedona", "Devil's Bridge"),
                   ("Chapel of the Holy Cross Sedona", "Chapel of the Holy Cross"), ("Slide Rock State Park", "Slide Rock"),
                   ("Sedona red rocks", "Sedona's red rocks"), ("Sedona Arizona", "Sedona")],
        "todo": [("Adventure", "Devil's Bridge hike", "The biggest natural sandstone arch in the area"),
                 ("Adventure", "Cathedral Rock trail", "Short, steep scramble to a saddle with huge views"),
                 ("Adventure", "Jeep tour", "Off-road on Broken Arrow or Schnebly Hill"),
                 ("Nature", "Slide Rock State Park", "Natural water slide in Oak Creek"),
                 ("Nature", "Stargazing", "A Dark Sky Community with guided telescope tours")],
        "shots": [("Cathedral Rock at Red Rock Crossing", "The rock reflected in Oak Creek", "Sunset", 34.8290, -111.8070, "Cathedral Rock Red Rock Crossing"),
                  ("Devil's Bridge", "Stand on the arch while a friend shoots from below the trail", "Sunrise", 34.9030, -111.8130, "Devil's Bridge Arizona")],
    },
]


# The starting "trending" order (1 = most trending), from the 2026–27 lists by Tripadvisor, Expedia, Booking.com and
# Amex Travel. Romoa uses it only until real bookings, likes, follows and page views decide the order.
TRENDING: list[str] = [
    "Madeira", "Tbilisi", "Okinawa", "Sardinia", "Albanian Riviera", "Phu Quoc", "Sedona", "Zanzibar",
    "Maasai Mara", "Kyoto", "Bangkok", "Cape Town", "Bariloche", "Oaxaca", "Istanbul", "Marrakech",
    "Bali", "Santorini", "Cairo and Giza", "Rio de Janeiro", "Dubai", "Cusco and Machu Picchu",
    "Reykjavík and the South Coast", "Kigali and Volcanoes",
]


# "When to go" and "A day here costs": months to skip (rains, heat or closed season), and a day's spending per person,
# not counting the stay, in each destination's own money (December 2026 guide prices).
WHEN_AND_COST: dict[str, tuple[list[int], dict[str, float]]] = {
    "Zanzibar": ([4, 5], {"budget": 40000, "mid": 100000, "comfort": 250000}),
    "Maasai Mara": ([4, 5], {"budget": 3000, "mid": 8000, "comfort": 20000}),
    "Cape Town": ([6, 7], {"budget": 600, "mid": 1200, "comfort": 2500}),
    "Marrakech": ([7, 8], {"budget": 250, "mid": 600, "comfort": 1500}),
    "Cairo and Giza": ([6, 7, 8], {"budget": 800, "mid": 2000, "comfort": 5000}),
    "Kigali and Volcanoes": ([4, 5], {"budget": 25000, "mid": 60000, "comfort": 150000}),
    "Madeira": ([], {"budget": 40, "mid": 80, "comfort": 160}),
    "Tbilisi": ([7, 8], {"budget": 60, "mid": 130, "comfort": 280}),
    "Albanian Riviera": ([12, 1, 2], {"budget": 3000, "mid": 6500, "comfort": 14000}),
    "Sardinia": ([12, 1, 2], {"budget": 50, "mid": 100, "comfort": 200}),
    "Santorini": ([12, 1, 2], {"budget": 60, "mid": 120, "comfort": 250}),
    "Istanbul": ([1, 2], {"budget": 1500, "mid": 3500, "comfort": 8000}),
    "Reykjavík and the South Coast": ([], {"budget": 9000, "mid": 18000, "comfort": 35000}),
    "Okinawa": ([8, 9], {"budget": 5000, "mid": 10000, "comfort": 20000}),
    "Kyoto": ([7, 8], {"budget": 5000, "mid": 11000, "comfort": 22000}),
    "Bangkok": ([4, 9, 10], {"budget": 800, "mid": 2000, "comfort": 5000}),
    "Phu Quoc": ([8, 9], {"budget": 500000, "mid": 1200000, "comfort": 3000000}),
    "Bali": ([1, 2], {"budget": 300000, "mid": 750000, "comfort": 2000000}),
    "Dubai": ([6, 7, 8], {"budget": 150, "mid": 400, "comfort": 1000}),
    "Rio de Janeiro": ([], {"budget": 150, "mid": 350, "comfort": 800}),
    "Bariloche": ([], {"budget": 60000, "mid": 130000, "comfort": 280000}),
    "Oaxaca": ([], {"budget": 600, "mid": 1400, "comfort": 3000}),
    "Cusco and Machu Picchu": ([1, 2], {"budget": 90, "mid": 220, "comfort": 500}),
    "Sedona": ([7], {"budget": 60, "mid": 130, "comfort": 280}),
}

for _d in DESTINATIONS:
    _avoid, _cost = WHEN_AND_COST[_d["name"]]
    _d["avoid_months"] = [m for m in _avoid if m not in _d["months"]]
    _d["day_cost"] = _cost
