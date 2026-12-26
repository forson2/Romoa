"""Request and response shapes. These generate the OpenAPI spec the web and mobile apps use."""

from __future__ import annotations

from datetime import date, datetime, time
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Need = Literal["kids", "halal", "stepfree", "solo", "quiet", "vegan", "gluten", "pets", "photo"]
Interest = Literal["beach", "nature", "adventure", "culture", "night", "spa"]
Budget = Literal["low", "mid", "high"]
Role = Literal["traveller", "business", "admin"]
Kind = Literal["hotel", "guesthouse", "lodge", "villa", "apartment", "spa", "beauty", "photographer", "guide", "driver", "chef"]
# New businesses list a type of stay. Older service businesses keep working.
StayKind = Literal["hotel", "guesthouse", "lodge", "villa", "apartment"]
ListingStatus = Literal["draft", "pending_review", "verified", "suspended"]
CancelPolicy = Literal["free_3_days", "free_7_days", "non_refundable"]
BookingStatus = Literal["pending_payment", "held", "checked_in", "completed", "cancelled", "refunded", "expired"]

Email = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9 ()-]{6,20}$")]
HttpsUrl = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000, pattern=r"^https://\S+$")]
Money = Annotated[int, Field(gt=0, le=100_000_000, description="Amount in cents")]
Currency = Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")]


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


def _dedupe(values: list[str]) -> list[str]:
    return list(dict.fromkeys(values))


# ---------- auth ----------
class RegisterIn(BaseModel):
    email: Email
    password: str = Field(min_length=8, max_length=128)
    full_name: Name
    phone: Phone | None = None
    account: Literal["traveller", "business"] = "traveller"

    @field_validator("password")
    @classmethod
    def _not_only_letters(cls, v: str) -> str:
        if v.isalpha():
            raise ValueError("Use at least one number or symbol.")
        return v


class LoginIn(BaseModel):
    email: Email
    password: str = Field(min_length=1, max_length=128)


class Prefs(BaseModel):
    """Traveller settings. currency: also show prices converted to it (None = only the place's own money)."""

    currency: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")] | None = None


class SafetyContact(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    phone: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9][0-9 ()-]{5,22}$")]


class UserOut(Out):
    id: UUID
    email: str
    full_name: str
    phone: str | None
    role: Role
    needs: list[Need]
    email_verified: bool
    interests: list[Interest]
    budget: Budget | None
    business_name: str | None
    business_kind: Kind | None
    city: str | None
    admin_level: Literal["owner", "support"] | None = None
    created_at: datetime
    prefs: Prefs = Field(default_factory=Prefs)
    safety_contacts: list[SafetyContact] = Field(default_factory=list)


class TokenOut(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut
    # Admins: the token above only lets them type the emailed code (POST /auth/admin/verify).
    needs_code: bool = False
    resend_after_seconds: int | None = None


class AdminCodeIn(BaseModel):
    code: Annotated[str, StringConstraints(pattern=r"^\d{6}$")]


class ProfileIn(BaseModel):
    full_name: Name | None = None
    phone: Phone | None = None
    needs: list[Need] | None = None
    interests: list[Interest] | None = None
    budget: Budget | None = None
    business_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)] | None = None
    business_kind: Kind | None = None
    city: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)] | None = None
    prefs: Prefs | None = None
    safety_contacts: list[SafetyContact] | None = Field(default=None, max_length=5)

    @field_validator("needs", "interests")
    @classmethod
    def _unique(cls, v: list[str] | None) -> list[str] | None:
        return None if v is None else _dedupe(v)


class ForgotPasswordIn(BaseModel):
    email: Email


class ResetPasswordIn(BaseModel):
    email: Email
    code: Annotated[str, StringConstraints(pattern=r"^\d{6}$")]
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def _not_only_letters(cls, v: str) -> str:
        if v.isalpha():
            raise ValueError("Use at least one number or symbol.")
        return v


class RatesOut(BaseModel):
    """US dollars for one unit of each currency, and the date the rates are from."""

    usd_per: dict[str, float]
    as_of: str


class VerifyEmailIn(BaseModel):
    code: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{6}$")]


class ChangeEmailIn(BaseModel):
    email: Email


class CodeSentOut(BaseModel):
    email: str
    resend_after_seconds: int = Field(description="Wait this long before asking for another code")


# ---------- destinations ----------
class Emergency(BaseModel):
    label: str
    number: str


class KnowItem(BaseModel):
    label: str
    value: str


class DestPhoto(Out):
    id: int
    url: str
    caption: str
    credit: str
    position: int


class ActiveAlert(Out):
    id: int
    kind: Literal["safety", "weather", "info"]
    body: str
    destination: str
    destination_slug: str
    created_at: datetime


class DestinationOut(Out):
    slug: str
    name: str
    country: str
    city: str
    summary: str
    lat: float
    lng: float
    interests: list[Interest]


class DestinationCard(DestinationOut):
    tagline: str
    best_months: str
    stay_count: int = Field(description="Verified stays in this destination")
    fit_count: int | None = Field(description="Stays that meet every one of the traveller's needs; null when no needs are set")
    recent_bookings: int = Field(description="Bookings in the last 30 days, used for trending order")
    from_price_cents: int | None = Field(description="Cheapest room a night in a verified stay")
    currency: str | None
    needs_available: list[Need] = Field(description="Needs at least one verified stay here supports")
    like_count: int
    comment_count: int
    liked: bool
    saved: bool
    rating: float | None = Field(description="Average traveller rating, 1-5")
    rating_count: int
    my_rating: int | None
    status: Literal["soon", "live"] = "live"
    opens_on: date | None = None
    region: str = ""
    cover_url: str | None = None
    followed: bool = False
    follow_count: int = 0
    months: list[int] = Field(default_factory=list, description="Great months to go, 1-12")
    avoid_months: list[int] = Field(default_factory=list, description="Months to skip, 1-12")
    day_cost: dict[str, float] = Field(default_factory=dict, description="A day's spending, not counting the stay: budget, mid, comfort")
    local_currency: str | None = Field(default=None, description="The destination's own money, for day_cost")
    tags: list[str] = Field(default_factory=list, description="Explore tags from app/tag_catalogue.py")


class DestinationDetail(DestinationCard):
    emergency: list[Emergency]
    know: list[KnowItem]
    photos: list[DestPhoto] = Field(default_factory=list)
    good_for: list[str] = Field(default_factory=list)
    safety: Literal["normal", "care", "avoid"] = "normal"
    alert: ActiveAlert | None = None


class FollowOut(BaseModel):
    followed: bool
    follow_count: int


