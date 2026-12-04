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
  services_cents: number;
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
}

export interface BookingDetail extends Booking {
  extras: { extra_id: string; name: string; price_cents: number }[];
  events: { from_status: BookingStatus | null; to_status: BookingStatus; note: string; at: string }[];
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
