// What Explore can filter and rank by. Each destination has a list of these tag keys (destinations.tags).
// Steps (type, do) filter: a place must match one of the chips picked in each step.
// Preferences (everything in More filters) rank: places that match more of them come first.
// Keep the keys in step with backend/app/tag_catalogue.py.

export interface TagItem {
  key: string;
  label: string;
  emoji: string;
}
export interface TagGroup {
  key: string;
  label: string;
  /** Shown as a main Explore step (filters), or in More filters (ranks). */
  step: boolean;
  items: TagItem[];
}

const g = (key: string, label: string, step: boolean, rows: string): TagGroup => ({
  key,
  label,
  step,
  items: rows
    .split('|')
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => {
      const [k, emoji, ...rest] = r.split(' ');
      return { key: k, emoji, label: rest.join(' ') };
    }),
});

export const TAG_GROUPS: TagGroup[] = [
  g('type', 'What kind of place', true, `beach 🏖️ Beaches|mountain 🏔️ Mountains|forest 🌳 Forests|lake 🏞️ Lakes|waterfall 💦 Waterfalls|
    island 🏝️ Islands|desert 🏜️ Deserts|volcano 🌋 Volcanoes|snow ❄️ Snow destinations|gardens 🌸 Gardens|views 🌅 Scenic views|
    park 🌲 National parks|wildlife 🦁 Wildlife reserves|campsite 🏕️ Camping sites|historic 🏛️ Historical sites|religious ⛪ Religious sites|
    landmark 🌉 Landmarks|themepark 🎡 Theme parks|resort 🏨 Resorts|cruise 🚢 Cruise destinations|city 🏙️ Cities`),
  g('do', 'What you want to do', true, `safari 🦓 Safari|hiking 🥾 Hiking|camping 🏕️ Camping|beachtime 🏖️ Beach time|swimming 🏊 Swimming|
    snorkeling 🤿 Snorkelling|diving 🐠 Diving|surfing 🏄 Surfing|skiing ⛷️ Skiing|watersports 🚤 Water sports|boat ⛵ Boat trips|
    photography 📸 Photography|roadtrip 🚗 Road trips|food 🍴 Food tours|culture 🎭 Culture|history 🏛️ History|art 🎨 Art|music 🎵 Music|
    festivals 🎉 Festivals|wellness 🧘 Wellness & spa|spiritual 🙏 Spiritual|shopping 🛍️ Shopping|stargazing 🌌 Stargazing|honeymoon 💍 Honeymoon`),
  g('budget', 'Budget', false, `budget 💰 Budget friendly|mid 💳 Mid-range|luxury 💎 Luxury|premium 👑 Premium|free 🆓 Free attractions`),
  g('who', 'Travelling as', false, `solo 🧍 Solo|couple ❤️ Couple|family 👨‍👩‍👧 Family|friends 👯 Friends|group 👥 Group|business 💼 Business|nomad 💻 Digital nomad|backpacker 🎒 Backpacker`),
  g('family', 'Family & group needs', false, `kids 🧒 Kid friendly|baby 👶 Baby friendly|senior 👵 Senior friendly|pets 🐕 Pet friendly`),
  g('vibe', 'Atmosphere', false, `quiet 🤫 Quiet & calm|peaceful 🌿 Peaceful retreat|relaxing 😌 Relaxing|romantic 🌹 Romantic|lively 🎉 Lively|nightlife 🌃 Nightlife|entertainment 🎶 Entertainment|party 🎊 Party`),
  g('level', 'Activity level', false, `easy 😌 Relaxation|lightwalk 🚶 Light walking|active 🥾 Hiking & active|activerec 🎯 Active recreation|adventure 🚵 Adventure`),
  g('access', 'Accessibility', false, `wheelchair ♿ Wheelchair accessible|stroller 🚼 Stroller friendly|walkable 🚶 Walkable|transit 🚆 Public transport|
    parking 🅿️ Easy parking|bike 🚲 Bike friendly`),
  g('safety', 'Safety', false, `verysafe 🛡️ Very safe|touristfriendly 👮 Tourist friendly|safenight 🌙 Safe at night|medical 🚑 Medical facilities nearby`),
  g('comfort', 'Comfort & amenities', false, `wifi 📶 Free Wi-Fi|restaurants 🍽️ Restaurants nearby|shopnearby 🛍️ Shopping nearby|clean 🚻 Clean facilities|showers 🚿 Showers|lodging 🏨 Accommodation nearby|cards 💳 Card payments accepted`),
  g('crowds', 'Privacy', false, `private 🔒 Private|secluded 🌄 Secluded|hiddengem 🏝️ Hidden gem|popular 🔥 Popular destination`),
  g('time', 'Time', false, `short ⏳ Short visit|day 🗓️ Full day|overnight 🌙 Overnight|weekend 📅 Weekend getaway|days3 🧳 3–5 days|week 🗺️ 1 week|weeks2 ✈️ 2 weeks or more`),
  g('climate', 'Climate', false, `tropical 🌴 Tropical|hot ☀️ Hot|mild 🌤️ Mild|cold 🧥 Cold|dry 🌵 Dry|alpine 🏔️ Alpine`),
  g('heritage', 'Heritage', false, `unesco 🏛️ UNESCO World Heritage`),
];

export const STEP_GROUPS = TAG_GROUPS.filter((x) => x.step);
export const PREF_GROUPS = TAG_GROUPS.filter((x) => !x.step);
const ITEM = new Map(TAG_GROUPS.flatMap((grp) => grp.items.map((i) => [i.key, { ...i, group: grp.key }] as const)));
export const tagInfo = (key: string) => ITEM.get(key);
export const tagLabel = (key: string) => {
  const t = ITEM.get(key);
  return t ? `${t.emoji} ${t.label}` : key;
};

/** The five families of places, for "What kind of place". Picking a family means any place type inside it. */
export interface TypeFamily {
  key: string;
  label: string;
  emoji: string;
  sub: string;
  types: string[];
}
export const TYPE_FAMILIES: TypeFamily[] = [
  { key: 'nature', label: 'Nature', emoji: '🌿', sub: 'Beaches, mountains, lakes, islands', types: ['beach', 'mountain', 'forest', 'lake', 'waterfall', 'island', 'desert', 'volcano', 'snow', 'gardens', 'views'] },
  { key: 'protected', label: 'Protected areas', emoji: '🏞️', sub: 'Parks, wildlife, camping', types: ['park', 'wildlife', 'campsite'] },
  { key: 'heritage', label: 'Culture & heritage', emoji: '🏛️', sub: 'History, faith, landmarks', types: ['historic', 'religious', 'landmark'] },
  { key: 'fun', label: 'Entertainment', emoji: '🎉', sub: 'Theme parks, resorts, cruises', types: ['themepark', 'resort', 'cruise'] },
  { key: 'urban', label: 'Urban', emoji: '🌆', sub: 'Cities', types: ['city'] },
];
export const familyOf = (type: string) => TYPE_FAMILIES.find((f) => f.types.includes(type));