# ---------- stays ----------
class StayCard(Out):
    id: UUID
    name: str
    kind: Kind
    address: str
    lat: float
    lng: float
    currency: str
    from_price_cents: int
    fit: int | None = Field(description="0-100 match with the traveller's needs; null when no needs are set")
    needs_verified: bool
    photo_url: str | None
    distance_km: float | None
    needs_supported: list[Need]
    rating: float | None
    review_count: int
    destination_slug: str | None


class ServiceCard(Out):
    id: UUID
    name: str
    kind: Kind
    tagline: str
    about: str
    address: str
    lat: float
    lng: float
    currency: str
    from_price_cents: int
    duration_label: str
    cancellation: CancelPolicy
    fit: int | None
    needs_verified: bool
    photo_url: str | None
    distance_km: float | None
    rating: float | None
    review_count: int
    destination_slug: str | None


class PlaceOut(Out):
    id: int
    kind: Literal["photo", "quiet", "todo"]
    tag: str
    name: str
    note: str
    best_time: str
    lat: float
    lng: float
    distance_km: float | None = None
    photo_url: str = ""
    photo_credit: str = ""


class MapOut(BaseModel):
    destination: DestinationOut
    stays: list[StayCard]
    services: list[ServiceCard]
    places: list[PlaceOut]


TravellerType = Literal["", "family", "halal", "solo", "couple", "friends", "access"]


class ReviewOut(Out):
    id: int
    author_name: str
    traveller_type: TravellerType
    rating: int
    body: str
    created_at: datetime
    reply: str = ""


class ReviewsOut(BaseModel):
    rating: float | None
    count: int
    items: list[ReviewOut]


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
    traveller_type: TravellerType = ""


class CommentOut(Out):
    id: int
    author_name: str
    traveller_type: TravellerType
    body: str
    created_at: datetime
    helpful_count: int
    helpful: bool
    mine: bool


class CommentIn(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    traveller_type: TravellerType = ""


class LikeOut(BaseModel):
    liked: bool
    like_count: int


class SavedOut(BaseModel):
    saved: bool


class RatingIn(BaseModel):
    rating: int = Field(ge=1, le=5)


class RatingOut(BaseModel):
    rating: float | None
    rating_count: int
    my_rating: int | None


class SavedItem(BaseModel):
    kind: Literal["destination", "stay", "service"]
    id: str = Field(description="Destination slug, or the stay's / service's id")
    name: str
    sub: str
    rating: float | None
    destination_slug: str | None
    business_kind: Kind | None
    photo_url: str = ""
    from_price_cents: int | None = Field(default=None, description="Cheapest room a night, or a service's price")
    currency: str = "USD"


class HelpfulOut(BaseModel):
    helpful: bool
    helpful_count: int


class PhotoOut(Out):
    id: int
    url: str
    position: int


class RoomOut(Out):
    id: UUID
    name: str
    description: str
    sleeps: int
    units: int
    price_cents: int
    is_active: bool
    photos: list[str] = []
    amenities: list[str] = []
    needs: list[Need] = []


class ExtraOut(Out):
    id: UUID
    name: str
    price_cents: int
    is_active: bool


class FitItem(BaseModel):
    need: Need
    met: bool


Amenity = Literal[
    "wifi",
    "pool",
    "breakfast",
    "halal_breakfast",
    "airport",
    "beach",
    "parking",
    "prayer",
    "kids",
    "ac",
    "gym",
    "spa",
    "restaurant",
    "kitchen",
    "laundry",
    "garden",
]
RuleKey = Literal["smoking", "parties", "pets"]


class HoursSlot(BaseModel):
    days: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=20)]
    opens: time
    closes: time


class StayDetail(Out):
    id: UUID
    name: str
    kind: Kind
    about: str
    address: str
    lat: float | None
    lng: float | None
    destination_slug: str | None
    status: ListingStatus
    currency: str
    needs_supported: list[Need]
    needs_verified: bool
    check_in_time: time
    check_out_time: time
    cancellation: CancelPolicy
    photos: list[PhotoOut]
    rooms: list[RoomOut]
    extras: list[ExtraOut]
    fit: int | None
    fit_items: list[FitItem]
    tagline: str = ""
    duration_label: str = ""
    min_nights: int = 1
    weekend_pct: int = 0
    season_pct: int = 0
    paused: bool = False
    phone: str = ""
    logo_url: str | None = None
    amenities: list[str] = []
    languages: list[str] = []
    directions: str = ""
    open_24h: bool = True
    hours: list[HoursSlot] = []
    whatsapp: bool = False
    rules: dict[str, bool] = {}
    answer_hours: float | None = None
    rating: float | None = None
    review_count: int = 0
    saved: bool = False
    deals: list["DealTag"] = Field(default_factory=list)
    updates: list["StayUpdate"] = Field(default_factory=list)


class RoomAvailability(BaseModel):
    room_id: UUID
    name: str
    sleeps: int
    free: int
    nights: int
    price_cents: int
    stay_cents: int = Field(description="Price of the nights after any deal")
    full_cents: int = Field(default=0, description="Price of the nights before the deal")
    deal_label: str = ""
    fully_booked: bool = False


# ---------- business listings ----------
class ListingCreate(BaseModel):
    kind: StayKind
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    destination_slug: str | None = None


class ListingUpdate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)] | None = None
    about: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)] | None = None
    address: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = None
    destination_slug: str | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    needs_supported: list[Need] | None = None
    check_in_time: time | None = None
    check_out_time: time | None = None
    cancellation: CancelPolicy | None = None
    currency: Currency | None = None
    min_nights: int | None = Field(default=None, ge=1, le=30)
    weekend_pct: int | None = Field(default=None, ge=0, le=100)
    season_pct: int | None = Field(default=None, ge=0, le=100)
    paused: bool | None = None
    phone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)] | None = None
    tagline: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] | None = None
    amenities: list[Amenity] | None = Field(default=None, max_length=20)
    languages: list[Annotated[str, StringConstraints(pattern=r"^[a-z]{2}$")]] | None = Field(default=None, max_length=12)
    directions: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    open_24h: bool | None = None
    hours: list[HoursSlot] | None = Field(default=None, max_length=7)
    whatsapp: bool | None = None
    rules: dict[RuleKey, bool] | None = None

    @field_validator("needs_supported")
    @classmethod
    def _unique(cls, v: list[str] | None) -> list[str] | None:
        return None if v is None else _dedupe(v)

    @model_validator(mode="after")
    def _both_coords(self) -> ListingUpdate:
        if (self.lat is None) != (self.lng is None):
            raise ValueError("Send lat and lng together.")
        return self


