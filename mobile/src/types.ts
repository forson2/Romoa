// Shapes returned by the Romoa API (see backend/app/schemas.py).

export type Need = 'kids' | 'halal' | 'stepfree' | 'solo' | 'quiet' | 'vegan' | 'gluten' | 'pets' | 'photo';
export type Interest = 'beach' | 'nature' | 'adventure' | 'culture' | 'night' | 'spa';
export type Budget = 'low' | 'mid' | 'high';
export type BusinessKind =
  | 'hotel'
  | 'guesthouse'
  | 'lodge'
  | 'villa'
  | 'apartment'
  | 'spa'
  | 'beauty'
  | 'photographer'
  | 'guide'
  | 'driver'
  | 'chef';
export type Role = 'traveller' | 'business' | 'admin';
export type BookingStatus =
  | 'pending_payment'
  | 'held'
  | 'checked_in'
  | 'completed'
  | 'cancelled'
  | 'refunded'
  | 'expired';
export type CancelPolicy = 'free_3_days' | 'free_7_days' | 'non_refundable';

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: Role;
  needs: Need[];
  email_verified: boolean;
  interests: Interest[];
  budget: Budget | null;
  business_name: string | null;
  business_kind: BusinessKind | null;
  city: string | null;
  /** Admins only: owners can also change the booking fee. */
  admin_level?: 'owner' | 'support' | null;
  created_at: string;
  /** Settings: currency = also show prices converted to it. */
  prefs?: { currency?: string | null };
  /** Up to 5 people to text in an emergency or to say "I arrived safely". */
  safety_contacts?: SafetyContact[];
}

export type RomoaAudience = 'travellers' | 'businesses' | 'everyone';

/** A message from Romoa, as the person who got it sees it. */
export interface RomoaMessage {
  id: number;
  audience: RomoaAudience;
  title: string;
  body: string;
  sent_at: string;
  read: boolean;
}

export interface RomoaMessageAdmin {
  id: number;
  audience: RomoaAudience;
  title: string;
  body: string;
  sent_at: string;
  withdrawn_at: string | null;
  sent_by: string | null;
  reach: number;
  reads: number;
}

export interface SafetyContact {
  name: string;
  phone: string;
}

export interface CodeSent {
  email: string;
  resend_after_seconds: number;
}

export interface TokenOut {
  access_token: string;
  token_type: 'bearer';
  user: User;
  /** Admins: the token only lets them type the code we emailed (then the real token comes back). */
  needs_code?: boolean;
  resend_after_seconds?: number | null;
}

export interface Destination {
  slug: string;
  name: string;
  country: string;
  city: string;
  summary: string;
  lat: number;
  lng: number;
  interests: Interest[];
}

/** A destination in the Home / Explore lists, in trending order. */
export interface DestinationCard extends Destination {
  tagline: string;
  best_months: string;
  stay_count: number;
  /** Stays that meet every one of your needs (null when you have none set). */
  fit_count: number | null;
  recent_bookings: number;
  from_price_cents: number | null;
  currency: string | null;
  /** Needs that at least one stay here supports. */
  needs_available: Need[];
  like_count: number;
  comment_count: number;
  liked: boolean;
  saved: boolean;
  /** Average traveller rating, 1-5. */
  rating: number | null;
  rating_count: number;
  my_rating: number | null;
  /** "soon": travellers can look and ask to be told when it opens, but not plan trips or book yet. */
  status?: 'soon' | 'live';
  opens_on?: string | null;
  region?: string;
  cover_url?: string | null;
  followed?: boolean;
  follow_count?: number;
  /** Great months to go (1-12) and months to skip. */
  months?: number[];
  avoid_months?: number[];
  /** A day's spending per person, not counting the stay, in local_currency. */
  day_cost?: Partial<DayCost>;
  local_currency?: string | null;
  /** Explore tags (src/tags.ts). */
  tags?: string[];
}

export interface DayCost {
  budget: number;
  mid: number;
  comfort: number;
}

export interface DestPhoto {
  id: number;
  url: string;
  caption: string;
  credit: string;
  position: number;
}

