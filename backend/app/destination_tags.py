"""Explore tags for each destination, and the command that fills them in.

    python -m app.destination_tags            # tag destinations that have no tags yet (keeps admin edits)
    python -m app.destination_tags --replace  # overwrite tags for the destinations listed here
"""

from __future__ import annotations

import sys

from .tag_catalogue import ALL_TAGS

TAGS: dict[str, str] = {
    "Zanzibar": "peaceful private lodging resort beach island historic views beachtime swimming snorkeling diving boat watersports food culture history shopping honeymoon "
                "budget mid luxury couple family friends solo kids relaxing romantic quiet easy lightwalk walkable touristfriendly restaurants "
                "popular days3 week tropical hot unesco",
    "Maasai Mara": "premium private lodging campsite wildlife park views safari photography camping honeymoon culture mid luxury couple family friends solo group kids senior "
                   "quiet romantic easy adventure touristfriendly secluded popular days3 tropical mild",
    "Cape Town": "entertainment activerec showers shopnearby lodging cruise city beach mountain views gardens landmark hiking food photography surfing roadtrip shopping wellness history culture swimming "
                 "budget mid luxury free solo couple family friends nomad business backpacker kids senior lively nightlife relaxing romantic "
                 "lightwalk active adventure transit parking medical touristfriendly wifi cards restaurants clean popular week weeks2 mild unesco",
    "Marrakech": "shopnearby lodging city historic gardens religious desert food shopping culture history photography wellness art budget mid luxury solo couple "
                 "friends group backpacker lively romantic easy lightwalk walkable touristfriendly restaurants popular weekend days3 hot dry unesco",
    "Cairo and Giza": "shopnearby lodging city historic landmark desert religious history culture photography shopping food boat budget mid solo couple family "
                      "friends group kids lively lightwalk transit medical touristfriendly restaurants popular days3 hot dry unesco",
    "Kigali and Volcanoes": "peaceful lodging wildlife mountain volcano forest city park hiking safari photography culture history mid luxury solo couple friends "
                            "quiet active adventure walkable verysafe safenight touristfriendly wifi clean hiddengem secluded days3 mild unesco",
    "Madeira": "peaceful activerec lodging island mountain forest views gardens waterfall hiking swimming photography roadtrip food wellness budget mid luxury solo couple "
               "family friends nomad kids senior quiet relaxing romantic lightwalk active adventure parking transit verysafe safenight medical "
               "touristfriendly wifi cards restaurants clean popular week mild unesco",
    "Tbilisi": "lodging city historic mountain religious views food culture history wellness art music shopping budget mid solo couple friends nomad "
               "backpacker lively nightlife romantic lightwalk active walkable transit verysafe safenight touristfriendly wifi cards restaurants "
               "hiddengem weekend days3 mild",
    "Albanian Riviera": "lodging beach mountain historic views beachtime swimming boat roadtrip food hiking snorkeling budget mid couple friends "
                        "backpacker family solo kids relaxing lively nightlife easy lightwalk parking touristfriendly restaurants hiddengem "
                        "days3 week hot mild unesco",
    "Sardinia": "peaceful showers lodging resort island beach mountain historic views beachtime swimming snorkeling diving boat watersports hiking food roadtrip mid luxury "
                "couple family friends kids baby senior relaxing quiet romantic easy lightwalk active parking verysafe safenight medical "
                "wifi cards restaurants clean popular secluded week weeks2 hot unesco",
    "Santorini": "premium private lodging resort cruise island beach volcano views landmark religious boat photography food honeymoon swimming wellness mid luxury couple friends "
                 "romantic lively nightlife easy lightwalk walkable verysafe safenight touristfriendly wifi cards restaurants clean popular "
                 "days3 hot dry",
    "Istanbul": "entertainment shopnearby lodging cruise city historic religious landmark views food culture history shopping boat photography art music budget mid luxury solo "
                "couple family friends group business nomad kids lively nightlife lightwalk active walkable transit medical touristfriendly "
                "wifi cards restaurants popular days3 week mild unesco",
    "Reykjavík and the South Coast": "peaceful lodging campsite city waterfall volcano snow views hiking roadtrip photography wellness stargazing mid luxury couple "
                                     "friends solo family kids senior quiet relaxing romantic lightwalk active adventure parking walkable "
                                     "verysafe safenight medical wifi cards restaurants clean popular week cold unesco",
    "Okinawa": "peaceful showers lodging resort island beach historic views beachtime swimming snorkeling diving boat watersports food culture history wellness budget mid "
               "luxury family couple friends solo kids baby senior relaxing quiet easy lightwalk parking verysafe safenight medical "
               "touristfriendly wifi cards restaurants clean hiddengem days3 week tropical unesco",
    "Kyoto": "shopnearby lodging city historic religious gardens landmark forest culture history food photography art shopping wellness spiritual budget mid "
             "luxury solo couple family friends group kids senior quiet romantic lightwalk active walkable transit bike verysafe safenight "
             "medical touristfriendly wifi cards restaurants clean popular days3 week mild unesco",
    "Bangkok": "entertainment shopnearby lodging themepark city historic religious landmark food shopping culture history boat wellness budget mid luxury solo couple family friends "
               "group nomad backpacker business kids lively nightlife party lightwalk transit medical touristfriendly wifi cards restaurants "
               "popular days3 week tropical hot",
    "Phu Quoc": "peaceful private lodging resort island beach forest views beachtime swimming snorkeling diving boat food budget mid luxury couple family friends kids "
                "relaxing quiet romantic easy parking touristfriendly restaurants hiddengem days3 week tropical hot",
    "Bali": "premium activerec private shopnearby lodging resort island beach volcano religious forest waterfall views beachtime surfing snorkeling diving hiking wellness spiritual food culture "
            "photography honeymoon budget mid luxury solo couple friends nomad backpacker family kids relaxing romantic lively nightlife party "
            "easy active adventure medical touristfriendly wifi cards restaurants popular week weeks2 tropical hot unesco",
    "Dubai": "premium entertainment showers shopnearby lodging themepark resort cruise city desert beach landmark resort shopping food watersports photography wellness mid luxury couple family friends business "
             "group kids baby senior lively nightlife relaxing easy transit parking wheelchair stroller verysafe safenight medical "
             "touristfriendly wifi cards restaurants clean popular weekend days3 hot dry",
    "Rio de Janeiro": "entertainment activerec showers shopnearby lodging cruise city beach mountain landmark views forest beachtime surfing hiking food music festivals photography budget mid luxury "
                      "solo couple friends group backpacker lively nightlife party active lightwalk transit medical touristfriendly cards "
                      "restaurants wifi popular week tropical hot unesco",
    "Bariloche": "peaceful activerec lodging campsite mountain lake forest snow views hiking skiing camping roadtrip food photography boat budget mid couple family friends kids "
                 "senior quiet relaxing romantic lightwalk active adventure parking verysafe touristfriendly cards restaurants hiddengem week "
                 "cold alpine",
    "Oaxaca": "lodging city historic religious mountain food culture history art festivals shopping budget mid solo couple friends backpacker nomad "
              "lively romantic lightwalk walkable touristfriendly restaurants hiddengem days3 week mild dry unesco",
    "Cusco and Machu Picchu": "lodging historic mountain religious city views landmark hiking history culture photography food budget mid luxury solo "
                              "couple friends group backpacker lively active adventure walkable touristfriendly restaurants popular week cold "
                              "alpine unesco",
    "Sedona": "peaceful activerec overnight lodging campsite desert mountain views park hiking photography wellness spiritual stargazing roadtrip mid luxury couple friends family kids "
              "pets senior quiet relaxing romantic lightwalk active adventure parking verysafe safenight medical wifi cards restaurants clean "
              "popular weekend days3 hot dry",
    "Diani Beach": "overnight showers lodging resort beach beachtime swimming snorkeling diving watersports budget mid luxury couple family friends kids relaxing easy parking "
                   "touristfriendly restaurants popular week tropical hot",
}


def tags_for(name: str) -> list[str] | None:
    raw = TAGS.get(name)
    if raw is None:
        return None
    seen: list[str] = []
    for t in raw.split():
        if t not in ALL_TAGS:
            raise ValueError(f"Unknown tag {t!r} for {name}")
        if t not in seen:
            seen.append(t)
    return seen


def fill(conn, replace: bool = False) -> int:
    """Tag destinations. Returns how many changed."""
    n = 0
    for name in TAGS:
        tags = tags_for(name)
        done = conn.execute(
            "UPDATE destinations SET tags = %s, updated_at = now() WHERE lower(name) = lower(%s)"
            + ("" if replace else " AND cardinality(tags) = 0")
            + " RETURNING id",
            (tags, name),
        ).fetchall()
        n += len(done)
    return n


def main() -> None:
    import psycopg
    from psycopg.rows import dict_row

    from .config import get_settings

    with psycopg.connect(get_settings().database_url, row_factory=dict_row) as conn:
        n = fill(conn, "--replace" in sys.argv)
        conn.commit()
    print(f"Explore tags: {n} destinations tagged ({len(TAGS)} known).")


if __name__ == "__main__":
    main()