class ListingOut(Out):
    id: UUID
    kind: Kind
    name: str
    status: ListingStatus
    destination_slug: str | None
    needs_verified: bool
    created_at: datetime
    submitted_at: datetime | None
    verified_at: datetime | None
    paused: bool = False
    cover: str | None = None
    bookings_month: int = 0
    # Set when Romoa sent the listing back: what to fix before sending it again.
    review_note: str = ""


class PhotoIn(BaseModel):
    url: HttpsUrl
    position: int = Field(default=0, ge=0, le=1000)


class RoomIn(BaseModel):
    name: Name
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = ""
    sleeps: int = Field(ge=1, le=20)
    units: int = Field(default=1, ge=1, le=500)
    price_cents: Money


RoomAmenity = Literal["wifi", "ac", "cot", "kitchen", "balcony", "tv", "desk", "bath"]


class RoomPhotoRemove(BaseModel):
    url: Annotated[str, StringConstraints(min_length=1, max_length=500)]


class RoomUpdate(BaseModel):
    name: Name | None = None
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] | None = None
    sleeps: int | None = Field(default=None, ge=1, le=20)
    units: int | None = Field(default=None, ge=1, le=500)
    price_cents: Money | None = None
    is_active: bool | None = None
    amenities: list[RoomAmenity] | None = None
    needs: list[Need] | None = None


class ExtraIn(BaseModel):
    name: Name
    price_cents: int = Field(ge=0, le=100_000_000)


class ExtraUpdate(BaseModel):
    name: Name | None = None
    price_cents: int | None = Field(default=None, ge=0, le=100_000_000)
    is_active: bool | None = None


# ---------- bookings ----------
class BookingIn(BaseModel):
    room_id: UUID
    check_in: date
    check_out: date
    guests: int = Field(ge=1, le=20)
    extras: list[UUID] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def _order(self) -> BookingIn:
        if self.check_out <= self.check_in:
            raise ValueError("check_out must be after check_in.")
        return self


class BookingExtraOut(Out):
    extra_id: UUID
    name: str
    price_cents: int


class BookingEventOut(Out):
    from_status: BookingStatus | None
    to_status: BookingStatus
    note: str
    at: datetime


class BookingOut(Out):
    id: UUID
    ref: str
    status: BookingStatus
    business_id: UUID
    business_name: str
    room_id: UUID
    room_name: str
    check_in: date
    check_out: date
    nights: int
    guests: int
    currency: str
    room_price_cents: int
    extras_cents: int
    total_cents: int
    refund_cents: int
    fee_cents: int
    payout_cents: int
    expires_at: datetime | None
    created_at: datetime
    accepted_at: datetime | None = None
    answer_by: datetime | None = None
    decline_reason: str = ""
    no_show: bool = False


class BookingDetail(BookingOut):
    extras: list[BookingExtraOut]
    events: list[BookingEventOut]
    checkin_code: str | None = Field(default=None, description="Show it at arrival; only the guest sees it")
    unread: int = 0
    business_phone: str | None = None
    business_whatsapp: bool = False


class GuestExtraOut(BaseModel):
    name: str
    price_cents: int


class GuestBookingOut(BookingOut):
    guest_name: str
    guest_phone: str | None
    guest_needs: list[Need] = []
    listing_kind: Kind | None = None
    unread: int = 0
    last_message: str = ""
    last_message_at: datetime | None = None
    dispute_status: Literal["open", "answered", "decided", "withdrawn"] | None = None
    # For the booking page in Romoa Host.
    extras: list[GuestExtraOut] = []
    check_in_time: time | None = None
    check_out_time: time | None = None
    guest_trips: int = 0
    guest_verified: bool = False


# ---------- trips and day plans ----------
PlanKind = Literal["own", "stay", "service", "photo", "quiet", "todo"]
CheckKey = Literal["paid", "guide", "contact", "invite", "pack", "offline", "taxi"]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class TripIn(BaseModel):
    destination_slug: str
    start_date: date | None = None
    end_date: date | None = None
    day_count: int | None = Field(default=None, ge=1, le=31, description="Only for a trip with no dates yet")
    adults: int = Field(default=2, ge=1, le=20)
    kids: int = Field(default=0, ge=0, le=20)

    @model_validator(mode="after")
    def _dates(self) -> TripIn:
        if (self.start_date is None) != (self.end_date is None):
            raise ValueError("Send start_date and end_date together.")
        if self.start_date and self.end_date:
            if self.end_date < self.start_date:
                raise ValueError("end_date must be on or after start_date.")
            if (self.end_date - self.start_date).days > 30:
                raise ValueError("A trip can be up to 31 days.")
        return self