export type AlertKind = 'safety' | 'weather' | 'info';

export interface ActiveAlert {
  id: number;
  kind: AlertKind;
  body: string;
  destination: string;
  destination_slug: string;
  created_at: string;
}

export interface DestinationDetail extends DestinationCard {
  emergency: { label: string; number: string }[];
  know: { label: string; value: string }[];
  photos?: DestPhoto[];
  good_for?: string[];
  safety?: 'normal' | 'care' | 'avoid';
  alert?: ActiveAlert | null;
}

export type TravellerType = '' | 'family' | 'halal' | 'solo' | 'couple' | 'friends' | 'access';

export interface ServiceCard {
  id: string;
  name: string;
  kind: BusinessKind;
  tagline: string;
  about: string;
  address: string;
  lat: number;
  lng: number;
  currency: string;
  from_price_cents: number;
  duration_label: string;
  cancellation: CancelPolicy;
  fit: number | null;
  needs_verified: boolean;
  photo_url: string | null;
  distance_km: number | null;
  rating: number | null;
  review_count: number;
  destination_slug: string | null;
}

export type PlaceKind = 'photo' | 'quiet' | 'todo';

export interface Place {
  id: number;
  kind: PlaceKind;
  tag: string;
  name: string;
  note: string;
  best_time: string;
  lat: number;
  lng: number;
  distance_km: number | null;
  photo_url: string; // an example shot, for photo spots; '' when none
  photo_credit?: string; // who took it, shown with the photo
}

export interface MapData {
  destination: Destination;
  stays: StayCard[];
  services: ServiceCard[];
  places: Place[];
}

export interface Review {
  id: number;
  author_name: string;
  traveller_type: TravellerType;
  rating: number;
  body: string;
  created_at: string;
}

export interface Reviews {
  rating: number | null;
  count: number;
  items: Review[];
}

export interface Comment {
  id: number;
  author_name: string;
  traveller_type: TravellerType;
  body: string;
  created_at: string;
  helpful_count: number;
  helpful: boolean;
  mine: boolean;
}

export type PlanKind = 'own' | 'stay' | 'service' | 'photo' | 'quiet' | 'todo';
export type CheckKey = 'paid' | 'guide' | 'contact' | 'invite' | 'pack' | 'offline' | 'taxi';

export interface PlanItem {
  id: number;
  day: number;
  at: string;
  title: string;
  note: string;
  kind: PlanKind;
  business_id: string | null;
  place_id: number | null;
  cost_cents: number;
  /** The amount is Romoa's estimate (a meal, a service's "from" price), not one you typed. */
  cost_estimated?: boolean;
  done: boolean;
  memory_note: string;
  /** Added by "Plan for me" rather than by you. */
  suggested: boolean;
  lat: number | null;
  lng: number | null;
}

export interface Trip {
  id: string;
  destination: { slug: string; name: string; country: string; lat: number; lng: number };
  start_date: string | null;
  end_date: string | null;
  day_count: number;
  adults: number;
  kids: number;
  checks: CheckKey[];
  item_count: number;
  created_at: string;
  memory_saved_at?: string | null;
}

export interface TripDetail extends Trip {
  items: PlanItem[];
  bookings: Booking[];
  currency: string;
  stay_cents: number;
  /** Everything in the day plans: services, activities, meals. */
  services_cents: number;
  /** No stay booked yet: a typical stay here for these nights. */
  stay_estimate_cents?: number;
  /** Flights, transport, shopping: what you added yourself. */
  other_cents?: number;
  total_cents?: number;
  /** Part of the total is Romoa's estimate. */
  estimated?: boolean;
}

export interface StayCard {
  id: string;
  name: string;
  kind: string;
  address: string;
  lat: number;
  lng: number;
  currency: string;
  from_price_cents: number;
  fit: number | null;
  needs_verified: boolean;
  photo_url: string | null;
  distance_km: number | null;
  needs_supported: Need[];
  rating: number | null;
  review_count: number;
  destination_slug: string | null;
}

