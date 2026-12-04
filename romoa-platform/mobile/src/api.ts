import type {
  Booking,
  BookingDetail,
  CheckKey,
  CodeSent,
  AppNotification,
  Comment,
  DestinationCard,
  DestinationDetail,
  Like,
  LocalInfo,
  MapData,
  Memory,
  MemoryPhoto,
  Mood,
  Need,
  NotifyPrefs,
  Pace,
  Place,
  PlanKind,
  Reviews,
  RoomAvailability,
  SavedItem,
  ServiceCard,
  StayCard,
  StayDetail,
  TokenOut,
  TravellerType,
  Trip,
  TripDetail,
  User,
  Visibility,
} from './types';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields: { field: string; message: string }[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let authToken: string | null = null;
export function setAuthToken(token: string | null): void {
  authToken = token;
}

type Query = Record<string, string | number | string[] | undefined | null>;

function queryString(query?: Query): string {
  if (!query) return '';
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    const values = Array.isArray(value) ? value : [String(value)];
    for (const v of values) parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

async function request<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
  const controller = new AbortController();
  const payload = body !== undefined ? JSON.stringify(body) : undefined;
  // Photos take longer to send than ordinary requests.
  const timer = setTimeout(() => controller.abort(), payload && payload.length > 200_000 ? 90_000 : 15_000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}${queryString(query)}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: payload,
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, 'network', "Can't reach Romoa. Check your internet connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 204) return undefined as T;
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; fields?: { field: string; message: string }[] } } | null)
      ?.error;
    throw new ApiError(res.status, err?.code ?? 'http_error', err?.message ?? 'Something went wrong. Please try again.', err?.fields);
  }
  return data as T;
}

export type ProfileUpdate = Partial<
  Pick<User, 'full_name' | 'phone' | 'needs' | 'interests' | 'budget' | 'business_name' | 'business_kind' | 'city'>
>;

const needsQuery = (needs: Need[] | undefined): Query => (needs && needs.length ? { needs } : {});

