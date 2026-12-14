// Shapes returned by the Romoa API (see backend/app/schemas.py).

export type Need = 'kids' | 'halal' | 'stepfree' | 'solo' | 'quiet' | 'vegan' | 'gluten' | 'pets' | 'photo';
export type Interest = 'beach' | 'nature' | 'adventure' | 'culture' | 'night' | 'spa';
export type Budget = 'low' | 'mid' | 'high';
export type BusinessKind =
  | 'hotel'
  | 'guesthouse'
  | 'lodge'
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
}

export interface DestinationDetail extends DestinationCard {
  emergency: { label: string; number: string }[];
  know: { label: string; value: string }[];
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
export type CheckKey = 'paid' | 'guide' | 'contact' | 'invite' | 'pack' | 'offline';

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
}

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
  stay_cents: number;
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

export type NotificationKind = 'pay' | 'trip' | 'memory' | 'social' | 'rate' | 'weather';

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
  method: 'mpesa' | 'bank' | null;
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
  items: { owner_id: string; name: string; to: string; cents: number; payday: string; sent: boolean; sent_at: string | null }[];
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