export interface Room {
  id: string;
  name: string;
  description: string;
  sleeps: number;
  units: number;
  price_cents: number;
  is_active: boolean;
  photos?: string[];
  amenities?: RoomAmenity[];
  needs?: Need[];
}

export type RoomAmenity = 'wifi' | 'ac' | 'cot' | 'kitchen' | 'balcony' | 'tv' | 'desk' | 'bath';

export interface Extra {
  id: string;
  name: string;
  price_cents: number;
  is_active: boolean;
}

export interface StayDetail {
  id: string;
  name: string;
  kind: string;
  about: string;
  address: string;
  lat: number | null;
  lng: number | null;
  destination_slug: string | null;
  status: string;
  currency: string;
  needs_supported: Need[];
  needs_verified: boolean;
  check_in_time: string;
  check_out_time: string;
  cancellation: CancelPolicy;
  photos: { id: number; url: string; position: number }[];
  rooms: Room[];
  extras: Extra[];
  fit: number | null;
  fit_items: { need: Need; met: boolean }[];
  tagline: string;
  duration_label: string;
  rating: number | null;
  review_count: number;
  saved: boolean;
  min_nights?: number;
  weekend_pct?: number;
  season_pct?: number;
  paused?: boolean;
  phone?: string;
  logo_url?: string | null;
  amenities?: Amenity[];
  languages?: string[];
  directions?: string;
  open_24h?: boolean;
  hours?: HoursSlot[];
  whatsapp?: boolean;
  rules?: Partial<Record<RuleKey, boolean>>;
  answer_hours?: number | null;
  deals?: DealTag[];
  updates?: StayUpdate[];
}

export type Amenity =
  | 'wifi'
  | 'pool'
  | 'breakfast'
  | 'halal_breakfast'
  | 'airport'
  | 'beach'
  | 'parking'
  | 'prayer'
  | 'kids'
  | 'ac'
  | 'gym'
  | 'spa'
  | 'restaurant'
  | 'kitchen'
  | 'laundry'
  | 'garden';
export type RuleKey = 'smoking' | 'parties' | 'pets';
export interface HoursSlot {
  days: string;
  opens: string;
  closes: string;
}

export interface RoomAvailability {
  room_id: string;
  name: string;
  sleeps: number;
  free: number;
  nights: number;
  price_cents: number;
  /** Price of the nights after any deal. */
  stay_cents: number;
  /** Price of the nights before the deal. */
  full_cents: number;
  deal_label: string;
  fully_booked: boolean;
}

export interface Booking {
  id: string;
  ref: string;
  status: BookingStatus;
  business_id: string;
  business_name: string;
  room_id: string;
  room_name: string;
  check_in: string;
  check_out: string;
  nights: number;
  guests: number;
  currency: string;
  room_price_cents: number;
  extras_cents: number;
  total_cents: number;
  refund_cents: number;
  fee_cents: number;
  payout_cents: number;
  expires_at: string | null;
  created_at: string;
  /** When the business said yes. Null while a paid booking waits for an answer. */
  accepted_at?: string | null;
  answer_by?: string | null;
  decline_reason?: string;
  no_show?: boolean;
}

export interface BookingDetail extends Booking {
  extras: { extra_id: string; name: string; price_cents: number }[];
  events: { from_status: BookingStatus | null; to_status: BookingStatus; note: string; at: string }[];
  /** Show it at arrival. Only the guest sees it. */
  checkin_code?: string | null;
  unread?: number;
  /** Shared once the booking is confirmed. */
  business_phone?: string | null;
  business_whatsapp?: boolean;
}

export interface SavedItem {
  kind: 'destination' | 'stay' | 'service';
  /** Destination slug, or the stay's / service's id. */
  id: string;
  name: string;
  sub: string;
  rating: number | null;
  destination_slug: string | null;
  business_kind: BusinessKind | null;
  photo_url?: string;
  /** Cheapest room a night, or the service's price. */
  from_price_cents?: number | null;
  currency?: string;
}

export type Mood = '' | 'amazing' | 'happy' | 'calm' | 'tired' | 'mixed';
export type Visibility = 'me' | 'trip' | 'tip';

