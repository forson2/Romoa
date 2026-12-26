import type {
  RomoaAudience,
  RomoaMessage,
  RomoaMessageAdmin,
  ActiveAlert,
  AdminAnalytics,
  AdminDestDetail,
  AdminDestIn,
  AdminDestRow,
  AdminDisputeDetail,
  AdminDisputeRow,
  AdminHealth,
  AdminHelpDetail,
  AdminHelpList,
  AdminMoney,
  AdminPersonDetail,
  AdminPersonRow,
  AdminToday,
  AlertKind,
  AlertOut,
  AlertReach,
  DestStatus,
  Dispute,
  DisputeOutcome,
  DisputeReason,
  HelpKind,
  HelpTicket,
  PeopleTab,
  AdminActivity,
  AdminBizDetail,
  AdminBizRow,
  AdminBizTab,
  AdminBookingDetail,
  AdminBookingRow,
  AdminOverview,
  AdminPayouts,
  AdminPerson,
  AdminRange,
  AdminReport,
  ReportOutcome,
  Amenity,
  BizReview,
  Booking,
  BookingDetail,
  BusinessKind,
  BusinessMe,
  CancelPolicy,
  ChatMessage,
  Conversation,
  Dashboard,
  Earnings,
  Extra,
  GuestBooking,
  HoursSlot,
  Listing,
  Payout,
  Room,
  RoomAmenity,
  RuleKey,
  TeamMember,
  Thread,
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
  BizUpdate,
  CalendarData,
  Deal,
  HelpMode,
  Insights,
  MoneyData,
  Pricing,
  UpdateKind,
} from './types';
import Constants from 'expo-constants';

/**
 * Where the backend is.
 * While developing, the server runs on the same computer as Expo, so we use the address Expo itself
 * was opened from. That keeps working when the computer's Wi-Fi address changes.
 * A real (non-local) address in EXPO_PUBLIC_API_URL always wins, e.g. https://api.romoa.app.
 */
function findApiUrl(): string {
  const fromEnv = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
  const local = !fromEnv || /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(fromEnv);
  const hostUri = Constants.expoConfig?.hostUri ?? '';
  const host = hostUri.split(':')[0];
  if (__DEV__ && local && host) {
    const port = fromEnv.match(/:(\d+)$/)?.[1] ?? '8000';
    return `http://${host}:${port}`;
  }
  return fromEnv || 'http://localhost:8000';
}

export const API_URL = findApiUrl();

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