class TripUpdate(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    day_count: int | None = Field(default=None, ge=1, le=31)
    adults: int | None = Field(default=None, ge=1, le=20)
    kids: int | None = Field(default=None, ge=0, le=20)
    checks: list[CheckKey] | None = None
    other_cents: CostCents | None = None

    @field_validator("checks")
    @classmethod
    def _unique(cls, v: list[str] | None) -> list[str] | None:
        return None if v is None else _dedupe(v)

    @model_validator(mode="after")
    def _dates(self) -> TripUpdate:
        if (self.start_date is None) != (self.end_date is None):
            raise ValueError("Send start_date and end_date together.")
        if self.start_date and self.end_date:
            if self.end_date < self.start_date:
                raise ValueError("end_date must be on or after start_date.")
            if (self.end_date - self.start_date).days > 30:
                raise ValueError("A trip can be up to 31 days.")
        return self


class TripPlace(BaseModel):
    slug: str
    name: str
    country: str
    lat: float
    lng: float


class TripOut(Out):
    id: UUID
    destination: TripPlace
    start_date: date | None
    end_date: date | None
    day_count: int
    adults: int
    kids: int
    checks: list[CheckKey]
    item_count: int
    created_at: datetime
    memory_saved_at: datetime | None = None


CostCents = Annotated[int, Field(ge=0, le=100_000_000)]


class PlanItemIn(BaseModel):
    day: int = Field(ge=0, le=30)
    at: time
    title: Title
    note: ShortText = ""
    kind: PlanKind = "own"
    business_id: UUID | None = None
    place_id: int | None = None
    cost_cents: CostCents | None = Field(default=None, description="What you expect to spend; a service's price is used if left out")


class PlanItemUpdate(BaseModel):
    day: int | None = Field(default=None, ge=0, le=30)
    at: time | None = None
    title: Title | None = None
    note: ShortText | None = None
    done: bool | None = None
    memory_note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
    cost_cents: CostCents | None = Field(default=None, description="Your own amount; it replaces Romoa's estimate")


class PlanItemOut(Out):
    id: int
    day: int
    at: time
    title: str
    note: str
    kind: PlanKind
    business_id: UUID | None
    place_id: int | None
    cost_cents: int
    cost_estimated: bool = Field(default=False, description="The amount is Romoa's estimate, not yours")
    done: bool
    memory_note: str
    suggested: bool = False
    lat: float | None = Field(description="Where it is, when it's a place, stay or service")
    lng: float | None


class TripDetail(TripOut):
    items: list[PlanItemOut]
    bookings: list[BookingOut] = Field(description="Your stay bookings in this destination during the trip")
    currency: str
    stay_cents: int = Field(description="Stays booked for this trip, not counting cancelled ones")
    services_cents: int = Field(description="Everything in the day plans: services, activities, meals")
    stay_estimate_cents: int = Field(0, description="No stay booked yet: a typical stay here for these nights")
    other_cents: int = Field(0, description="Other costs you added yourself (flights, transport, shopping)")
    total_cents: int = Field(0, description="Stay (booked or estimate) + day plans + other costs")
    estimated: bool = Field(False, description="Part of the total is Romoa's estimate")


class PlanDayIn(BaseModel):
    day: int = Field(ge=0, le=30)
    prompt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
    replace: bool = Field(default=False, description="Remove Romoa's earlier suggestions for that day first")


Like = Literal["beach", "culture", "food", "spa", "adventure", "photo", "shopping"]


class PlanTripIn(BaseModel):
    likes: list[Like] = Field(default_factory=list, max_length=7)
    pace: Literal["relaxed", "balanced", "full"] = "balanced"
    prompt: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""


# ---------- memories ----------
Mood = Literal["", "amazing", "happy", "calm", "tired", "mixed"]
Visibility = Literal["me", "trip", "tip"]


class PhotoUploadIn(BaseModel):
    content_type: Literal["image/jpeg", "image/png", "image/webp"]
    data: str = Field(max_length=9_000_000, description="The image, base64-encoded (up to about 6 MB)")


class MemoryPhotoOut(BaseModel):
    id: int
    url: str = Field(description="Path on this server, e.g. /media/abc.jpg")
    plan_item_id: int | None
    is_cover: bool


class MemoryIn(BaseModel):
    mood: Mood = ""
    story: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    visibility: Visibility = "me"
    photo_ids: list[int] = Field(default_factory=list, max_length=12, description="Photos in order; others are removed")
    cover_photo_id: int | None = None
    moment_photos: dict[int, int] = Field(default_factory=dict, description="photo id -> plan item id it belongs to")


class MemoryOut(BaseModel):
    id: int
    trip_id: UUID
    day: int
    mood: Mood
    story: str
    visibility: Visibility
    photos: list[MemoryPhotoOut]
    created_at: datetime
    updated_at: datetime


# ---------- local tips, notifications ----------
class PriceRow(BaseModel):
    item: str
    note: str = ""
    low: float
    high: float


class PriceGroup(BaseModel):
    icon: str
    title: str
    rows: list[PriceRow]


class InfoCard(BaseModel):
    icon: str = ""
    tag: str = ""
    title: str
    body: str


class HoursRow(BaseModel):
    what: str
    when: str


class PriceReportOut(Out):
    item: str
    amount: float
    currency: str
    note: str
    created_at: datetime


class LocalInfoOut(BaseModel):
    slug: str
    name: str
    lat: float
    lng: float
    currency: str
    usd_rate: float = Field(description="US dollars per 1 unit of the local currency (approximate)")
    utc_offset: float = Field(description="Hours ahead of UTC right now (summer time included), for prayer times and opening hours")
    country: str = ""
    prices: list[PriceGroup]
    essentials: list[InfoCard]
    customs: list[InfoCard]
    hours: list[HoursRow]
    recent_reports: list[PriceReportOut]


class PriceReportIn(BaseModel):
    item: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
    amount: float = Field(gt=0, lt=100_000_000)
    currency: Currency
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""


class NotificationOut(BaseModel):
    key: str
    kind: Literal["pay", "trip", "memory", "social", "rate", "alert", "news", "help", "message", "booking", "business", "romoa"]
    icon: str
    title: str
    body: str
    action: str
    link: str = Field(description="Screen in the app to open, e.g. /booking/<id>")
    at: datetime
    unread: bool


class ReadIn(BaseModel):
    keys: list[Annotated[str, StringConstraints(max_length=120)]] = Field(default_factory=list, max_length=200)


class NotifyPrefs(BaseModel):
    trip: bool = True
    pay: bool = True
    weather: bool = True
    social: bool = True


# ---------- admin ----------
class VerifyIn(BaseModel):
    needs_checked: bool = Field(description="True once Romoa has checked the Fit For Me answers in person")


class RefundIn(BaseModel):
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""


class FeeIn(BaseModel):
    bps: int = Field(ge=0, le=3000, description="Platform fee in basis points; 1000 = 10%")


class FeeOut(BaseModel):
    bps: int
    percent: float


class AdminListingOut(ListingOut):
    owner_email: str
    owner_name: str


class ExpiredOut(BaseModel):
    expired: int


# ---------- business side ----------
class BusinessMe(BaseModel):
    is_owner: bool
    owner_name: str
    business_name: str
    listings: int


class ExtraStartIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    price_cents: int = Field(ge=0, le=100_000_000)


class StartIn(BaseModel):
    kind: StayKind
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    destination_slug: str
    address: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    phone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)] = ""
    about: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)] = ""
    extras: list[ExtraStartIn] = Field(default_factory=list, max_length=20)


class DocumentIn(PhotoUploadIn):
    kind: Literal["reg", "id", "tax"]


PayoutMethod = Literal["bank", "paypal", "card", "mobile"]


class PayoutIn(BaseModel):
    """Where a business gets paid. Works worldwide: bank, PayPal, debit card, or mobile money where it exists.
    For a card only the last 4 digits are kept: the full card is added on the payment partner's secure page."""

    method: PayoutMethod
    account: Annotated[str, StringConstraints(strip_whitespace=True, min_length=4, max_length=80)]

    @model_validator(mode="after")
    def _check_account(self) -> "PayoutIn":
        a = self.account
        digits = "".join(ch for ch in a if ch.isdigit())
        if self.method == "card":
            if not (len(a) == 4 and a.isdigit()):
                raise ValueError("For a debit card, send only the last 4 digits")
        elif self.method == "paypal":
            local, _, domain = a.partition("@")
            if not local or "." not in domain or " " in a:
                raise ValueError("Use the email address of the PayPal account")
        elif self.method == "mobile":
            if len(digits) < 8:
                raise ValueError("Use the full mobile money number with the country code")
        elif len(a.replace(" ", "")) < 8:
            raise ValueError("Use the full bank account number or IBAN")
        return self


class PayoutOut(BaseModel):
    method: PayoutMethod | None
    masked: str


class DeclineIn(BaseModel):
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]