export interface MemoryPhoto {
  id: number;
  /** A path on the API server, e.g. /media/abc.jpg */
  url: string;
  plan_item_id: number | null;
  is_cover: boolean;
}

export interface Memory {
  id: number;
  trip_id: string;
  day: number;
  mood: Mood;
  story: string;
  visibility: Visibility;
  photos: MemoryPhoto[];
  created_at: string;
  updated_at: string;
}

export interface PriceRow {
  item: string;
  note: string;
  low: number;
  high: number;
}

export interface LocalInfo {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  currency: string;
  /** US dollars for 1 unit of the local currency (approximate). */
  usd_rate: number;
  utc_offset: number;
  prices: { icon: string; title: string; rows: PriceRow[] }[];
  essentials: { icon: string; tag: string; title: string; body: string }[];
  customs: { icon: string; tag: string; title: string; body: string }[];
  hours: { what: string; when: string }[];
  recent_reports: { item: string; amount: number; currency: string; note: string; created_at: string }[];
}

export type NotificationKind = 'pay' | 'trip' | 'memory' | 'social' | 'rate' | 'weather' | 'alert' | 'news' | 'help' | 'message' | 'booking' | 'business' | 'romoa';

export interface AppNotification {
  key: string;
  kind: NotificationKind;
  icon: string;
  title: string;
  body: string;
  action: string;
  /** Screen to open, e.g. /booking/<id> */
  link: string;
  at: string;
  unread: boolean;
}

export interface NotifyPrefs {
  trip: boolean;
  pay: boolean;
  weather: boolean;
  social: boolean;
}

export type Like = 'beach' | 'culture' | 'food' | 'spa' | 'adventure' | 'photo' | 'shopping';
export type Pace = 'relaxed' | 'balanced' | 'full';


// ---------- business side ----------
export interface BusinessMe {
  is_owner: boolean;
  owner_name: string;
  business_name: string;
  listings: number;
}

export interface Listing {
  id: string;
  kind: BusinessKind;
  name: string;
  status: 'draft' | 'pending_review' | 'verified' | 'suspended';
  /** What Romoa asked them to fix, when the listing was sent back. */
  review_note?: string;
  destination_slug: string | null;
  needs_verified: boolean;
  created_at: string;
  paused: boolean;
  cover: string | null;
  bookings_month: number;
}

export interface GuestBooking extends Booking {
  guest_name: string;
  guest_phone: string | null;
  guest_needs: Need[];
  listing_kind: BusinessKind | null;
  unread: number;
  last_message: string;
  last_message_at: string | null;
  /** The guest reported a problem with this booking. */
  dispute_status?: 'open' | 'answered' | 'decided' | 'withdrawn' | null;
  extras?: { name: string; price_cents: number }[];
  check_in_time?: string | null;
  check_out_time?: string | null;
  /** Stays this guest finished with Romoa. */
  guest_trips?: number;
  guest_verified?: boolean;
}

export interface ChatMessage {
  id: number;
  from_guest: boolean;
  mine: boolean;
  body: string;
  lang: string;
  created_at: string;
}

export type ConversationTag = 'booked' | 'question' | 'stayed';

/** A business's view of a chat with one traveller. */
export interface Thread {
  conversation_id: string;
  guest_name: string;
  listing_name: string;
  context: string;
  tag: ConversationTag;
  booking_id: string | null;
  last_message: string;
  last_from_guest: boolean;
  last_at: string;
  unread: number;
}

/** A traveller's chat with one place. */
export interface Conversation {
  id: string;
  business_id: string;
  business_name: string;
  business_kind: BusinessKind;
  logo_url: string | null;
  cover: string | null;
  destination_name: string;
  tag: ConversationTag;
  context: string;
  booking_id: string | null;
  last_message: string;
  last_mine: boolean;
  last_at: string;
  unread: number;
  muted: boolean;
  rating: number | null;
  from_cents: number | null;
  currency: string;
  answer_hours: number | null;
}

export interface BizReview {
  id: number;
  author_name: string;
  traveller_type: string;
  rating: number;
  body: string;
  created_at: string;
  reply: string;
  listing_name: string;
}

