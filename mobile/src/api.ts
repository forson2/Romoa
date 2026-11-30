import type {
  Booking,
  BookingDetail,
  CodeSent,
  DestinationCard,
  Destination,
  DestinationDetail,
  Need,
  RoomAvailability,
  StayCard,
  StayDetail,
  TokenOut,
  User,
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

type Query = Record<string, string | number | string[] | undefined>;

function queryString(query?: Query): string {
  if (!query) return '';
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue;
    const values = Array.isArray(value) ? value : [String(value)];
    for (const v of values) parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

async function request<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}${queryString(query)}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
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
  stays: (slug: string, needs?: Need[]) =>
    request<StayCard[]>('GET', `/destinations/${encodeURIComponent(slug)}/stays`, undefined, needsQuery(needs)),
  nearby: (lat: number, lng: number, km: number, needs?: Need[]) =>
    request<StayCard[]>('GET', '/stays/nearby', undefined, { lat, lng, km, ...needsQuery(needs) }),
  stay: (id: string, needs?: Need[]) =>
    request<StayDetail>('GET', `/stays/${encodeURIComponent(id)}`, undefined, needsQuery(needs)),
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
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return 'Something went wrong. Please try again.';
}