class CheckInIn(BaseModel):
    code: Annotated[str, StringConstraints(pattern=r"^\d{4}$")]


class ReportIn(BaseModel):
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]


class MessageIn(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
    lang: Annotated[str, StringConstraints(pattern=r"^[a-z]{2}$")] = "en"


class MessageOut(Out):
    id: int
    from_guest: bool
    mine: bool
    body: str
    lang: str
    created_at: datetime


class ThreadOut(BaseModel):
    booking_id: UUID
    guest_name: str
    listing_name: str
    room_name: str
    check_in: date
    check_out: date
    status: BookingStatus
    last_message: str
    last_from_guest: bool
    last_at: datetime
    unread: int


class ReplyIn(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class BizReviewOut(ReviewOut):
    listing_name: str


class TeamMember(BaseModel):
    id: UUID
    name: str
    email: str
    is_owner: bool


class TeamIn(BaseModel):
    email: Email


class ClosedIn(BaseModel):
    day: date
    closed: bool


class StatCard(BaseModel):
    bookings_month: int
    earned_month_cents: int
    currency: str
    rating: float | None
    review_count: int
    answer_rate: int | None
    answer_hours: float | None


class NeedCount(BaseModel):
    need: Need
    travellers: int


class TodayRow(BaseModel):
    booking_id: UUID
    kind: Literal["in", "out"]
    at: time
    guest_name: str
    room_name: str
    listing_name: str
    guests: int
    status: BookingStatus
    total_cents: int
    currency: str


class TonightCard(BaseModel):
    rooms: int
    booked: int
    arriving: int
    leaving: int
    earned_today_cents: int


class DashboardOut(BaseModel):
    tonight: TonightCard
    stats: StatCard
    fit_needs: list[NeedCount]
    tip_need: NeedCount | None
    requests: list[GuestBookingOut]
    today: list[TodayRow]
    latest_review: BizReviewOut | None
    reviews_waiting: int


class MonthBar(BaseModel):
    label: str
    cents: int


class PayoutRow(BaseModel):
    date: date
    cents: int
    sent: bool


class RefundRow(BaseModel):
    guest_name: str
    room_name: str
    check_in: date
    check_out: date
    cents: int
    why: str


class EarningsOut(BaseModel):
    currency: str
    ready_cents: int
    next_payout: date | None
    waiting_cents: int
    waiting_count: int
    month_label: str
    month_bookings: int
    month_gross_cents: int
    month_refund_cents: int
    month_refunds: list[RefundRow]
    month_fee_cents: int
    month_earn_cents: int
    fee_percent: float
    months: list[MonthBar]
    weeks: list[MonthBar]
    payouts: list[PayoutRow]
    payout: PayoutOut


# ---------- conversations ----------
class ConversationOut(BaseModel):
    id: UUID
    business_id: UUID
    business_name: str
    business_kind: Kind
    logo_url: str | None
    cover: str | None
    destination_name: str
    tag: Literal["booked", "question", "stayed"]
    context: str
    booking_id: UUID | None
    last_message: str
    last_mine: bool
    last_at: datetime
    unread: int
    muted: bool
    rating: float | None = None
    from_cents: int | None = None
    currency: str = "USD"
    answer_hours: float | None = None


class StartConversationIn(BaseModel):
    business_id: UUID


class MuteIn(BaseModel):
    muted: bool


class BizThreadOut(BaseModel):
    conversation_id: UUID
    guest_name: str
    listing_name: str
    context: str
    tag: Literal["booked", "question", "stayed"]
    booking_id: UUID | None
    last_message: str
    last_from_guest: bool
    last_at: datetime
    unread: int


# ---------- admin section ----------
AdminRange = Literal["today", "week", "month"]
AdminBizTab = Literal["waiting", "live", "suspended"]
ReportOutcome = Literal["dismiss", "warn", "suspend"]


class AdminTodo(BaseModel):
    waiting: int
    oldest_wait_hours: int | None
    reports: int
    report_note: str | None
    payouts_cents: int
    payouts_count: int
    payday: date


class AdminStats(BaseModel):
    bookings: int
    bookings_prev: int
    paid_cents: int
    fee_cents: int
    travellers: int
    businesses: int


class AdminBar(BaseModel):
    label: str
    n: int


class AdminPlace(BaseModel):
    name: str
    n: int


class AdminActivity(Out):
    who: str
    mine: bool
    text: str
    at: datetime


class AdminOverview(BaseModel):
    todo: AdminTodo
    stats: AdminStats
    bars: list[AdminBar]
    places: list[AdminPlace]
    activity: list[AdminActivity]
    fee_percent: float


class AdminBizRow(Out):
    id: UUID
    name: str
    kind: Kind
    city: str | None
    owner_name: str
    owner_email: str
    status: ListingStatus
    submitted_at: datetime | None
    verified_at: datetime | None
    waiting_hours: int | None
    photo_count: int
    reports: int
    bookings: int


class AdminBizList(BaseModel):
    counts: dict[str, int]
    items: list[AdminBizRow]


class AdminDoc(Out):
    kind: Literal["reg", "id", "tax"]
    url: str
    uploaded_at: datetime


class AdminBizDetail(AdminBizRow):
    about: str
    address: str
    phone: str
    needs_supported: list[Need]
    needs_verified: bool
    review_note: str
    photos: list[str]
    docs: list[AdminDoc]
    payout_set: bool


class AdminVerifyIn(BaseModel):
    needs_checked: bool = False


class AdminNoteIn(BaseModel):
    note: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=300)]


class AdminLine(BaseModel):
    who: str
    from_guest: bool
    body: str
    at: datetime


class AdminReportOut(Out):
    id: int
    reason: str
    created_at: datetime
    by_guest: bool
    reporter: str
    target: str
    target_kind: Literal["business", "traveller"]
    business_id: UUID | None
    lines: list[AdminLine]
    history: str
    outcome: ReportOutcome | None
    resolved_at: datetime | None
    resolved_by: str | None


class AdminReportList(BaseModel):
    open: int
    items: list[AdminReportOut]


class AdminResolveIn(BaseModel):
    outcome: ReportOutcome
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""


class AdminBookingRow(Out):
    id: UUID
    ref: str
    guest: str
    place: str
    check_in: date
    check_out: date
    total_cents: int
    refund_cents: int
    currency: str
    status: BookingStatus


class AdminEvent(Out):
    text: str
    at: datetime


class AdminBookingDetail(AdminBookingRow):
    guest_email: str
    place_id: UUID
    fee_cents: int
    payout_cents: int
    paid_with: str | None
    events: list[AdminEvent]
    can_refund: bool
    refundable_cents: int