export interface TodayRow {
  booking_id: string;
  kind: 'in' | 'out';
  at: string;
  guest_name: string;
  room_name: string;
  listing_name: string;
  guests: number;
  status: BookingStatus;
  total_cents: number;
  currency: string;
}

export interface Dashboard {
  tonight?: { rooms: number; booked: number; arriving: number; leaving: number; earned_today_cents: number };
  stats: {
    bookings_month: number;
    earned_month_cents: number;
    currency: string;
    rating: number | null;
    review_count: number;
    answer_rate: number | null;
    answer_hours: number | null;
  };
  fit_needs: { need: Need; travellers: number }[];
  tip_need: { need: Need; travellers: number } | null;
  requests: GuestBooking[];
  today: TodayRow[];
  latest_review: BizReview | null;
  reviews_waiting: number;
}

export interface Payout {
  method: 'bank' | 'paypal' | 'card' | 'mobile' | null;
  masked: string;
}

export interface Earnings {
  currency: string;
  ready_cents: number;
  next_payout: string | null;
  waiting_cents: number;
  waiting_count: number;
  month_label: string;
  month_bookings: number;
  month_gross_cents: number;
  month_refund_cents: number;
  month_refunds: { guest_name: string; room_name: string; check_in: string; check_out: string; cents: number; why: string }[];
  month_fee_cents: number;
  month_earn_cents: number;
  fee_percent: number;
  months: { label: string; cents: number }[];
  weeks: { label: string; cents: number }[];
  payouts: { date: string; cents: number; sent: boolean }[];
  payout: Payout;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  is_owner: boolean;
}

// ---------- admin ----------
export type ListingStatus = 'draft' | 'pending_review' | 'verified' | 'suspended';
export type AdminRange = 'today' | 'week' | 'month';
export type AdminBizTab = 'waiting' | 'live' | 'suspended';
export type ReportOutcome = 'dismiss' | 'warn' | 'suspend';

export interface AdminOverview {
  todo: {
    waiting: number;
    oldest_wait_hours: number | null;
    reports: number;
    report_note: string | null;
    payouts_cents: number;
    payouts_count: number;
    payday: string;
  };
  stats: { bookings: number; bookings_prev: number; paid_cents: number; fee_cents: number; travellers: number; businesses: number };
  bars: { label: string; n: number }[];
  places: { name: string; n: number }[];
  activity: AdminActivity[];
  fee_percent: number;
}

export interface AdminActivity {
  who: string;
  mine: boolean;
  text: string;
  at: string;
}

export interface AdminBizRow {
  id: string;
  name: string;
  kind: BusinessKind;
  city: string | null;
  owner_name: string;
  owner_email: string;
  status: ListingStatus;
  submitted_at: string | null;
  verified_at: string | null;
  waiting_hours: number | null;
  photo_count: number;
  reports: number;
  bookings: number;
}

export interface AdminBizDetail extends AdminBizRow {
  about: string;
  address: string;
  phone: string;
  needs_supported: Need[];
  needs_verified: boolean;
  review_note: string;
  photos: string[];
  docs: { kind: 'reg' | 'id' | 'tax'; url: string; uploaded_at: string }[];
  payout_set: boolean;
}

export interface AdminReport {
  id: number;
  reason: string;
  created_at: string;
  by_guest: boolean;
  reporter: string;
  target: string;
  target_kind: 'business' | 'traveller';
  business_id: string | null;
  lines: { who: string; from_guest: boolean; body: string; at: string }[];
  history: string;
  outcome: ReportOutcome | null;
  resolved_at: string | null;
  resolved_by: string | null;
}

export interface AdminBookingRow {
  id: string;
  ref: string;
  guest: string;
  place: string;
  check_in: string;
  check_out: string;
  total_cents: number;
  refund_cents: number;
  currency: string;
  status: BookingStatus;
}

export interface AdminBookingDetail extends AdminBookingRow {
  guest_email: string;
  place_id: string;
  fee_cents: number;
  payout_cents: number;
  paid_with: string | null;
  events: { text: string; at: string }[];
  can_refund: boolean;
  refundable_cents: number;
}

