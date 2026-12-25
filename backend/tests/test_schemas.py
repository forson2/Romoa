from datetime import date

import pytest
from pydantic import ValidationError

from app.schemas import BookingIn, ListingUpdate, ProfileIn, RegisterIn


def test_register_normalises_email():
    r = RegisterIn(email="  Amina@Example.COM ", password="long-enough", full_name=" Amina ")
    assert r.email == "amina@example.com"
    assert r.full_name == "Amina"
    assert r.account == "traveller"


@pytest.mark.parametrize("email", ["no-at-sign", "a@b", "a b@c.io"])
def test_register_rejects_bad_email(email):
    with pytest.raises(ValidationError):
        RegisterIn(email=email, password="long-enough", full_name="A")


def test_register_cannot_ask_for_admin():
    with pytest.raises(ValidationError):
        RegisterIn(email="a@b.io", password="long-enough", full_name="A", account="admin")


def test_needs_are_checked_and_deduplicated():
    assert ProfileIn(needs=["kids", "halal", "kids"]).needs == ["kids", "halal"]
    with pytest.raises(ValidationError):
        ProfileIn(needs=["flying"])


def test_booking_dates_must_be_in_order():
    ok = BookingIn(room_id="00000000-0000-0000-0000-000000000001", check_in=date(2030, 1, 1), check_out=date(2030, 1, 3), guests=2)
    assert ok.extras == []
    with pytest.raises(ValidationError):
        BookingIn(room_id="00000000-0000-0000-0000-000000000001", check_in=date(2030, 1, 3), check_out=date(2030, 1, 3), guests=2)


def test_listing_coordinates_come_in_pairs():
    with pytest.raises(ValidationError):
        ListingUpdate(lat=1.0)
    assert ListingUpdate(lat=1.0, lng=2.0).lng == 2.0


def test_photos_must_be_https():
    from app.schemas import PhotoIn

    with pytest.raises(ValidationError):
        PhotoIn(url="http://insecure.example/a.jpg")
    assert PhotoIn(url="https://cdn.example/a.jpg").position == 0


def test_password_needs_a_number_or_symbol():
    with pytest.raises(ValidationError):
        RegisterIn(email="a@b.io", password="onlyletters", full_name="A")
    assert RegisterIn(email="a@b.io", password="letters-1", full_name="A").password == "letters-1"


def test_verification_code_is_six_digits():
    from app.schemas import VerifyEmailIn

    assert VerifyEmailIn(code=" 012345 ").code == "012345"
    for bad in ["12345", "1234567", "12a456", ""]:
        with pytest.raises(ValidationError):
            VerifyEmailIn(code=bad)


def test_onboarding_profile_fields():
    p = ProfileIn(interests=["beach", "spa", "beach"], budget="mid", needs=["gluten", "pets", "photo"], business_kind="lodge")
    assert p.interests == ["beach", "spa"]
    assert p.needs == ["gluten", "pets", "photo"]
    with pytest.raises(ValidationError):
        ProfileIn(interests=["shopping"])
    with pytest.raises(ValidationError):
        ProfileIn(budget="cheap")


def test_new_businesses_are_stays_with_extras():
    from app.schemas import ListingCreate, StartIn

    s = StartIn(kind="villa", name="Blue Villa", destination_slug="diani", extras=[{"name": "Airport pickup", "price_cents": 2500}])
    assert s.extras[0].name == "Airport pickup"
    for kind in ("driver", "spa", "guide", "chef", "photographer"):
        with pytest.raises(ValidationError):
            StartIn(kind=kind, name="Some name", destination_slug="diani")
        with pytest.raises(ValidationError):
            ListingCreate(kind=kind, name="Some name")