class AdminRefundIn(BaseModel):
    amount_cents: int = Field(gt=0)
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""


class AdminPayoutRow(BaseModel):
    owner_id: UUID
    name: str
    to: str
    cents: int = Field(description="In US cents, to add up across places")
    local: str = Field(default="", description='What the place gets in its own money, e.g. "KES 45,000"')
    payday: date
    sent: bool
    sent_at: datetime | None


class AdminPayouts(BaseModel):
    payday: date
    due_cents: int
    items: list[AdminPayoutRow]
    test_mode: bool


class AdminPayoutIn(BaseModel):
    owner_id: UUID
    payday: date
    sent: bool = True


class AdminPerson(Out):
    id: UUID
    name: str
    email: str
    level: Literal["owner", "support"]
    last_seen_at: datetime | None
    me: bool
    active: bool


# ---------- admin tools: destinations ----------
DestStatus = Literal["draft", "soon", "live"]
GoodFor = Literal["families", "couples", "solo_women", "friends", "older", "stepfree"]
Safety = Literal["normal", "care", "avoid"]
SmallText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


class AdminSpotOut(BaseModel):
    """A thing to do, or a photo spot with an example picture and its own pin on the map, as admin sees it."""

    id: int | None = None
    kind: Literal["todo", "photo"] = "todo"
    tag: str = ""
    name: str
    note: str = ""
    best_time: str = ""
    photo_url: str = ""
    lat: float | None = None
    lng: float | None = None


class AdminSpot(BaseModel):
    """A thing to do, or a photo spot with an example picture and its own pin on the map."""

    id: int | None = None
    kind: Literal["todo", "photo"] = "todo"
    tag: Annotated[str, StringConstraints(strip_whitespace=True, max_length=30)] = ""
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    note: SmallText = ""
    best_time: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""
    photo_url: Annotated[str, StringConstraints(pattern=r"^(|/media/[A-Za-z0-9_-]{16,64}\.(jpg|png|webp))$")] = ""
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def _photo_spots_have_a_picture(self) -> "AdminSpot":
        if self.kind == "photo" and not self.photo_url:
            raise ValueError(f"Add a photo for the photo spot {self.name}")
        if (self.lat is None) != (self.lng is None):
            raise ValueError("A spot's map pin needs both numbers")
        return self


class DayCost(BaseModel):
    """A day's spending per person, not counting the stay, in the destination's own money."""

    budget: float = Field(gt=0, le=100_000_000)
    mid: float = Field(gt=0, le=100_000_000)
    comfort: float = Field(gt=0, le=100_000_000)

    @model_validator(mode="after")
    def _in_order(self) -> "DayCost":
        if not self.budget <= self.mid <= self.comfort:
            raise ValueError("Budget should be the lowest daily cost and comfortable the highest.")
        return self


class AdminDestIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
    country: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
    region: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    opens_on: date | None = None
    tagline: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    summary: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1200)] = ""
    interests: list[Interest] = Field(default_factory=list, max_length=4)
    good_for: list[GoodFor] = Field(default_factory=list)
    months: list[Annotated[int, Field(ge=1, le=12)]] = Field(default_factory=list)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    weather: SmallText = ""
    plugs: SmallText = ""
    currency: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^([A-Za-z]{3})?$")] = ""
    per_usd: float | None = Field(default=None, gt=0, le=1_000_000, description="Local money for 1 US dollar")
    pay_with: SmallText = ""
    language: SmallText = ""
    hello: SmallText = ""
    getting_there: SmallText = ""
    entry: SmallText = ""
    safety: Safety = "normal"
    prices: list[PriceGroup] = Field(default_factory=list, max_length=12)
    emergency: list[Emergency] = Field(default_factory=list, max_length=8)
    spots: list[AdminSpot] = Field(default_factory=list, max_length=30)
    avoid_months: list[Annotated[int, Field(ge=1, le=12)]] = Field(default_factory=list)
    day_cost: "DayCost | None" = None
    # None keeps the tags already saved (older apps don't send them).
    tags: list[str] | None = Field(default=None, max_length=98)

    @field_validator("tags")
    @classmethod
    def _known_tags(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        from .tag_catalogue import ALL_TAGS

        bad = [t for t in v if t not in ALL_TAGS]
        if bad:
            raise ValueError(f"Unknown tag: {', '.join(bad[:3])}")
        return list(dict.fromkeys(v))

    @field_validator("interests", "good_for", "months", "avoid_months")
    @classmethod
    def _unique(cls, v: list) -> list:
        return list(dict.fromkeys(v))

    @model_validator(mode="after")
    def _pin(self) -> AdminDestIn:
        if (self.lat is None) != (self.lng is None):
            raise ValueError("Give both latitude and longitude, or neither.")
        if set(self.months) & set(self.avoid_months):
            raise ValueError("A month can't be both a great month and one to avoid.")
        return self


class AdminDestCheck(BaseModel):
    key: str
    label: str
    done: bool
    optional: bool = False
    step: int


class AdminDestRow(Out):
    slug: str
    name: str
    country: str
    status: DestStatus
    opens_on: date | None
    cover_url: str | None
    places: int
    photo_count: int
    followers: int


class AdminDestDetail(AdminDestIn):
    spots: list[AdminSpotOut] = Field(default_factory=list)  # type: ignore[assignment]
    slug: str
    status: DestStatus
    photos: list[DestPhoto]
    places: int
    followers: int
    interested: int = Field(description="Travellers whose interests match this destination")
    shown_at: datetime | None
    live_at: datetime | None
    announced_at: datetime | None
    checks: list[AdminDestCheck]


class AdminPublishIn(BaseModel):
    status: DestStatus
    notify: bool = False


class AdminDestPhotoIn(PhotoUploadIn):
    caption: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    credit: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""


class AdminPhotoEditIn(BaseModel):
    caption: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    credit: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""


class AdminOrderIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=30)


# ---------- disputes ----------
DisputeReason = Literal["not_as_shown", "dirty", "unsafe", "closed", "charged_more", "other"]
DisputeOutcome = Literal["guest", "split", "place", "custom"]
MediaPath = Annotated[str, StringConstraints(pattern=r"^/media/[A-Za-z0-9_-]{16,64}\.(jpg|png|webp)$")]


class DisputeIn(BaseModel):
    reason: DisputeReason
    ask: Literal["full", "part"] = "full"
    ask_cents: int | None = Field(default=None, gt=0)
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=1000)]
    photos: list[MediaPath] = Field(default_factory=list, max_length=4)


class DisputeAnswerIn(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=1000)]
    offer_cents: int | None = Field(default=None, ge=0)
    photos: list[MediaPath] = Field(default_factory=list, max_length=4)