export interface AdminPayouts {
  payday: string;
  due_cents: number;
  /** cents: US cents (to add up). local: what the place gets in its own money, like "KES 45,000". */
  items: { owner_id: string; name: string; to: string; cents: number; local?: string; payday: string; sent: boolean; sent_at: string | null }[];
  test_mode: boolean;
}

export interface AdminPerson {
  id: string;
  name: string;
  email: string;
  level: 'owner' | 'support';
  last_seen_at: string | null;
  me: boolean;
  active: boolean;
}

// ---------- disputes, help ----------
export type DisputeReason = 'not_as_shown' | 'dirty' | 'unsafe' | 'closed' | 'charged_more' | 'other';
export type DisputeOutcome = 'guest' | 'split' | 'place' | 'custom';
export type DisputeStatus = 'open' | 'answered' | 'decided' | 'withdrawn';

export interface Dispute {
  id: number;
  status: DisputeStatus;
  reason: DisputeReason;
  ask: 'full' | 'part';
  ask_cents: number | null;
  guest_text: string;
  guest_photos: string[];
  place_text: string;
  place_offer_cents: number | null;
  place_photos: string[];
  outcome: DisputeOutcome | null;
  refund_cents: number;
  decision_note: string;
  currency: string;
  total_cents: number;
  created_at: string;
  answered_at: string | null;
  decided_at: string | null;
}

export type HelpKind = 'booking' | 'payment' | 'account' | 'listing' | 'other';

export interface HelpMsg {
  id: number;
  who: string;
  from_staff: boolean;
  mine: boolean;
  body: string;
  at: string;
}

export interface HelpTicket {
  id: number;
  kind: HelpKind;
  subject: string;
  booking_ref: string;
  status: 'open' | 'solved';
  created_at: string;
  last_at: string;
  last_from_staff: boolean;
  messages: HelpMsg[];
  mode: HelpMode;
  topic: string;
  wants: string;
  urgent: boolean;
  photos: string[];
}

export type HelpMode = 'question' | 'complaint';

// ---------- admin tools ----------
export interface AdminToday {
  holding_cents: number;
  holding_count: number;
  payday: string;
  fee_cents: number;
  on_hold_cents: number;
  to_places_pct: number;
  disputes: number;
  disputes_held_cents: number;
  top_dispute: { id: number; title: string; quote: string; both_answered: boolean } | null;
  reports: number;
  report_age: string | null;
  waiting: number;
  oldest_wait_hours: number | null;
  help_open: number;
  first_reply_minutes: number | null;
  travellers: number;
  destinations: number;
  drafts: number;
  flagged: number;
  last_alert: string | null;
  health_average: number | null;
  health_low: { id: string; name: string; score: number }[];
}

export interface AdminMoney {
  holding_cents: number;
  holding_count: number;
  to_places_cents: number;
  fee_cents: number;
  on_hold_cents: number;
  on_hold_count: number;
  fee_percent: number;
  places: { business_id: string; name: string; bookings: number; held_cents: number; fee_cents: number; gets_cents: number; when: string; flag: 'ok' | 'hold' | 'details' }[];
  upcoming: { payday: string; cents: number }[];
  months: { label: string; cents: number }[];
  payouts: AdminPayouts;
  test_mode: boolean;
}

export interface AdminDisputeRow {
  id: number;
  booking_id: string;
  ref: string;
  guest: string;
  place: string;
  reason: DisputeReason;
  status: DisputeStatus;
  held_cents: number;
  currency?: string;
  ask: 'full' | 'part';
  ask_cents: number | null;
  outcome: DisputeOutcome | null;
  refund_cents: number;
  created_at: string;
  decided_at: string | null;
}

export interface AdminLine {
  who: string;
  from_guest: boolean;
  body: string;
  at: string;
}

