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
  g('type', 'What kind of place', true, `beach 🏖️ Beaches|island 🏝️ Islands|mountain 🏔️ Mountains|city 🏙️ Cities|park 🌲 National parks|
    wildlife 🦁 Wildlife|lake 🏞️ Lakes|waterfall 💦 Waterfalls|desert 🏜️ Deserts|volcano 🌋 Volcanoes|forest 🌳 Forests|snow ❄️ Snow|
    historic 🏛️ Historic sites|religious ⛪ Religious sites|landmark 🌉 Landmarks|resort 🏨 Resorts|gardens 🌸 Gardens|views 🌅 Scenic views`),
  g('do', 'What you want to do', true, `safari 🦓 Safari|hiking 🥾 Hiking|camping 🏕️ Camping|beachtime 🏖️ Beach time|swimming 🏊 Swimming|
    snorkeling 🤿 Snorkelling|diving 🐠 Diving|surfing 🏄 Surfing|skiing ⛷️ Skiing|watersports 🚤 Water sports|boat ⛵ Boat trips|
    photography 📸 Photography|roadtrip 🚗 Road trips|food 🍴 Food tours|culture 🎭 Culture|history 🏛️ History|art 🎨 Art|music 🎵 Music|
    festivals 🎉 Festivals|wellness 🧘 Wellness & spa|spiritual 🙏 Spiritual|shopping 🛍️ Shopping|stargazing 🌌 Stargazing|honeymoon 💍 Honeymoon`),
  g('budget', 'Budget', false, `budget 💰 Budget friendly|mid 💳 Mid-range|luxury 💎 Luxury|free 🆓 Free things to do`),
  g('who', 'Travelling as', false, `solo 🧍 Solo|couple ❤️ Couple|family 👨‍👩‍👧 Family|friends 👯 Friends|group 👥 Group|business 💼 Business|nomad 💻 Digital nomad|backpacker 🎒 Backpacker`),
  g('family', 'Family needs', false, `kids 🧒 Kid friendly|baby 👶 Baby friendly|senior 👵 Senior friendly|pets 🐕 Pet friendly`),
  g('vibe', 'Atmosphere', false, `quiet 🤫 Quiet & calm|relaxing 😌 Relaxing|romantic 🌹 Romantic|lively 🎶 Lively|nightlife 🌃 Nightlife|party 🎊 Party`),
  g('level', 'Activity level', false, `easy 🛋️ Take it easy|lightwalk 🚶 Light walking|active 🚴 Active|adventure 🧗 Adventure`),
  g('access', 'Getting around', false, `wheelchair ♿ Wheelchair accessible|stroller 🚼 Stroller friendly|walkable 🚶 Walkable|transit 🚆 Public transport|
    parking 🅿️ Easy parking|bike 🚲 Bike friendly`),
  g('safety', 'Safety', false, `verysafe 🛡️ Very safe|safenight 🌙 Safe at night|medical 🚑 Good hospitals nearby|touristfriendly 👮 Tourist friendly`),
  g('comfort', 'Comfort', false, `wifi 📶 Good Wi-Fi|cards 💳 Cards accepted|restaurants 🍽️ Lots of restaurants|clean 🚻 Clean facilities`),
  g('crowds', 'Crowds', false, `secluded 🌄 Secluded|hiddengem 💎 Hidden gem|popular 🔥 Popular`),
  g('time', 'Trip length', false, `short ⏳ Short visit|day 🗓️ Full day|weekend 📅 Weekend|days3 🧳 3–5 days|week 🗺️ 1 week|weeks2 ✈️ 2 weeks or more`),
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