class DisputeOut(Out):
    id: int
    status: Literal["open", "answered", "decided", "withdrawn"]
    reason: DisputeReason
    ask: Literal["full", "part"]
    ask_cents: int | None
    guest_text: str
    guest_photos: list[str]
    place_text: str
    place_offer_cents: int | None
    place_photos: list[str]
    outcome: DisputeOutcome | None
    refund_cents: int
    decision_note: str
    currency: str
    total_cents: int
    created_at: datetime
    answered_at: datetime | None
    decided_at: datetime | None


class UploadOut(BaseModel):
    url: str


class AdminDisputeRow(Out):
    id: int
    booking_id: UUID
    ref: str
    guest: str
    place: str
    reason: DisputeReason
    status: Literal["open", "answered", "decided", "withdrawn"]
    held_cents: int
    currency: str = "USD"
    ask: Literal["full", "part"]
    ask_cents: int | None
    outcome: DisputeOutcome | None
    refund_cents: int
    created_at: datetime
    decided_at: datetime | None


class AdminDisputeList(BaseModel):
    held_cents: int
    open: int
    decided: int
    items: list[AdminDisputeRow]


class AdminDisputeDetail(AdminDisputeRow):
    business_id: UUID
    check_in: date
    check_out: date
    currency: str
    total_cents: int
    fee_cents: int
    payout_cents: int
    room_name: str
    room_price_cents: int
    guest_note: str
    place_note: str
    guest_text: str
    guest_photos: list[str]
    place_text: str
    place_offer_cents: int | None
    place_photos: list[str]
    payer: Literal["place", "romoa"] | None
    decision_note: str
    decided_by: str | None
    fee_percent: float
    lines: list[AdminLine]
    events: list[AdminEvent]


class AdminDecideIn(BaseModel):
    outcome: DisputeOutcome
    refund_cents: int = Field(ge=0)
    payer: Literal["place", "romoa"] = "place"
    note: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=600)]


# ---------- help desk ----------
HelpKind = Literal["booking", "payment", "account", "listing", "other"]


HelpMode = Literal["question", "complaint"]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)]


class HelpIn(BaseModel):
    kind: HelpKind
    subject: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=2000)]
    booking_ref: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, max_length=20)] = ""
    mode: HelpMode = "question"
    topic: ShortText = ""
    wants: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = ""
    urgent: bool = False
    photos: list[MediaPath] = Field(default_factory=list, max_length=6)

    @model_validator(mode="after")
    def _only_complaints_are_urgent(self) -> "HelpIn":
        if self.mode == "question":
            self.urgent, self.wants, self.photos = False, "", []
        return self


class HelpMessageIn(BaseModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class HelpMsg(Out):
    id: int
    who: str
    from_staff: bool
    mine: bool
    body: str
    at: datetime


class HelpTicketOut(Out):
    id: int
    kind: HelpKind
    subject: str
    booking_ref: str
    status: Literal["open", "solved"]
    mode: HelpMode = "question"
    topic: str = ""
    wants: str = ""
    urgent: bool = False
    photos: list[str] = Field(default_factory=list)
    created_at: datetime
    last_at: datetime
    last_from_staff: bool
    messages: list[HelpMsg] = Field(default_factory=list)


class AdminHelpRow(Out):
    id: int
    kind: HelpKind
    subject: str
    mode: HelpMode = "question"
    topic: str = ""
    wants: str = ""
    urgent: bool = False
    photos: list[str] = Field(default_factory=list)
    about: str = Field(default="", description="The place or guest the complaint is about, from the booking")
    phone: str = ""
    name: str
    who: Literal["Traveller", "Business"]
    booking_ref: str
    status: Literal["open", "solved"]
    created_at: datetime
    last_at: datetime
    waiting: bool = Field(description="The last message is from the person, so they are waiting for Romoa")
    assigned_to_me: bool
    assigned_name: str | None
    preview: str


class AdminHelpList(BaseModel):
    open: int
    complaints: int = 0
    urgent: int = 0
    mine: int
    solved_today: int
    first_reply_minutes: int | None
    items: list[AdminHelpRow]


class AdminHelpDetail(AdminHelpRow):
    user_id: UUID
    email: str
    messages: list[HelpMsg]


class AdminHelpReplyIn(HelpMessageIn):
    solve: bool = False


# ---------- people ----------
PeopleTab = Literal["travellers", "business", "flagged"]


class AdminPersonRow(Out):
    id: UUID
    name: str
    email: str
    role: Role
    business_name: str | None
    city: str | None
    created_at: datetime
    suspended: bool
    warned: bool
    reports: int
    bookings: int


class AdminSignal(BaseModel):
    text: str
    tone: Literal["green", "amber", "red"]


class AdminPersonDetail(AdminPersonRow):
    phone: str | None
    email_verified: bool
    warning: str
    warned_at: datetime | None
    suspended_at: datetime | None
    trips: int
    places: int
    refunds: int
    disputes: int
    signals: list[AdminSignal]


# ---------- place health ----------
class AdminHealthPart(BaseModel):
    label: str
    weight: int
    score: int
    note: str


class AdminHealthRow(BaseModel):
    id: UUID
    name: str
    kind: Kind
    city: str | None
    status: ListingStatus
    score: int
    why: str
    tip: str
    parts: list[AdminHealthPart]
    warned_at: datetime | None


class AdminHealthBand(BaseModel):
    label: str
    n: int


class AdminHealth(BaseModel):
    average: int | None
    live: int
    bands: list[AdminHealthBand]
    items: list[AdminHealthRow]


# ---------- money ----------
class AdminMoneyPlace(BaseModel):
    business_id: UUID
    name: str
    bookings: int
    held_cents: int
    fee_cents: int
    gets_cents: int
    when: str
    flag: Literal["ok", "hold", "details"]


class AdminMoneyDay(BaseModel):
    payday: date
    cents: int


class AdminMoneyMonth(BaseModel):
    label: str
    cents: int


class AdminMoney(BaseModel):
    holding_cents: int
    holding_count: int
    to_places_cents: int
    fee_cents: int
    on_hold_cents: int
    on_hold_count: int
    fee_percent: float
    places: list[AdminMoneyPlace]
    upcoming: list[AdminMoneyDay]
    months: list[AdminMoneyMonth]
    payouts: AdminPayouts
    test_mode: bool


# ---------- travel alerts ----------
AlertKind = Literal["safety", "weather", "info"]


class AlertReach(BaseModel):
    now: int
    soon: int
    biz: int


class AlertIn(BaseModel):
    destination_slug: str
    kind: AlertKind
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=180)]
    to_now: bool = True
    to_soon: bool = True
    to_biz: bool = False