export interface AdminDisputeDetail extends AdminDisputeRow {
  business_id: string;
  check_in: string;
  check_out: string;
  currency: string;
  total_cents: number;
  fee_cents: number;
  payout_cents: number;
  room_name: string;
  room_price_cents: number;
  guest_note: string;
  place_note: string;
  guest_text: string;
  guest_photos: string[];
  place_text: string;
  place_offer_cents: number | null;
  place_photos: string[];
  payer: 'place' | 'romoa' | null;
  decision_note: string;
  decided_by: string | null;
  fee_percent: number;
  lines: AdminLine[];
  events: { text: string; at: string }[];
}

export interface AdminHelpRow {
  id: number;
  kind: HelpKind;
  subject: string;
  name: string;
  who: 'Traveller' | 'Business';
  booking_ref: string;
  status: 'open' | 'solved';
  created_at: string;
  last_at: string;
  waiting: boolean;
  assigned_to_me: boolean;
  assigned_name: string | null;
  preview: string;
  mode: HelpMode;
  topic: string;
  wants: string;
  urgent: boolean;
  photos: string[];
  about: string;
  phone: string;
}

export interface AdminHelpDetail extends AdminHelpRow {
  user_id: string;
  email: string;
  messages: HelpMsg[];
}

export interface AdminHelpList {
  open: number;
  complaints: number;
  urgent: number;
  mine: number;
  solved_today: number;
  first_reply_minutes: number | null;
  items: AdminHelpRow[];
}

export type PeopleTab = 'travellers' | 'business' | 'flagged';

export interface AdminPersonRow {
  id: string;
  name: string;
  email: string;
  role: 'traveller' | 'business' | 'admin';
  business_name: string | null;
  city: string | null;
  created_at: string;
  suspended: boolean;
  warned: boolean;
  reports: number;
  bookings: number;
}

export interface AdminPersonDetail extends AdminPersonRow {
  phone: string | null;
  email_verified: boolean;
  warning: string;
  warned_at: string | null;
  suspended_at: string | null;
  trips: number;
  places: number;
  refunds: number;
  disputes: number;
  signals: { text: string; tone: 'green' | 'amber' | 'red' }[];
}

export interface AdminHealthPart {
  label: string;
  weight: number;
  score: number;
  note: string;
}

export interface AdminHealthRow {
  id: string;
  name: string;
  kind: BusinessKind;
  city: string | null;
  status: 'draft' | 'pending_review' | 'verified' | 'suspended';
  score: number;
  why: string;
  tip: string;
  parts: AdminHealthPart[];
  warned_at: string | null;
}

export interface AdminHealth {
  average: number | null;
  live: number;
  bands: { label: string; n: number }[];
  items: AdminHealthRow[];
}

export interface AlertReach {
  now: number;
  soon: number;
  biz: number;
}

export interface AlertOut {
  id: number;
  destination: string;
  kind: AlertKind;
  body: string;
  reach: number;
  read_pct: number | null;
  created_at: string;
  sent_by: string | null;
}

export interface AdminAnalytics {
  heads: { label: string; value: string; note: string }[];
  signups: { label: string; travellers: number; businesses: number }[];
  funnel: { label: string; n: number }[];
  needs: { label: string; n: number }[];
  travellers_with_needs: number;
  destinations: { label: string; n: number }[];
  saved: { label: string; n: number }[];
  repeat_pct: number | null;
  cancel_pct: number | null;
}

export type DestStatus = 'draft' | 'soon' | 'live';
export type GoodFor = 'families' | 'couples' | 'solo_women' | 'friends' | 'older' | 'stepfree';

export interface PriceRowIn {
  item: string;
  note: string;
  low: number;
  high: number;
}

export interface PriceGroupIn {
  icon: string;
  title: string;
  rows: PriceRowIn[];
}

export interface AdminSpot {
  id?: number | null;
  kind: 'todo' | 'photo';
  tag: string;
  name: string;
  note: string;
  best_time: string;
  photo_url: string; // required for photo spots
  lat?: number | null; // its own pin; empty = the destination's pin
  lng?: number | null;
}

