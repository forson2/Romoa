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
  stay_count: number;
  /** Stays that meet every one of your needs (null when you have none set). */
  fit_count: number | null;
  recent_bookings: number;
}

export interface DestinationDetail extends Destination {
  emergency: { label: string; number: string }[];
  know: { label: string; value: string }[];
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