class AlertOut(Out):
    id: int
    destination: str
    kind: AlertKind
    body: str
    reach: int
    read_pct: int | None
    created_at: datetime
    sent_by: str | None


# ---------- analytics ----------
class AdminHead(BaseModel):
    label: str
    value: str
    note: str


class AdminSignupDay(BaseModel):
    label: str
    travellers: int
    businesses: int


class AdminCount(BaseModel):
    label: str
    n: int


class AdminAnalytics(BaseModel):
    heads: list[AdminHead]
    signups: list[AdminSignupDay]
    funnel: list[AdminCount]
    needs: list[AdminCount]
    travellers_with_needs: int
    destinations: list[AdminCount]
    saved: list[AdminCount]
    repeat_pct: int | None
    cancel_pct: int | None


# ---------- the admin's day ----------
class AdminTopDispute(BaseModel):
    id: int
    title: str
    quote: str
    both_answered: bool


class AdminLowPlace(BaseModel):
    id: UUID
    name: str
    score: int


class AdminToday(BaseModel):
    holding_cents: int
    holding_count: int
    payday: date
    fee_cents: int
    on_hold_cents: int
    to_places_pct: int
    disputes: int
    disputes_held_cents: int
    top_dispute: AdminTopDispute | None
    reports: int
    report_age: str | None
    waiting: int
    oldest_wait_hours: int | None
    help_open: int
    first_reply_minutes: int | None
    travellers: int
    destinations: int
    drafts: int
    flagged: int
    last_alert: str | None
    health_average: int | None
    health_low: list[AdminLowPlace]


# ---------- business tools: calendar, deals, updates, views, money ----------
DealKind = Literal["long_stay", "early_bird", "last_minute"]
UpdateKind = Literal["news", "event", "offer", "closed", "full"]


class DealTag(BaseModel):
    kind: DealKind
    pct: int
    rule: int
    label: str


class StayUpdate(BaseModel):
    id: int
    kind: UpdateKind
    body: str
    full_from: date | None = None
    full_to: date | None = None
    next_free: date | None = None
    show_until: date | None = None
    created_at: datetime


class CalendarRoom(BaseModel):
    id: UUID
    name: str
    price_cents: int


class CalendarDay(BaseModel):
    day: date
    state: Literal["booked", "closed", "place_closed", "full", "empty", "past"]
    price_cents: int
    guest_name: str = ""
    booking_id: UUID | None = None
    first: bool = False
    nights: int = 0
    check_in: date | None = None
    check_out: date | None = None
    needs: list[str] = Field(default_factory=list)


class Pricing(BaseModel):
    weekend_pct: int = Field(ge=0, le=100)
    season_pct: int = Field(ge=0, le=100)
    season_from: Annotated[str, StringConstraints(pattern=r"^\d\d-\d\d$")]
    season_to: Annotated[str, StringConstraints(pattern=r"^\d\d-\d\d$")]


class CalendarOut(BaseModel):
    listing_id: UUID
    currency: str
    rooms: list[CalendarRoom]
    room_id: UUID | None
    month: str
    days: list[CalendarDay]
    booked: int
    empty: int
    closed: int
    pricing: Pricing


class RoomClosedIn(BaseModel):
    day: date
    closed: bool


class DealIn(BaseModel):
    kind: DealKind
    is_on: bool
    pct: int = Field(ge=5, le=50)
    rule: int = Field(ge=1, le=180)


class DealOut(DealIn):
    label: str
    used: int = Field(default=0, description="Bookings this month that got this deal")


class DealsIn(BaseModel):
    deals: list[DealIn] = Field(min_length=1, max_length=3)


class UpdateIn(BaseModel):
    kind: UpdateKind
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=400)]
    days: int = Field(default=14, ge=1, le=90, description="How many days to show it")
    notify: bool = False
    full_from: date | None = None
    full_to: date | None = None

    @model_validator(mode="after")
    def _full_needs_dates(self) -> "UpdateIn":
        if self.kind == "full":
            if not self.full_from or not self.full_to or self.full_to < self.full_from:
                raise ValueError("Pick the dates you are fully booked")
            if (self.full_to - self.full_from).days > 90:
                raise ValueError("Fully booked can cover up to 90 days at a time")
        return self


class UpdateOut(BaseModel):
    id: int
    kind: UpdateKind
    body: str
    full_from: date | None
    full_to: date | None
    show_until: date
    notify: bool
    seen: int
    live: bool
    created_at: datetime


class FunnelOut(BaseModel):
    seen: int
    opened: int
    saved: int
    booked: int


class DayCount(BaseModel):
    day: date
    opened: int


class SourceShare(BaseModel):
    source: Literal["search", "explore", "map", "fit", "other"]
    pct: int


class CompareRow(BaseModel):
    key: Literal["price", "rating", "answer", "photos", "booked"]
    label: str
    you: str
    area: str
    you_pos: int = Field(ge=0, le=100)
    area_pos: int = Field(ge=0, le=100)
    verdict: Literal["better", "behind", "same", "value"]


class TipOut(BaseModel):
    key: str
    title: str
    why: str


class InsightsOut(BaseModel):
    listing_id: UUID
    period: Literal["this", "last"]
    label: str
    funnel: FunnelOut
    change_pct: int | None
    days: list[DayCount]
    sources: list[SourceShare]
    peers: int
    area: str
    compare: list[CompareRow]
    tips: list[TipOut]


class MoneyRow(BaseModel):
    ref: str
    guest_name: str
    what: str
    state: Literal["held", "hold", "ready", "paid"]
    paid_cents: int
    fee_cents: int
    you_cents: int
    release_on: date | None = None
    note: str = ""


class MoneyPot(BaseModel):
    key: Literal["held", "ready", "paid"]
    cents: int
    count: int


class MoneyOut(BaseModel):
    currency: str
    month_label: str
    month_earn_cents: int
    month_bookings: int
    fee_percent: float
    pots: list[MoneyPot]
    rows: list[MoneyRow]
    next_payout: date | None
    payout: PayoutOut


CalendarOut.model_rebuild()
StayDetail.model_rebuild()


# ---------- messages from Romoa ----------
class RomoaMessageIn(BaseModel):
    audience: Literal["travellers", "businesses", "everyone"]
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=80)]
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class RomoaMessageOut(BaseModel):
    id: int
    audience: Literal["travellers", "businesses", "everyone"]
    title: str
    body: str
    sent_at: datetime
    read: bool


class RomoaMessageAdminOut(BaseModel):
    id: int
    audience: Literal["travellers", "businesses", "everyone"]
    title: str
    body: str
    sent_at: datetime
    withdrawn_at: datetime | None
    sent_by: str | None
    reach: int = Field(description="People in this audience now")
    reads: int = Field(description="People who opened it")