async function request<T>(method: string, path: string, body?: unknown, query?: Query, token?: string): Promise<T> {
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
        ...((token ?? authToken) ? { Authorization: `Bearer ${token ?? authToken}` } : {}),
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
  Pick<User, 'full_name' | 'phone' | 'needs' | 'interests' | 'budget' | 'business_name' | 'business_kind' | 'city' | 'prefs' | 'safety_contacts'>
>;

const needsQuery = (needs: Need[] | undefined): Query => (needs && needs.length ? { needs } : {});

export const api = {
  /** Admin sign-in, step 2: the 6-digit code from the email, sent with the short-lived step token. */
  adminVerify: (stepToken: string, code: string) => request<TokenOut>('POST', '/auth/admin/verify', { code }, undefined, stepToken),
  adminResend: (stepToken: string) => request<CodeSent>('POST', '/auth/admin/resend', undefined, undefined, stepToken),
  admin: {
    overview: (range: AdminRange) => request<AdminOverview>('GET', '/admin/overview', undefined, { range }),
    activity: (limit = 50) => request<AdminActivity[]>('GET', '/admin/activity', undefined, { limit }),
    businesses: (tab: AdminBizTab) =>
      request<{ counts: Record<AdminBizTab, number>; items: AdminBizRow[] }>('GET', '/admin/businesses', undefined, { tab }),
    business: (id: string) => request<AdminBizDetail>('GET', `/admin/businesses/${id}`),
    approve: (id: string, needs_checked: boolean) => request<AdminBizDetail>('POST', `/admin/businesses/${id}/approve`, { needs_checked }),
    askChanges: (id: string, note: string) => request<AdminBizDetail>('POST', `/admin/businesses/${id}/ask-changes`, { note }),
    suspend: (id: string, note: string) => request<AdminBizDetail>('POST', `/admin/businesses/${id}/suspend`, { note }),
    reports: (done: boolean) => request<{ open: number; items: AdminReport[] }>('GET', '/admin/reports', undefined, { done: String(done) }),
    resolve: (id: number, outcome: ReportOutcome) => request<AdminReport>('POST', `/admin/reports/${id}/resolve`, { outcome }),
    reopen: (id: number) => request<AdminReport>('POST', `/admin/reports/${id}/reopen`),
    bookings: (q: string) => request<AdminBookingRow[]>('GET', '/admin/bookings', undefined, { q }),
    booking: (id: string) => request<AdminBookingDetail>('GET', `/admin/bookings/${id}`),
    refund: (id: string, amount_cents: number, note = '') =>
      request<AdminBookingDetail>('POST', `/admin/bookings/${id}/refund-part`, { amount_cents, note }),
    payouts: () => request<AdminPayouts>('GET', '/admin/payouts'),
    markPayout: (owner_id: string, payday: string, sent: boolean) =>
      request<AdminPayouts>('POST', '/admin/payouts/mark', { owner_id, payday, sent }),
    admins: () => request<AdminPerson[]>('GET', '/admin/admins'),
    fee: () => request<{ bps: number; percent: number }>('GET', '/admin/settings/fee'),
    setFee: (bps: number) => request<{ bps: number; percent: number }>('PUT', '/admin/settings/fee', { bps }),

    today: () => request<AdminToday>('GET', '/admin/today'),
    money: () => request<AdminMoney>('GET', '/admin/money'),
    statement: async (month?: string): Promise<string> => {
      const res = await fetch(`${API_URL}/admin/money/statement${month ? `?month=${month}` : ''}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (!res.ok) throw new ApiError(res.status, 'http_error', 'Could not get the statement. Please try again.');
      return res.text();
    },
    disputes: (tab: 'open' | 'decided') =>
      request<{ held_cents: number; open: number; decided: number; items: AdminDisputeRow[] }>('GET', '/admin/disputes', undefined, { tab }),
    dispute: (id: number) => request<AdminDisputeDetail>('GET', `/admin/disputes/${id}`),
    decide: (id: number, body: { outcome: DisputeOutcome; refund_cents: number; payer: 'place' | 'romoa'; note: string }) =>
      request<AdminDisputeDetail>('POST', `/admin/disputes/${id}/decide`, body),
    help: (
      tab: 'open' | 'mine' | 'solved',
      kind: HelpKind | 'all',
      mode: HelpMode | 'all' = 'all',
      who: 'all' | 'traveller' | 'business' = 'all',
      urgent = false,
    ) => request<AdminHelpList>('GET', '/admin/help', undefined, { tab, kind, mode, who, urgent: String(urgent) }),
    helpTicket: (id: number) => request<AdminHelpDetail>('GET', `/admin/help/${id}`),
    helpReply: (id: number, body: string, solve: boolean) => request<AdminHelpDetail>('POST', `/admin/help/${id}/reply`, { body, solve }),
    helpStatus: (id: number, solved: boolean) =>
      request<AdminHelpDetail>('POST', `/admin/help/${id}/status`, undefined, { solved: String(solved) }),
    helpTake: (id: number) => request<AdminHelpDetail>('POST', `/admin/help/${id}/take`),
    people: (tab: PeopleTab, q: string) => request<AdminPersonRow[]>('GET', '/admin/people', undefined, { tab, q }),
    person: (id: string) => request<AdminPersonDetail>('GET', `/admin/people/${id}`),
    warnPerson: (id: string, note: string) => request<AdminPersonDetail>('POST', `/admin/people/${id}/warn`, { note }),
    suspendPerson: (id: string, note: string) => request<AdminPersonDetail>('POST', `/admin/people/${id}/suspend`, { note }),
    unsuspendPerson: (id: string) => request<AdminPersonDetail>('POST', `/admin/people/${id}/unsuspend`),
    health: (tab: 'low' | 'hidden' | 'all') => request<AdminHealth>('GET', '/admin/health', undefined, { tab }),
    warnPlace: (id: string, note: string) => request<AdminHealth>('POST', `/admin/health/${id}/warn`, { note }),
    alertReach: (slug: string) => request<AlertReach>('GET', '/admin/alerts/reach', undefined, { slug }),
    romoaMessages: () => request<RomoaMessageAdmin[]>('GET', '/admin/romoa-messages'),
    romoaReach: () => request<Record<RomoaAudience, number>>('GET', '/admin/romoa-messages/reach'),
    sendRomoaMessage: (body: { audience: RomoaAudience; title: string; body: string }) =>
      request<RomoaMessageAdmin>('POST', '/admin/romoa-messages', body),
    withdrawRomoaMessage: (id: number) => request<RomoaMessageAdmin>('POST', `/admin/romoa-messages/${id}/withdraw`),
    alerts: () => request<AlertOut[]>('GET', '/admin/alerts'),
    sendAlert: (body: { destination_slug: string; kind: AlertKind; body: string; to_now: boolean; to_soon: boolean; to_biz: boolean }) =>
      request<AlertOut>('POST', '/admin/alerts', body),
    analytics: (days: 7 | 30 | 90) => request<AdminAnalytics>('GET', '/admin/analytics', undefined, { days }),
    destinations: () => request<AdminDestRow[]>('GET', '/admin/destinations'),
    destination: (slug: string) => request<AdminDestDetail>('GET', `/admin/destinations/${encodeURIComponent(slug)}`),
    createDestination: (body: AdminDestIn) => request<AdminDestDetail>('POST', '/admin/destinations', body),
    saveDestination: (slug: string, body: AdminDestIn) => request<AdminDestDetail>('PUT', `/admin/destinations/${encodeURIComponent(slug)}`, body),
    deleteDestination: (slug: string) => request<void>('DELETE', `/admin/destinations/${encodeURIComponent(slug)}`),
    publish: (slug: string, status: DestStatus, notify: boolean) =>
      request<AdminDestDetail>('POST', `/admin/destinations/${encodeURIComponent(slug)}/publish`, { status, notify }),
    addDestPhoto: (slug: string, data: string, content_type: 'image/jpeg' | 'image/png' | 'image/webp', caption = '', credit = '') =>
      request<AdminDestDetail>('POST', `/admin/destinations/${encodeURIComponent(slug)}/photos`, { data, content_type, caption, credit }),
    editDestPhoto: (slug: string, id: number, caption: string, credit: string) =>
      request<AdminDestDetail>('PATCH', `/admin/destinations/${encodeURIComponent(slug)}/photos/${id}`, { caption, credit }),
    deleteDestPhoto: (slug: string, id: number) => request<AdminDestDetail>('DELETE', `/admin/destinations/${encodeURIComponent(slug)}/photos/${id}`),
    orderDestPhotos: (slug: string, ids: number[]) =>
      request<AdminDestDetail>('PUT', `/admin/destinations/${encodeURIComponent(slug)}/photos`, { ids }),
  },
  register: (body: { email: string; password: string; full_name: string; account: 'traveller' | 'business' }) =>
    request<TokenOut>('POST', '/auth/register', body),
  login: (email: string, password: string) => request<TokenOut>('POST', '/auth/login', { email, password }),
  me: () => request<User>('GET', '/me'),
  forgotPassword: (email: string) => request<CodeSent>('POST', '/auth/forgot-password', { email }),
  resetPassword: (email: string, code: string, password: string) =>
    request<TokenOut>('POST', '/auth/reset-password', { email, code, password }),
  rates: () => request<{ usd_per: Record<string, number>; as_of: string }>('GET', '/rates'),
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
  follow: (slug: string, on: boolean) =>
    request<{ followed: boolean; follow_count: number }>(on ? 'PUT' : 'DELETE', `/destinations/${encodeURIComponent(slug)}/follow`),
  myAlerts: () => request<ActiveAlert[]>('GET', '/me/alerts'),

  // ---------- problems with a booking, and help from Romoa ----------
  dispute: (bookingId: string) => request<Dispute | null>('GET', `/bookings/${encodeURIComponent(bookingId)}/dispute`),
  openDispute: (bookingId: string, body: { reason: DisputeReason; ask: 'full' | 'part'; ask_cents: number | null; text: string; photos: string[] }) =>
    request<Dispute>('POST', `/bookings/${encodeURIComponent(bookingId)}/dispute`, body),
  uploadAny: (data: string, content_type: 'image/jpeg' | 'image/png' | 'image/webp') =>
    request<{ url: string }>('POST', '/me/photo-upload', { data, content_type }),
  helpList: () => request<HelpTicket[]>('GET', '/help'),
  helpAsk: (body: {
    kind: HelpKind;
    subject: string;
    body: string;
    booking_ref: string;
    mode?: HelpMode;
    topic?: string;
    wants?: string;
    urgent?: boolean;
    photos?: string[];
  }) => request<HelpTicket>('POST', '/help', body),
  helpTicket: (id: number) => request<HelpTicket>('GET', `/help/${id}`),
  helpSend: (id: number, body: string) => request<HelpTicket>('POST', `/help/${id}/messages`, { body }),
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
    body: Partial<{ start_date: string | null; end_date: string | null; day_count: number; adults: number; kids: number; checks: CheckKey[]; other_cents: number }>,
  ) => request<TripDetail>('PATCH', `/trips/${encodeURIComponent(id)}`, body),
  deleteTrip: (id: string) => request<void>('DELETE', `/trips/${encodeURIComponent(id)}`),
  addPlanItem: (
    tripId: string,
    body: { day: number; at: string; title: string; note?: string; kind?: PlanKind; business_id?: string | null; place_id?: number | null; cost_cents?: number },
  ) => request<TripDetail>('POST', `/trips/${encodeURIComponent(tripId)}/items`, body),
  updatePlanItem: (
    tripId: string,
    itemId: number,
    body: Partial<{ day: number; at: string; title: string; note: string; done: boolean; memory_note: string; cost_cents: number }>,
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
  saveTripMemory: (tripId: string) => request<TripDetail>('POST', `/trips/${encodeURIComponent(tripId)}/save-memory`),
  saveMemory: (
    tripId: string,
    day: number,
    body: { mood: Mood; story: string; visibility: Visibility; photo_ids: number[]; cover_photo_id: number | null; moment_photos: Record<number, number> },
  ) => request<Memory>('PUT', `/trips/${encodeURIComponent(tripId)}/memories/${day}`, body),
  deleteMemory: (tripId: string, day: number) => request<void>('DELETE', `/trips/${encodeURIComponent(tripId)}/memories/${day}`),

  // ---------- messages (traveller side) ----------
  conversations: () => request<Conversation[]>('GET', '/conversations'),
  romoaMessages: () => request<RomoaMessage[]>('GET', '/romoa-messages'),
  openRomoaMessage: (id: number) => request<RomoaMessage>('GET', `/romoa-messages/${id}`),
  startConversation: (businessId: string) => request<Conversation>('POST', '/conversations', { business_id: businessId }),
  conversation: (id: string) => request<Conversation>('GET', `/conversations/${id}`),
  messages: (conversationId: string) => request<ChatMessage[]>('GET', `/conversations/${conversationId}/messages`),
  sendMessage: (conversationId: string, body: string, lang: string) =>
    request<ChatMessage[]>('POST', `/conversations/${conversationId}/messages`, { body, lang }),
  muteConversation: (id: string, muted: boolean) => request<Conversation>('PUT', `/conversations/${id}/mute`, { muted }),
  reportPlace: (id: string, reason: string) => request<{ reported: boolean }>('POST', `/conversations/${id}/report`, { reason }),

  // ---------- business side ----------
  biz: {
    me: () => request<BusinessMe>('GET', '/business/me'),
    start: (body: { kind: BusinessKind; name: string; destination_slug: string; address: string; phone: string; about: string; extras?: { name: string; price_cents: number }[] }) =>
      request<Listing>('POST', '/business/start', body),
    uploadDocument: (kind: 'reg' | 'id' | 'tax', data: string, content_type: 'image/jpeg' | 'image/png' | 'image/webp') =>
      request<{ kind: string; received: boolean }>('POST', '/business/documents', { kind, data, content_type }),
    documents: () => request<string[]>('GET', '/business/documents'),
    payout: () => request<Payout>('GET', '/business/payout'),
    setPayout: (method: 'bank' | 'paypal' | 'card' | 'mobile', account: string) => request<Payout>('PUT', '/business/payout', { method, account }),
    dashboard: () => request<Dashboard>('GET', '/business/dashboard'),
    calendar: (listingId: string, roomId: string | null, month: string) =>
      request<CalendarData>('GET', '/business/calendar', undefined, { listing_id: listingId, ...(roomId ? { room_id: roomId } : {}), month }),
    setRoomClosed: (roomId: string, day: string, closed: boolean) => request<void>('PUT', `/business/rooms/${roomId}/closed`, { day, closed }),
    setPricing: (listingId: string, p: Pricing) => request<Pricing>('PUT', `/business/listings/${listingId}/pricing`, p),
    deals: (listingId: string) => request<Deal[]>('GET', `/business/listings/${listingId}/deals`),
    saveDeals: (listingId: string, deals: Pick<Deal, 'kind' | 'is_on' | 'pct' | 'rule'>[]) =>
      request<Deal[]>('PUT', `/business/listings/${listingId}/deals`, { deals }),
    updates: (listingId: string) => request<BizUpdate[]>('GET', `/business/listings/${listingId}/updates`),
    postUpdate: (
      listingId: string,
      body: { kind: UpdateKind; body: string; days: number; notify: boolean; full_from?: string; full_to?: string },
    ) => request<BizUpdate>('POST', `/business/listings/${listingId}/updates`, body),
    endUpdate: (id: number) => request<BizUpdate>('POST', `/business/updates/${id}/end`),
    insights: (listingId: string, period: 'this' | 'last') =>
      request<Insights>('GET', '/business/insights', undefined, { listing_id: listingId, period }),
    money: () => request<MoneyData>('GET', '/business/money'),

    listings: () => request<Listing[]>('GET', '/business/listings'),
    createListing: (kind: BusinessKind, name: string, destination_slug: string) =>
      request<Listing>('POST', '/business/listings', { kind, name, destination_slug }),
    listing: (id: string) => request<StayDetail>('GET', `/business/listings/${id}`),
    updateListing: (
      id: string,
      body: Partial<{
        name: string;
        about: string;
        address: string;
        destination_slug: string;
        needs_supported: Need[];
        check_in_time: string;
        check_out_time: string;
        cancellation: CancelPolicy;
        min_nights: number;
        weekend_pct: number;
        season_pct: number;
        paused: boolean;
        phone: string;
        tagline: string;
        amenities: Amenity[];
        languages: string[];
        directions: string;
        open_24h: boolean;
        hours: HoursSlot[];
        whatsapp: boolean;
        rules: Partial<Record<RuleKey, boolean>>;
        lat: number;
        lng: number;
      }>,
    ) => request<StayDetail>('PATCH', `/business/listings/${id}`, body),
    submitListing: (id: string) => request<Listing>('POST', `/business/listings/${id}/submit`),
    uploadListingPhoto: (id: string, data: string, content_type: 'image/jpeg' | 'image/png' | 'image/webp') =>
      request<{ id: number; url: string; position: number }>('POST', `/business/listings/${id}/photo-upload`, { data, content_type }),
    deleteListingPhoto: (id: string, photoId: number) => request<void>('DELETE', `/business/listings/${id}/photos/${photoId}`),
    addRoom: (id: string, body: { name: string; sleeps: number; units: number; price_cents: number }) =>
      request<Room>('POST', `/business/listings/${id}/rooms`, body),
    updateRoom: (id: string, roomId: string, body: Partial<{ name: string; description: string; sleeps: number; units: number; price_cents: number; is_active: boolean; amenities: RoomAmenity[]; needs: Need[] }>) =>
      request<Room>('PATCH', `/business/listings/${id}/rooms/${roomId}`, body),
    uploadRoomPhoto: (id: string, roomId: string, data: string, content_type: 'image/jpeg' | 'image/png' | 'image/webp') =>
      request<Room>('POST', `/business/listings/${id}/rooms/${roomId}/photo-upload`, { data, content_type }),
    removeRoomPhoto: (id: string, roomId: string, url: string) => request<Room>('POST', `/business/listings/${id}/rooms/${roomId}/photo-remove`, { url }),
    savers: (id: string) => request<{ count: number }>('GET', `/business/listings/${id}/savers`),
    addExtra: (id: string, body: { name: string; price_cents: number }) => request<Extra>('POST', `/business/listings/${id}/extras`, body),
    updateExtra: (id: string, extraId: string, body: Partial<{ name: string; price_cents: number; is_active: boolean }>) =>
      request<Extra>('PATCH', `/business/listings/${id}/extras/${extraId}`, body),
    closed: (id: string) => request<string[]>('GET', `/business/listings/${id}/closed`),
    setClosed: (id: string, day: string, closed: boolean) => request<string[]>('PUT', `/business/listings/${id}/closed`, { day, closed }),

    bookings: () => request<GuestBooking[]>('GET', '/business/bookings'),
    accept: (id: string) => request<GuestBooking>('POST', `/business/bookings/${id}/accept`),
    decline: (id: string, reason: string) => request<GuestBooking>('POST', `/business/bookings/${id}/decline`, { reason }),
    checkIn: (id: string, code: string) => request<GuestBooking>('POST', `/business/bookings/${id}/check-in`, { code }),
    noShow: (id: string) => request<GuestBooking>('POST', `/business/bookings/${id}/no-show`),
    complete: (id: string) => request<GuestBooking>('POST', `/business/bookings/${id}/complete`),
    report: (id: string, reason: string) => request<{ reported: boolean }>('POST', `/business/bookings/${id}/report`, { reason }),

    inbox: () => request<Thread[]>('GET', '/business/inbox'),
    messages: (conversationId: string) => request<ChatMessage[]>('GET', `/business/conversations/${conversationId}/messages`),
    sendMessage: (conversationId: string, body: string, lang: string) =>
      request<ChatMessage[]>('POST', `/business/conversations/${conversationId}/messages`, { body, lang }),
    reportGuest: (conversationId: string, reason: string) =>
      request<{ reported: boolean }>('POST', `/business/conversations/${conversationId}/report`, { reason }),
    bookingConversation: (bookingId: string) => request<{ conversation_id: string }>('GET', `/business/bookings/${bookingId}/conversation`),
    uploadLogo: (id: string, data: string, content_type: 'image/jpeg' | 'image/png' | 'image/webp') =>
      request<StayDetail>('POST', `/business/listings/${id}/logo`, { data, content_type }),
    reviews: () => request<BizReview[]>('GET', '/business/reviews'),
    reply: (reviewId: number, text: string) => request<BizReview>('PUT', `/business/reviews/${reviewId}/reply`, { text }),

    earnings: () => request<Earnings>('GET', '/business/earnings'),
    statement: async (month?: string): Promise<string> => {
      const res = await fetch(`${API_URL}/business/statement${month ? `?month=${month}` : ''}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (!res.ok) throw new ApiError(res.status, 'http_error', 'Could not get the statement. Please try again.');
      return res.text();
    },
    dispute: (bookingId: string) => request<Dispute | null>('GET', `/business/bookings/${bookingId}/dispute`),
    answerDispute: (bookingId: string, body: { text: string; offer_cents: number | null; photos: string[] }) =>
      request<Dispute>('POST', `/business/bookings/${bookingId}/dispute/answer`, body),
    team: () => request<TeamMember[]>('GET', '/business/team'),
    addStaff: (email: string) => request<TeamMember[]>('POST', '/business/team', { email }),
    removeStaff: (id: string) => request<TeamMember[]>('DELETE', `/business/team/${id}`),
  },
};

/** Full address of a photo the API stores (its url is a path like /media/abc.jpg). */
export const mediaUrl = (path: string) => (/^https?:\/\//.test(path) ? path : `${API_URL}${path}`);

// Field names from the server, said the way people read them.
const FIELD_NAMES: Record<string, string> = {
  currency: 'Money (3 letters, like KES or USD)',
  per_usd: 'Rate for 1 US dollar',
  lat: 'Place on the map',
  lng: 'Place on the map',
  opens_on: 'Opens for trips',
  getting_there: 'Getting there',
  entry: 'Visa and entry',
  pay_with: 'Pay with',
  hello: 'Say hello',
  best_time: 'Best time',
  photo_url: 'Photo',
  tag: 'Type',
  note: 'One line',
};

function fieldName(path: string): string {
  const parts = path.split('.').filter((p) => p && p !== 'body' && p !== 'query');
  const last = [...parts].reverse().find((p) => !/^\d+$/.test(p)) ?? '';
  const idx = parts.find((p) => /^\d+$/.test(p));
  const group = parts[0] && parts[0] !== last ? parts[0] : '';
  const nice = FIELD_NAMES[last] ?? (last ? last.charAt(0).toUpperCase() + last.slice(1).replace(/_/g, ' ') : '');
  if (parts[0] === 'spots' && idx != null) return `Spot ${Number(idx) + 1}${group ? ` · ${nice.toLowerCase()}` : ''}`;
  if (group && idx != null) return `${group.charAt(0).toUpperCase() + group.slice(1).replace(/_/g, ' ')} ${Number(idx) + 1} · ${nice.toLowerCase()}`;
  return nice;
}

function fieldProblem(msg: string): string {
  const m = msg.replace(/^Value error, /, '');
  let r: RegExpMatchArray | null;
  if ((r = m.match(/at most (\d+) characters?/))) return `too long (up to ${r[1]} characters)`;
  if ((r = m.match(/at least (\d+) characters?/))) return `too short (at least ${r[1]} characters)`;
  if (/should match pattern/.test(m)) return 'not in the right form';
  if (/valid number|valid integer/.test(m)) return 'should be a number';
  if (/valid date/.test(m)) return 'should be a date like 2027-02-01';
  if (/greater than|less than/.test(m)) return 'is out of range';
  return m.charAt(0).toLowerCase() + m.slice(1);
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    const f = e.fields?.[0];
    if (e.code === 'invalid_input' && f) {
      const name = fieldName(f.field);
      const why = fieldProblem(f.message);
      const more = e.fields.length > 1 ? ` (and ${e.fields.length - 1} more)` : '';
      return name ? `${name}: ${why}${more}` : `${why.charAt(0).toUpperCase() + why.slice(1)}${more}`;
    }
    return e.message;
  }
  return 'Something went wrong. Please try again.';
}
