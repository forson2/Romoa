"""Tags Explore can filter and rank by. Keep in step with mobile/src/tags.ts (the app holds the labels)."""

TAG_GROUPS: dict[str, list[str]] = {
    "type": ("beach mountain forest lake waterfall island desert volcano snow gardens views park wildlife campsite historic religious landmark "
             "themepark resort cruise city").split(),
    "do": ("safari hiking camping beachtime swimming snorkeling diving surfing skiing watersports boat photography roadtrip food "
           "culture history art music festivals wellness spiritual shopping stargazing honeymoon").split(),
    "budget": "budget mid luxury premium free".split(),
    "who": "solo couple family friends group business nomad backpacker".split(),
    "family": "kids baby senior pets".split(),
    "vibe": "quiet peaceful relaxing romantic lively nightlife entertainment party".split(),
    "level": "easy lightwalk active activerec adventure".split(),
    "access": "wheelchair stroller walkable transit parking bike".split(),
    "safety": "verysafe touristfriendly safenight medical".split(),
    "comfort": "wifi restaurants shopnearby clean showers lodging cards".split(),
    "crowds": "private secluded hiddengem popular".split(),
    "time": "short day overnight weekend days3 week weeks2".split(),
    "climate": "tropical hot mild cold dry alpine".split(),
    "heritage": ["unesco"],
}
ALL_TAGS: frozenset[str] = frozenset(t for keys in TAG_GROUPS.values() for t in keys)