export interface AdminDestIn {
  name: string;
  country: string;
  region: string;
  opens_on: string | null;
  tagline: string;
  summary: string;
  interests: Interest[];
  good_for: GoodFor[];
  months: number[];
  /** Months to skip: rains, heat or closed season. */
  avoid_months?: number[];
  /** A day's spending per person, not counting the stay, in the destination's own money. */
  day_cost?: Partial<DayCost> | null;
  /** Explore tags (src/tags.ts). Leave out to keep the saved ones. */
  tags?: string[] | null;
  lat: number | null;
  lng: number | null;
  weather: string;
  plugs: string;
  currency: string;
  per_usd: number | null;
  pay_with: string;
  language: string;
  hello: string;
  getting_there: string;
  entry: string;
  safety: 'normal' | 'care' | 'avoid';
  prices: PriceGroupIn[];
  emergency: { label: string; number: string }[];
  spots: AdminSpot[];
}

export interface AdminDestRow {
  slug: string;
  name: string;
  country: string;
  status: DestStatus;
  opens_on: string | null;
  cover_url: string | null;
  places: number;
  photo_count: number;
  followers: number;
}

export interface AdminDestDetail extends AdminDestIn {
  slug: string;
  status: DestStatus;
  photos: DestPhoto[];
  places: number;
  followers: number;
  interested: number;
  shown_at: string | null;
  live_at: string | null;
  announced_at: string | null;
  checks: { key: string; label: string; done: boolean; optional: boolean; step: number }[];
}

// ---------- business tools: calendar, deals, updates, views, money ----------
export type DealKind = 'long_stay' | 'early_bird' | 'last_minute';
export type UpdateKind = 'news' | 'event' | 'offer' | 'closed' | 'full';

export interface DealTag {
  kind: DealKind;
  pct: number;
  rule: number;
  label: string;
}

export interface StayUpdate {
  id: number;
  kind: UpdateKind;
  body: string;
  full_from: string | null;
  full_to: string | null;
  next_free: string | null;
  show_until?: string | null;
  created_at: string;
}

export interface CalendarDay {
  day: string;
  state: 'booked' | 'closed' | 'place_closed' | 'full' | 'empty' | 'past';
  price_cents: number;
  guest_name: string;
  booking_id: string | null;
  first: boolean;
  nights: number;
  check_in: string | null;
  check_out: string | null;
  needs: Need[];
}

export interface Pricing {
  weekend_pct: number;
  season_pct: number;
  season_from: string;
  season_to: string;
}

export interface CalendarData {
  listing_id: string;
  currency: string;
  rooms: { id: string; name: string; price_cents: number }[];
  room_id: string | null;
  month: string;
  days: CalendarDay[];
  booked: number;
  empty: number;
  closed: number;
  pricing: Pricing;
}

export interface Deal {
  kind: DealKind;
  is_on: boolean;
  pct: number;
  rule: number;
  label: string;
  used: number;
}

export interface BizUpdate {
  id: number;
  kind: UpdateKind;
  body: string;
  full_from: string | null;
  full_to: string | null;
  show_until: string;
  notify: boolean;
  seen: number;
  live: boolean;
  created_at: string;
}

export type ViewSource = 'search' | 'explore' | 'map' | 'fit' | 'other';

export interface Insights {
  listing_id: string;
  period: 'this' | 'last';
  label: string;
  funnel: { seen: number; opened: number; saved: number; booked: number };
  change_pct: number | null;
  days: { day: string; opened: number }[];
  sources: { source: ViewSource; pct: number }[];
  peers: number;
  area: string;
  compare: { key: string; label: string; you: string; area: string; you_pos: number; area_pos: number; verdict: 'better' | 'behind' | 'same' | 'value' }[];
  tips: { key: string; title: string; why: string }[];
}

export interface MoneyRow {
  ref: string;
  guest_name: string;
  what: string;
  state: 'held' | 'hold' | 'ready' | 'paid';
  paid_cents: number;
  fee_cents: number;
  you_cents: number;
  release_on: string | null;
  note: string;
}

export interface MoneyData {
  currency: string;
  month_label: string;
  month_earn_cents: number;
  month_bookings: number;
  fee_percent: number;
  pots: { key: 'held' | 'ready' | 'paid'; cents: number; count: number }[];
  rows: MoneyRow[];
  next_payout: string | null;
  payout: Payout;
}