export const api = {
  register: (body: { email: string; password: string; full_name: string; account: 'traveller' | 'business' }) =>
    request<TokenOut>('POST', '/auth/register', body),
  login: (email: string, password: string) => request<TokenOut>('POST', '/auth/login', { email, password }),
  me: () => request<User>('GET', '/me'),
  updateMe: (body: ProfileUpdate) => request<User>('PATCH', '/me', body),
  verifyEmail: (code: string) => request<User>('POST', '/auth/verify-email', { code }),
  resendCode: () => request<CodeSent>('POST', '/auth/resend-code'),
  changeEmail: (email: string) => request<User>('POST', '/auth/change-email', { email }),

  destinations: () => request<DestinationCard[]>('GET', '/destinations'),
  destination: (slug: string) => request<DestinationDetail>('GET', `/destinations/${encodeURIComponent(slug)}`),
  services: (slug: string, near?: { lat: number; lng: number } | null) =>
    request<ServiceCard[]>('GET', `/destinations/${encodeURIComponent(slug)}/services`, undefined, { lat: near?.lat, lng: near?.lng }),
  places: (slug: string) => request<Place[]>('GET', `/destinations/${encodeURIComponent(slug)}/places`),
  map: (slug: string, near?: { lat: number; lng: number } | null) =>
    request<MapData>('GET', `/destinations/${encodeURIComponent(slug)}/map`, undefined, { lat: near?.lat, lng: near?.lng }),
  like: (slug: string, on: boolean) =>
    request<{ liked: boolean; like_count: number }>(on ? 'PUT' : 'DELETE', `/destinations/${encodeURIComponent(slug)}/like`),
  saveDestination: (slug: string, on: boolean) =>
    request<{ saved: boolean }>(on ? 'PUT' : 'DELETE', `/destinations/${encodeURIComponent(slug)}/save`),
  comments: (slug: string) => request<Comment[]>('GET', `/destinations/${encodeURIComponent(slug)}/comments`),
  addComment: (slug: string, body: string, traveller_type: TravellerType) =>
    request<Comment>('POST', `/destinations/${encodeURIComponent(slug)}/comments`, { body, traveller_type }),
  rate: (slug: string, rating: number | null) =>
    request<{ rating: number | null; rating_count: number; my_rating: number | null }>(
      rating == null ? 'DELETE' : 'PUT',
      `/destinations/${encodeURIComponent(slug)}/rating`,
      rating == null ? undefined : { rating },
    ),
  saved: () => request<SavedItem[]>('GET', '/me/saved'),
  deleteComment: (id: number) => request<void>('DELETE', `/comments/${id}`),
  helpful: (id: number, on: boolean) =>
    request<{ helpful: boolean; helpful_count: number }>(on ? 'PUT' : 'DELETE', `/comments/${id}/helpful`),
  stays: (slug: string, needs?: Need[]) =>
    request<StayCard[]>('GET', `/destinations/${encodeURIComponent(slug)}/stays`, undefined, needsQuery(needs)),
  nearby: (lat: number, lng: number, km: number, needs?: Need[]) =>
    request<StayCard[]>('GET', '/stays/nearby', undefined, { lat, lng, km, ...needsQuery(needs) }),
  stay: (id: string, needs?: Need[]) =>
    request<StayDetail>('GET', `/stays/${encodeURIComponent(id)}`, undefined, needsQuery(needs)),
  service: (id: string, needs?: Need[]) =>
    request<StayDetail>('GET', `/services/${encodeURIComponent(id)}`, undefined, needsQuery(needs)),
  reviews: (id: string, kind: 'stay' | 'service', type?: TravellerType) =>
    request<Reviews>('GET', `/${kind === 'stay' ? 'stays' : 'services'}/${encodeURIComponent(id)}/reviews`, undefined, {
      type: type || undefined,
    }),
  saveBusiness: (id: string, kind: 'stay' | 'service', on: boolean) =>
    request<{ saved: boolean }>(on ? 'PUT' : 'DELETE', `/${kind === 'stay' ? 'stays' : 'services'}/${encodeURIComponent(id)}/save`),
  availability: (id: string, checkIn: string, checkOut: string) =>
    request<RoomAvailability[]>('GET', `/stays/${encodeURIComponent(id)}/availability`, undefined, {
      check_in: checkIn,
      check_out: checkOut,
    }),

  createBooking: (body: { room_id: string; check_in: string; check_out: string; guests: number; extras: string[] }) =>
    request<BookingDetail>('POST', '/bookings', body),
  bookings: () => request<Booking[]>('GET', '/bookings'),
  booking: (id: string) => request<BookingDetail>('GET', `/bookings/${encodeURIComponent(id)}`),
  payTest: (id: string) => request<BookingDetail>('POST', `/bookings/${encodeURIComponent(id)}/pay-test`),
  cancel: (id: string) => request<BookingDetail>('POST', `/bookings/${encodeURIComponent(id)}/cancel`),

  trips: () => request<Trip[]>('GET', '/trips'),
  trip: (id: string) => request<TripDetail>('GET', `/trips/${encodeURIComponent(id)}`),
  createTrip: (body: {
    destination_slug: string;
    start_date?: string | null;
    end_date?: string | null;
    day_count?: number | null;
    adults: number;
    kids: number;
  }) => request<TripDetail>('POST', '/trips', body),
  updateTrip: (
    id: string,
    body: Partial<{ start_date: string | null; end_date: string | null; day_count: number; adults: number; kids: number; checks: CheckKey[] }>,
  ) => request<TripDetail>('PATCH', `/trips/${encodeURIComponent(id)}`, body),
  deleteTrip: (id: string) => request<void>('DELETE', `/trips/${encodeURIComponent(id)}`),
  addPlanItem: (
    tripId: string,
    body: { day: number; at: string; title: string; note?: string; kind?: PlanKind; business_id?: string | null; place_id?: number | null },
  ) => request<TripDetail>('POST', `/trips/${encodeURIComponent(tripId)}/items`, body),
  updatePlanItem: (
    tripId: string,
    itemId: number,
    body: Partial<{ day: number; at: string; title: string; note: string; done: boolean; memory_note: string }>,
  ) =>
    request<TripDetail>('PATCH', `/trips/${encodeURIComponent(tripId)}/items/${itemId}`, body),
  deletePlanItem: (tripId: string, itemId: number) => request<TripDetail>('DELETE', `/trips/${encodeURIComponent(tripId)}/items/${itemId}`),
  planDay: (tripId: string, day: number, prompt: string, replace = false) =>
    request<TripDetail>('POST', `/trips/${encodeURIComponent(tripId)}/plan-day`, { day, prompt, replace }),
  planTrip: (tripId: string, body: { likes: Like[]; pace: Pace; prompt: string }) =>
    request<TripDetail>('POST', `/trips/${encodeURIComponent(tripId)}/plan-trip`, body),

  local: (slug: string) => request<LocalInfo>('GET', `/destinations/${encodeURIComponent(slug)}/local`),
  reportPrice: (slug: string, body: { item: string; amount: number; currency: string; note?: string }) =>
    request<{ item: string; amount: number; currency: string }>('POST', `/destinations/${encodeURIComponent(slug)}/prices`, body),
  notifications: () => request<AppNotification[]>('GET', '/me/notifications'),
  markRead: (keys: string[]) => request<void>('POST', '/me/notifications/read', { keys }),
  notifySettings: () => request<NotifyPrefs>('GET', '/me/notification-settings'),
  setNotifySettings: (body: NotifyPrefs) => request<NotifyPrefs>('PUT', '/me/notification-settings', body),

  uploadPhoto: (data: string, content_type: 'image/jpeg' | 'image/png' | 'image/webp') =>
    request<MemoryPhoto>('POST', '/photos', { data, content_type }),
  memories: (tripId: string) => request<Memory[]>('GET', `/trips/${encodeURIComponent(tripId)}/memories`),
  saveMemory: (
    tripId: string,
    day: number,
    body: { mood: Mood; story: string; visibility: Visibility; photo_ids: number[]; cover_photo_id: number | null; moment_photos: Record<number, number> },
  ) => request<Memory>('PUT', `/trips/${encodeURIComponent(tripId)}/memories/${day}`, body),
  deleteMemory: (tripId: string, day: number) => request<void>('DELETE', `/trips/${encodeURIComponent(tripId)}/memories/${day}`),
};

/** Full address of a photo the API stores (its url is a path like /media/abc.jpg). */
export const mediaUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${API_URL}${path}`);

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return 'Something went wrong. Please try again.';
}
