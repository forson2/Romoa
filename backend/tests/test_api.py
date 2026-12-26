"""End-to-end API tests. They need the packages in requirements-dev.txt and an empty test database:

    ROMOA_TEST_DATABASE_URL=postgresql://romoa:romoa@localhost:5432/romoa_test pytest

The test database is wiped and rebuilt at the start of the run.
"""

from __future__ import annotations

import base64
import os
from datetime import date, timedelta

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")
psycopg = pytest.importorskip("psycopg")
pytest.importorskip("psycopg_pool")

TEST_DB = os.environ.get("ROMOA_TEST_DATABASE_URL")
if not TEST_DB:
    pytest.skip("Set ROMOA_TEST_DATABASE_URL to run the API tests.", allow_module_level=True)

os.environ["ROMOA_DATABASE_URL"] = TEST_DB
os.environ.setdefault("ROMOA_JWT_SECRET", "test-secret-that-is-long-enough-1234567890")
os.environ["ROMOA_ALLOW_TEST_PAYMENTS"] = "true"

from fastapi.testclient import TestClient  # noqa: E402

from app.migrate import migrate  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.seed import seed  # noqa: E402

TODAY = date.today()


@pytest.fixture(scope="session")
def client():
    with psycopg.connect(TEST_DB, autocommit=True) as conn:
        conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
    migrate(TEST_DB)
    seed(TEST_DB)
    with psycopg.connect(TEST_DB) as conn:
        conn.execute(
            "INSERT INTO users (email, full_name, password_hash, role, admin_level) VALUES ('boss@test.io', 'Boss', %s, 'admin', 'owner')",
            (hash_password("admin-password"),),
        )
    from app.main import app

    with TestClient(app) as c:
        yield c


def signin(client, email, password):
    r = client.post("/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="session")
def amina(client):
    return signin(client, "amina@demo.romoa.app", "romoa-demo-2026")


def admin_signin(client, email, password):
    """Admins: password first, then the 6-digit code from their email."""
    import app.routers.auth as auth

    codes: list[str] = []
    original = auth.send_admin_code
    auth.send_admin_code = lambda to, name, code: codes.append(code)
    try:
        step = client.post("/auth/login", json={"email": email, "password": password}).json()
        assert step["needs_code"] is True
        r = client.post("/auth/admin/verify", json={"code": codes[-1]}, headers={"Authorization": f"Bearer {step['access_token']}"})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}
    finally:
        auth.send_admin_code = original


@pytest.fixture(scope="session")
def admin(client):
    return admin_signin(client, "boss@test.io", "admin-password")


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_register_login_and_profile(client):
    r = client.post("/auth/register", json={"email": "New@Test.io", "password": "pass-1234", "full_name": "New"})
    assert r.status_code == 201
    assert r.json()["user"]["email"] == "new@test.io"
    assert (
        client.post("/auth/register", json={"email": "new@test.io", "password": "pass-1234", "full_name": "X"}).json()["error"]["code"]
        == "email_taken"
    )
    assert client.post("/auth/login", json={"email": "new@test.io", "password": "nope"}).status_code == 401
    h = signin(client, "new@test.io", "pass-1234")
    me = client.patch("/me", json={"needs": ["vegan", "quiet", "vegan"]}, headers=h).json()
    assert me["needs"] == ["vegan", "quiet"]
    assert client.get("/me").json()["error"]["code"] == "not_signed_in"
    assert client.get("/me", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_email_verification(client, monkeypatch):
    sent: list[str] = []
    monkeypatch.setattr("app.routers.auth.send_code", lambda to, name, code: sent.append(code))
    r = client.post("/auth/register", json={"email": "verify@test.io", "password": "pass-1234", "full_name": "Vera Test"})
    assert r.status_code == 201 and r.json()["user"]["email_verified"] is False
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert len(sent) == 1 and len(sent[0]) == 6

    # Booking waits for a verified email.
    stay = _kaede(client)
    room = stay["rooms"][0]
    booking = {
        "room_id": room["id"],
        "check_in": str(TODAY + timedelta(days=20)),
        "check_out": str(TODAY + timedelta(days=21)),
        "guests": 1,
    }
    assert client.post("/bookings", json=booking, headers=h).json()["error"]["code"] == "email_not_verified"

    wrong = "000000" if sent[0] != "000000" else "111111"
    r = client.post("/auth/verify-email", json={"code": wrong}, headers=h)
    assert r.status_code == 400 and r.json()["error"]["code"] == "wrong_code"
    assert client.post("/auth/resend-code", headers=h).json()["error"]["code"] == "resend_too_soon"

    # Fix a typo in the email: a new code goes to the new address and the old one stops working.
    r = client.post("/auth/change-email", json={"email": "Vera@Test.io"}, headers=h)
    assert r.status_code == 200 and r.json()["email"] == "vera@test.io"
    assert len(sent) == 2
    if sent[0] != sent[1]:
        assert client.post("/auth/verify-email", json={"code": sent[0]}, headers=h).json()["error"]["code"] == "wrong_code"
    r = client.post("/auth/verify-email", json={"code": sent[1]}, headers=h)
    assert r.status_code == 200 and r.json()["email_verified"] is True
    assert client.post("/auth/verify-email", json={"code": sent[1]}, headers=h).json()["error"]["code"] == "already_verified"
    assert client.post("/bookings", json=booking, headers=h).status_code == 201


def test_too_many_wrong_codes(client, monkeypatch):
    sent: list[str] = []
    monkeypatch.setattr("app.routers.auth.send_code", lambda to, name, code: sent.append(code))
    r = client.post("/auth/register", json={"email": "tries@test.io", "password": "pass-1234", "full_name": "Tries"})
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    wrong = "000000" if sent[0] != "000000" else "111111"
    for _ in range(5):
        assert client.post("/auth/verify-email", json={"code": wrong}, headers=h).json()["error"]["code"] == "wrong_code"
    r = client.post("/auth/verify-email", json={"code": sent[0]}, headers=h)
    assert r.status_code == 429 and r.json()["error"]["code"] == "too_many_attempts"


def test_onboarding_profile(client):
    r = client.post(
        "/auth/register", json={"email": "biz@test.io", "password": "pass-1234", "full_name": "Biz Owner", "account": "business"}
    )
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    me = client.patch(
        "/me", headers=h, json={"business_name": "Coral Bay", "business_kind": "lodge", "city": "Mombasa", "phone": "+254 700 000000"}
    ).json()
    assert (me["business_name"], me["business_kind"], me["city"]) == ("Coral Bay", "lodge", "Mombasa")
    me = client.patch("/me", headers=h, json={"interests": ["beach", "spa"], "budget": "mid", "needs": ["gluten", "pets"]}).json()
    assert me["interests"] == ["beach", "spa"] and me["budget"] == "mid" and me["needs"] == ["gluten", "pets"]


def test_validation_errors_have_one_shape(client):
    r = client.post("/auth/register", json={"email": "bad", "password": "x", "full_name": ""})
    assert r.status_code == 422
    body = r.json()["error"]
    assert body["code"] == "invalid_input"
    assert {f["field"] for f in body["fields"]} >= {"email", "password", "full_name"}


def test_destinations_and_fit_ranking(client, amina):
    slugs = [d["slug"] for d in client.get("/destinations").json()]
    assert sorted(slugs) == ["kyoto", "lisbon", "mombasa", "zanzibar"]  # trending order varies with bookings
    detail = client.get("/destinations/kyoto").json()
    assert detail["emergency"][0] == {"label": "Police", "number": "110"}
    assert client.get("/destinations/atlantis").status_code == 404

    stays = client.get("/destinations/kyoto/stays", headers=amina).json()  # Amina needs kids + halal
    assert [s["name"] for s in stays] == ["Kaede House", "Gion Garden Inn"]
    assert [s["fit"] for s in stays] == [100, 55]
    anon = client.get("/destinations/kyoto/stays").json()
    assert all(s["fit"] is None for s in anon)
    vegan = client.get("/destinations/kyoto/stays?needs=vegan").json()
    assert vegan[0]["name"] == "Gion Garden Inn"


def test_nearby(client):
    near = client.get("/stays/nearby", params={"lat": -4.05, "lng": 39.70, "km": 10}).json()
    assert {s["name"] for s in near} == {"Nyali Shore Hotel", "Old Town Courtyard"}
    assert all(s["distance_km"] is not None for s in near)
    assert client.get("/stays/nearby", params={"lat": 0, "lng": 0, "km": 99}).status_code == 422


def _kaede(client, headers=None):
    stay = client.get("/destinations/kyoto/stays").json()[0]
    return client.get(f"/stays/{stay['id']}", headers=headers or {}).json()


def test_stay_detail_and_availability(client, amina):
    stay = _kaede(client, amina)
    assert stay["fit"] == 100
    assert stay["fit_items"] == [{"need": "kids", "met": True}, {"need": "halal", "met": True}]
    assert len(stay["rooms"]) == 2 and len(stay["extras"]) == 2
    ci, co = TODAY + timedelta(days=30), TODAY + timedelta(days=33)
    av = client.get(f"/stays/{stay['id']}/availability", params={"check_in": ci, "check_out": co}).json()
    family = next(r for r in av if r["name"] == "Family garden room")
    assert family["free"] == 3 and family["nights"] == 3 and family["stay_cents"] == 55500


def test_booking_flow_pay_and_cancel(client, amina):
    stay = _kaede(client)
    room = next(r for r in stay["rooms"] if r["name"] == "Family garden room")
    spa = next(e for e in stay["extras"] if e["name"] == "Spa & massage")
    body = {
        "room_id": room["id"],
        "check_in": str(TODAY + timedelta(days=20)),
        "check_out": str(TODAY + timedelta(days=23)),
        "guests": 3,
        "extras": [spa["id"]],
    }
    r = client.post("/bookings", json=body, headers=amina)
    assert r.status_code == 201, r.text
    bk = r.json()
    assert bk["status"] == "pending_payment"
    assert bk["total_cents"] == 18500 * 3 + 6000
    assert bk["extras"][0]["name"] == "Spa & massage"

    paid = client.post(f"/bookings/{bk['id']}/pay-test", headers=amina).json()
    assert paid["status"] == "held"
    assert [e["to_status"] for e in paid["events"]] == ["pending_payment", "held"]

    cancelled = client.post(f"/bookings/{bk['id']}/cancel", headers=amina).json()
    assert cancelled["status"] == "cancelled"
    assert cancelled["refund_cents"] == cancelled["total_cents"]  # 20 days ahead: full refund
    again = client.post(f"/bookings/{bk['id']}/cancel", headers=amina)
    assert again.status_code == 409 and again.json()["error"]["code"] == "invalid_state"
    assert any(b["id"] == bk["id"] for b in client.get("/bookings", headers=amina).json())


def test_booking_rules_reach_the_api(client, amina):
    stay = _kaede(client)
    room = next(r for r in stay["rooms"] if r["name"] == "Tatami double")
    base = {"room_id": room["id"], "check_in": str(TODAY + timedelta(days=5)), "check_out": str(TODAY + timedelta(days=6))}
    r = client.post("/bookings", json={**base, "guests": 3}, headers=amina)
    assert r.status_code == 422 and r.json()["error"]["code"] == "too_many_guests"
    r = client.post("/bookings", json={**base, "guests": 1}, headers=amina)
    assert r.status_code == 201
    other = client.post("/auth/register", json={"email": "other@test.io", "password": "pass-1234", "full_name": "O"}).json()
    oh = {"Authorization": f"Bearer {other['access_token']}"}
    assert client.get(f"/bookings/{r.json()['id']}", headers=oh).status_code == 404  # cannot see someone else's
    assert client.post("/bookings", json={**base, "guests": 1}).status_code == 401


def test_business_listing_to_booking(client, admin, amina):
    reg = client.post(
        "/auth/register", json={"email": "host@test.io", "password": "pass-1234", "full_name": "Host", "account": "business"}
    ).json()
    h = {"Authorization": f"Bearer {reg['access_token']}"}
    assert client.post("/business/listings", json={"kind": "hotel", "name": "X"}, headers=amina).status_code == 403

    listing = client.post(
        "/business/listings", json={"kind": "hotel", "name": "Paje Palms", "destination_slug": "zanzibar"}, headers=h
    ).json()
    lid = listing["id"]
    assert listing["status"] == "draft"
    r = client.post(f"/business/listings/{lid}/submit", headers=h)
    assert r.status_code == 422 and r.json()["error"]["code"] == "listing_incomplete"

    client.patch(
        f"/business/listings/{lid}",
        headers=h,
        json={
            "about": "Palm-shaded rooms right on the beach.",
            "lat": -6.27,
            "lng": 39.53,
            "needs_supported": ["kids", "halal"],
            "cancellation": "free_7_days",
        },
    )
    client.post(f"/business/listings/{lid}/photos", json={"url": "https://cdn.example/p.jpg"}, headers=h)
    room = client.post(f"/business/listings/{lid}/rooms", headers=h, json={"name": "Palm room", "sleeps": 3, "price_cents": 8000}).json()
    client.post(f"/business/listings/{lid}/extras", json={"name": "Breakfast", "price_cents": 1000}, headers=h)
    assert client.get(f"/stays/{lid}").status_code == 404  # not public yet
    assert client.get(f"/stays/{lid}", headers=h).status_code == 200  # the owner can preview

    assert client.post(f"/business/listings/{lid}/submit", headers=h).json()["status"] == "pending_review"
    queue = client.get("/admin/listings", headers=admin).json()
    assert any(item["id"] == lid for item in queue)
    assert client.get("/admin/listings", headers=h).status_code == 403
    verified = client.post(f"/admin/listings/{lid}/verify", json={"needs_checked": True}, headers=admin).json()
    assert verified["status"] == "verified" and verified["needs_verified"] is True

    bk = client.post(
        "/bookings",
        headers=amina,
        json={"room_id": room["id"], "check_in": str(TODAY), "check_out": str(TODAY + timedelta(days=2)), "guests": 2},
    ).json()
    client.post(f"/bookings/{bk['id']}/pay-test", headers=amina)
    guests = client.get("/business/bookings", headers=h).json()
    assert guests[0]["guest_name"] == "Amina"
    assert guests[0]["answer_by"] and guests[0]["accepted_at"] is None  # a request waiting for an answer
    r = client.post(f"/business/bookings/{bk['id']}/check-in", json={"code": "abcd"}, headers=h)
    assert r.status_code == 422
    code = client.get(f"/bookings/{bk['id']}", headers=amina).json()["checkin_code"]
    assert client.post(f"/business/bookings/{bk['id']}/check-in", json={"code": code}, headers=h).json()["status"] == "checked_in"
    r = client.post(f"/business/bookings/{bk['id']}/complete", headers=h)
    assert r.status_code == 409 and r.json()["error"]["code"] == "too_early"

    refunded = client.post(f"/admin/bookings/{bk['id']}/refund", json={"note": "Test"}, headers=admin).json()
    assert refunded["status"] == "refunded" and refunded["payout_cents"] == 0


def test_admin_fee_setting(client, admin):
    assert client.get("/admin/settings/fee", headers=admin).json() == {"bps": 1000, "percent": 10.0}
    assert client.put("/admin/settings/fee", json={"bps": 1200}, headers=admin).json()["percent"] == 12.0
    assert client.put("/admin/settings/fee", json={"bps": 5000}, headers=admin).status_code == 422
    client.put("/admin/settings/fee", json={"bps": 1000}, headers=admin)
    assert client.post("/admin/jobs/expire-pending", headers=admin).json()["expired"] >= 0


def test_destination_cards_for_home(client):
    rows = client.get("/destinations").json()
    assert {r["slug"] for r in rows} >= {"mombasa", "zanzibar", "kyoto", "lisbon"}
    mombasa = next(r for r in rows if r["slug"] == "mombasa")
    assert "beach" in mombasa["interests"] and mombasa["stay_count"] == 2 and mombasa["fit_count"] is None
    rows = client.get("/destinations", params={"needs": ["kids", "halal"]}).json()
    assert next(r for r in rows if r["slug"] == "mombasa")["fit_count"] == 1  # Nyali Shore meets both


def test_explore_map_services_and_reviews(client):
    mombasa = client.get("/destinations/mombasa").json()
    assert mombasa["tagline"] == "Beaches & Old Town" and mombasa["comment_count"] >= 3
    assert "kids" in mombasa["needs_available"] and mombasa["from_price_cents"] > 0

    m = client.get("/destinations/mombasa/map", params={"lat": -4.0435, "lng": 39.7137}).json()
    assert len(m["stays"]) == 2 and len(m["services"]) >= 5 and len(m["places"]) >= 4
    assert m["stays"][0]["distance_km"] is not None
    assert {p["kind"] for p in m["places"]} == {"photo", "quiet", "todo"}

    spa = next(s for s in m["services"] if s["kind"] == "spa")
    assert spa["from_price_cents"] == 3000 and spa["review_count"] == 2
    page = client.get(f"/services/{spa['id']}").json()
    assert page["tagline"] and page["extras"] and page["rooms"] == []
    assert client.get(f"/stays/{spa['id']}").status_code == 404  # a service is not a stay

    stay = m["stays"][0]
    reviews = client.get(f"/stays/{stay['id']}/reviews", params={"type": "family"}).json()
    assert reviews["count"] >= 1 and all(r["traveller_type"] == "family" for r in reviews["items"])


def test_likes_saves_and_comments(client, amina):
    assert client.put("/destinations/zanzibar/like").status_code == 401
    assert client.put("/destinations/zanzibar/like", headers=amina).json() == {"liked": True, "like_count": 1}
    assert client.put("/destinations/zanzibar/like", headers=amina).json()["like_count"] == 1  # once per person
    assert client.get("/destinations/zanzibar", headers=amina).json()["liked"] is True
    assert client.delete("/destinations/zanzibar/like", headers=amina).json() == {"liked": False, "like_count": 0}

    assert client.put("/destinations/zanzibar/save", headers=amina).json() == {"saved": True}
    assert client.get("/destinations/zanzibar", headers=amina).json()["saved"] is True

    c = client.post(
        "/destinations/zanzibar/comments", json={"body": "  Bring cash for the market. ", "traveller_type": "family"}, headers=amina
    )
    assert c.status_code == 201
    comment = c.json()
    assert comment["body"] == "Bring cash for the market." and comment["mine"] is True and comment["author_name"] == "Amina"
    assert client.put(f"/comments/{comment['id']}/helpful", headers=amina).json() == {"helpful": True, "helpful_count": 1}
    first = client.get("/destinations/zanzibar/comments", headers=amina).json()[0]
    assert first["id"] == comment["id"] and first["helpful"] is True
    assert client.post("/destinations/zanzibar/comments", json={"body": "   "}, headers=amina).status_code == 422
    assert client.delete(f"/comments/{comment['id']}", headers=amina).status_code == 204


def test_trip_plan(client, amina):
    start = TODAY + timedelta(days=20)
    r = client.post(
        "/trips",
        json={"destination_slug": "mombasa", "start_date": str(start), "end_date": str(start + timedelta(days=3)), "kids": 2},
        headers=amina,
    )
    assert r.status_code == 201
    trip = r.json()
    assert trip["day_count"] == 4 and trip["items"] == [] and trip["destination"]["slug"] == "mombasa"
    tid = trip["id"]

    spa = next(s for s in client.get("/destinations/mombasa/services").json() if s["kind"] == "spa")
    trip = client.post(
        f"/trips/{tid}/items", json={"day": 1, "at": "15:00", "title": "Massage", "business_id": spa["id"]}, headers=amina
    ).json()
    assert trip["items"][0]["kind"] == "service" and trip["services_cents"] == spa["from_price_cents"]
    assert client.post(f"/trips/{tid}/items", json={"day": 4, "at": "10:00", "title": "Too late"}, headers=amina).status_code == 422

    item = trip["items"][0]["id"]
    trip = client.patch(f"/trips/{tid}/items/{item}", json={"at": "16:00"}, headers=amina).json()
    assert trip["items"][0]["at"] == "16:00:00"

    trip = client.post(
        f"/trips/{tid}/plan-day", json={"day": 2, "prompt": "calm beach day, halal lunch, sunset photos"}, headers=amina
    ).json()
    day2 = [i for i in trip["items"] if i["day"] == 2]
    assert any(i["title"] == "Halal lunch nearby" for i in day2) and any(i["kind"] == "photo" for i in day2)

    trip = client.patch(f"/trips/{tid}", json={"checks": ["guide", "pack", "guide"]}, headers=amina).json()
    assert trip["checks"] == ["guide", "pack"]
    trip = client.patch(f"/trips/{tid}", json={"start_date": str(start), "end_date": str(start + timedelta(days=1))}, headers=amina).json()
    assert trip["day_count"] == 2 and all(i["day"] < 2 for i in trip["items"])  # the cut days' plans are gone

    assert any(t["id"] == tid for t in client.get("/trips", headers=amina).json())
    assert client.delete(f"/trips/{tid}", headers=amina).status_code == 204
    assert client.get(f"/trips/{tid}", headers=amina).status_code == 404


def test_ratings_and_saved(client, amina):
    kyoto = client.get("/destinations/kyoto", headers=amina).json()
    assert kyoto["rating"] is not None and kyoto["rating_count"] > 0 and kyoto["my_rating"] is None
    r = client.put("/destinations/kyoto/rating", json={"rating": 2}, headers=amina).json()
    assert r["my_rating"] == 2 and r["rating_count"] == kyoto["rating_count"] + 1
    r = client.put("/destinations/kyoto/rating", json={"rating": 5}, headers=amina).json()
    assert r["my_rating"] == 5 and r["rating_count"] == kyoto["rating_count"] + 1  # changed, not counted twice
    assert client.put("/destinations/kyoto/rating", json={"rating": 6}, headers=amina).status_code == 422
    assert client.delete("/destinations/kyoto/rating", headers=amina).json()["my_rating"] is None

    client.put("/destinations/lisbon/save", headers=amina)
    saved = client.get("/me/saved", headers=amina).json()
    assert saved[0]["kind"] == "destination" and saved[0]["id"] == "lisbon"
    client.delete("/destinations/lisbon/save", headers=amina)


def test_done_and_memories(client, amina):
    trip = client.post(
        "/trips", json={"destination_slug": "mombasa", "start_date": str(TODAY), "end_date": str(TODAY)}, headers=amina
    ).json()
    tid = trip["id"]
    trip = client.post(f"/trips/{tid}/items", json={"day": 0, "at": "18:00", "title": "Sunset"}, headers=amina).json()
    item = trip["items"][0]
    assert item["done"] is False
    trip = client.patch(f"/trips/{tid}/items/{item['id']}", json={"done": True, "memory_note": "Pink sky"}, headers=amina).json()
    assert trip["items"][0]["done"] is True and trip["items"][0]["memory_note"] == "Pink sky"

    jpeg = "/9j/4AAQSkZJRgABAQ" + "A" * 42  # base64 that starts like a JPEG
    photo = client.post("/photos", json={"content_type": "image/jpeg", "data": jpeg}, headers=amina)
    assert photo.status_code == 201
    photo = photo.json()
    assert photo["url"].startswith("/media/")
    assert client.post("/photos", json={"content_type": "image/png", "data": jpeg}, headers=amina).status_code == 422

    body = {
        "mood": "amazing",
        "story": "Best day",
        "photo_ids": [photo["id"]],
        "cover_photo_id": photo["id"],
        "moment_photos": {str(photo["id"]): item["id"]},
    }
    memory = client.put(f"/trips/{tid}/memories/0", json=body, headers=amina).json()
    assert memory["mood"] == "amazing" and memory["photos"][0]["is_cover"] and memory["photos"][0]["plan_item_id"] == item["id"]
    assert client.get(photo["url"]).status_code == 200
    assert len(client.get(f"/trips/{tid}/memories", headers=amina).json()) == 1
    assert client.put(f"/trips/{tid}/memories/5", json={}, headers=amina).status_code == 422
    assert client.delete(f"/trips/{tid}/memories/0", headers=amina).status_code == 204
    client.delete(f"/trips/{tid}", headers=amina)


def test_local_tips_notifications_and_plan_trip(client, amina):
    info = client.get("/destinations/mombasa/local").json()
    assert info["currency"] == "KES" and info["prices"] and info["customs"]
    r = client.post("/destinations/mombasa/prices", json={"item": "Tuk-tuk to the fort", "amount": 250, "currency": "KES"}, headers=amina)
    assert r.status_code == 201
    assert client.get("/destinations/mombasa/local").json()["recent_reports"][0]["item"] == "Tuk-tuk to the fort"

    start = TODAY + timedelta(days=3)
    trip = client.post(
        "/trips", json={"destination_slug": "mombasa", "start_date": str(start), "end_date": str(start + timedelta(days=3))}, headers=amina
    ).json()
    tid = trip["id"]
    client.post(f"/trips/{tid}/items", json={"day": 1, "at": "20:00", "title": "My own dinner"}, headers=amina)
    trip = client.post(f"/trips/{tid}/plan-trip", json={"likes": ["beach", "culture"], "pace": "balanced"}, headers=amina).json()
    assert all(any(i["day"] == d for i in trip["items"]) for d in range(4))  # every day has something
    assert any(i["title"] == "My own dinner" and not i["suggested"] for i in trip["items"])  # your own plans stay
    assert any(i["title"] == "Check out" for i in trip["items"] if i["day"] == 3)
    again = client.post(f"/trips/{tid}/plan-day", json={"day": 2, "prompt": "spa and rest", "replace": True}, headers=amina).json()
    assert any(i["kind"] == "service" for i in again["items"] if i["day"] == 2)

    notes = client.get("/me/notifications", headers=amina).json()
    countdown = next(n for n in notes if n["key"].startswith("countdown:"))
    assert countdown["unread"] and countdown["link"] == "/profile"
    assert client.post("/me/notifications/read", json={"keys": [countdown["key"]]}, headers=amina).status_code == 204
    assert not next(n for n in client.get("/me/notifications", headers=amina).json() if n["key"] == countdown["key"])["unread"]
    assert (
        client.put("/me/notification-settings", json={"trip": False, "pay": True, "weather": True, "social": True}, headers=amina).json()[
            "trip"
        ]
        is False
    )
    assert not any(n["kind"] == "trip" for n in client.get("/me/notifications", headers=amina).json())
    client.put("/me/notification-settings", json={"trip": True, "pay": True, "weather": True, "social": True}, headers=amina)
    client.delete(f"/trips/{tid}", headers=amina)


def test_business_requests_messages_and_earnings(client, amina):
    host = signin(client, "hosts@demo.romoa.app", "romoa-demo-2026")
    assert client.get("/business/me", headers=host).json()["business_name"] == "Nyali Shore Hotel"
    dash = client.get("/business/dashboard", headers=host).json()
    names = [r["guest_name"] for r in dash["requests"]]
    assert names == ["Wanjiru M.", "Fatma K."]  # soonest deadline first
    assert any(t["guest_name"] == "Hassan A." and t["kind"] == "in" for t in dash["today"])

    by = {b["guest_name"]: b for b in client.get("/business/bookings", headers=host).json()}
    assert "checkin_code" not in by["Grace O."]  # the code is only for the guest
    assert client.post(f"/business/bookings/{by['Fatma K.']['id']}/accept", headers=host).json()["accepted_at"]
    declined = client.post(f"/business/bookings/{by['Wanjiru M.']['id']}/decline", json={"reason": "Fully booked"}, headers=host).json()
    assert declined["status"] == "refunded" and declined["decline_reason"] == "Fully booked" and declined["payout_cents"] == 0

    inbox = client.get("/business/inbox", headers=host).json()
    yuki = next(t for t in inbox if t["guest_name"] == "Yuki T.")
    assert yuki["unread"] == 1
    msgs = client.get(f"/business/bookings/{yuki['booking_id']}/messages", headers=host).json()
    assert msgs[0]["lang"] == "ja" and not msgs[0]["mine"]
    sent = client.post(f"/business/bookings/{yuki['booking_id']}/messages", json={"body": "See you soon", "lang": "en"}, headers=host)
    assert sent.status_code == 201 and sent.json()[-1]["mine"]
    assert client.post(f"/business/bookings/{yuki['booking_id']}/messages", json={"body": "x"}, headers=amina).status_code == 403

    earn = client.get("/business/earnings", headers=host).json()
    assert earn["month_gross_cents"] - earn["month_refund_cents"] - earn["month_fee_cents"] == earn["month_earn_cents"]
    assert any(r["why"].startswith("Declined") for r in earn["month_refunds"])
    csv_text = client.get("/business/statement", headers=host).text
    assert csv_text.startswith("Booking,Listing") and "Nyali Shore Hotel" in csv_text

    assert client.post("/business/team", json={"email": "amina@demo.romoa.app"}, headers=host).status_code == 201
    assert client.get("/business/bookings", headers=amina).status_code == 200  # staff can work the bookings
    assert client.get("/business/earnings", headers=amina).status_code == 403  # but not see the money
    me = client.get("/auth/me", headers=amina).json()
    client.delete(f"/business/team/{me['id']}", headers=host)
    assert client.get("/business/bookings", headers=amina).status_code == 403


def test_conversations_before_and_after_booking(client, amina):
    host = signin(client, "hosts@demo.romoa.app", "romoa-demo-2026")
    hotel = next(s for s in client.get("/destinations/mombasa/stays").json() if s["name"] == "Nyali Shore Hotel")
    assert client.get(f"/stays/{hotel['id']}").json()["phone"] == ""  # no phone before booking

    c = client.post("/conversations", json={"business_id": hotel["id"]}, headers=amina).json()
    assert c["tag"] == "question" and c["context"] == "Question before booking"
    assert client.get("/conversations", headers=amina).json() == []  # empty chats stay hidden
    sent = client.post(f"/conversations/{c['id']}/messages", json={"body": "Is breakfast halal?", "lang": "en"}, headers=amina)
    assert sent.status_code == 201 and sent.json()[-1]["mine"]

    thread = next(t for t in client.get("/business/inbox", headers=host).json() if t["conversation_id"] == c["id"])
    assert thread["tag"] == "question" and thread["unread"] == 1
    client.post(f"/business/conversations/{c['id']}/messages", json={"body": "Yes, all halal."}, headers=host)
    mine = client.get("/conversations", headers=amina).json()[0]
    assert mine["unread"] == 1 and not mine["last_mine"]
    assert client.get(f"/conversations/{c['id']}/messages", headers=amina).json()[-1]["body"] == "Yes, all halal."
    assert client.get("/conversations", headers=amina).json()[0]["unread"] == 0

    other = client.post("/auth/register", json={"email": "nosy@test.io", "password": "pass-1234", "full_name": "N"}).json()
    nosy = {"Authorization": f"Bearer {other['access_token']}"}
    assert client.get(f"/conversations/{c['id']}/messages", headers=nosy).status_code == 404
    assert client.post(f"/conversations/{c['id']}/report", json={"reason": "Asked to pay outside Romoa"}, headers=amina).status_code == 201


def test_business_profile_fields(client):
    host = signin(client, "hosts@demo.romoa.app", "romoa-demo-2026")
    listing = next(x for x in client.get("/business/listings", headers=host).json() if x["name"] == "Nyali Shore Hotel")
    body = {
        "tagline": "Family beach hotel",
        "amenities": ["wifi", "pool", "wifi"],
        "languages": ["en", "sw"],
        "open_24h": False,
        "hours": [{"days": "Mon – Fri", "opens": "07:00", "closes": "22:00"}],
        "rules": {"pets": True, "smoking": False},
        "directions": "Blue gate",
    }
    saved = client.patch(f"/business/listings/{listing['id']}", json=body, headers=host).json()
    assert saved["amenities"] == ["wifi", "pool"] and saved["rules"]["pets"] is True and not saved["open_24h"]
    public = client.get(f"/stays/{listing['id']}").json()
    assert public["tagline"] == "Family beach hotel" and public["languages"] == ["en", "sw"] and public["phone"] == ""
    assert client.patch(f"/business/listings/{listing['id']}", json={"amenities": ["spaceship"]}, headers=host).status_code == 422


def test_admin_needs_the_email_code(client, monkeypatch):
    codes = []
    monkeypatch.setattr("app.routers.auth.send_admin_code", lambda to, name, code: codes.append(code))
    step = client.post("/auth/login", json={"email": "boss@test.io", "password": "admin-password"}).json()
    assert step["needs_code"] and len(codes) == 1
    step_h = {"Authorization": f"Bearer {step['access_token']}"}
    # The step token opens nothing but the code check.
    assert client.get("/me", headers=step_h).status_code == 401
    assert client.get("/admin/overview", headers=step_h).status_code == 401
    wrong = "000000" if codes[-1] != "000000" else "111111"
    r = client.post("/auth/admin/verify", json={"code": wrong}, headers=step_h)
    assert r.status_code == 400 and "4 tries left" in r.json()["detail"]["message"]
    ok = client.post("/auth/admin/verify", json={"code": codes[-1]}, headers=step_h)
    assert ok.status_code == 200 and ok.json()["user"]["admin_level"] == "owner"
    # A used code can't be used again.
    assert client.post("/auth/admin/verify", json={"code": codes[-1]}, headers=step_h).status_code == 410


def test_admin_section(client, admin, amina):
    assert client.get("/admin/overview", headers=amina).status_code == 403
    for rng in ("today", "week", "month"):
        o = client.get(f"/admin/overview?range={rng}", headers=admin).json()
        assert {"todo", "stats", "bars", "places", "activity"} <= o.keys()
    live = client.get("/admin/businesses?tab=live", headers=admin).json()
    assert live["counts"]["live"] >= 1
    bid = live["items"][0]["id"]
    detail = client.get(f"/admin/businesses/{bid}", headers=admin).json()
    assert detail["status"] == "verified"
    assert client.post(f"/admin/businesses/{bid}/suspend", json={"note": "Test"}, headers=admin).json()["status"] == "suspended"
    assert client.post(f"/admin/businesses/{bid}/approve", json={"needs_checked": False}, headers=admin).json()["status"] == "verified"
    assert client.get("/admin/reports", headers=admin).status_code == 200
    assert isinstance(client.get("/admin/bookings?q=RM", headers=admin).json(), list)
    pay = client.get("/admin/payouts", headers=admin).json()
    assert "due_cents" in pay
    people = client.get("/admin/admins", headers=admin).json()
    assert any(p["me"] for p in people)
    log = client.get("/admin/activity", headers=admin).json()
    assert any("Suspended" in a["text"] for a in log)


def test_trip_cost_estimates_and_edits(client, amina):
    trip = {"destination_slug": "mombasa", "start_date": "2027-03-01", "end_date": "2027-03-04", "adults": 2, "kids": 1}
    t = client.post("/trips", json=trip, headers=amina).json()
    assert t["stay_estimate_cents"] > 0 and t["estimated"] is True
    t = client.post(f"/trips/{t['id']}/plan-day", json={"day": 1, "prompt": "beach day, halal lunch, spa"}, headers=amina).json()
    meals = [i for i in t["items"] if i["title"].endswith("lunch nearby")]
    assert meals and meals[0]["cost_cents"] > 0 and meals[0]["cost_estimated"]
    assert t["total_cents"] == t["stay_estimate_cents"] + t["services_cents"] + t["other_cents"]
    t = client.patch(f"/trips/{t['id']}/items/{meals[0]['id']}", json={"cost_cents": 1500}, headers=amina).json()
    mine = next(i for i in t["items"] if i["id"] == meals[0]["id"])
    assert mine["cost_cents"] == 1500 and mine["cost_estimated"] is False
    t = client.patch(f"/trips/{t['id']}", json={"other_cents": 40000}, headers=amina).json()
    assert t["other_cents"] == 40000
    assert client.patch(f"/trips/{t['id']}", json={"other_cents": -1}, headers=amina).status_code == 422
    client.delete(f"/trips/{t['id']}", headers=amina)


# ---------- room pages and the booking page in Romoa Host ----------
@pytest.fixture(scope="session")
def owner(client):
    return signin(client, "hosts@demo.romoa.app", "romoa-demo-2026")


def _host_listing(client, owner):
    stays = client.get("/business/listings", headers=owner).json()
    return next(x["id"] for x in stays if client.get(f"/business/listings/{x['id']}", headers=owner).json()["rooms"])


def test_room_page_photos_needs_and_savers(client, owner):
    lid = _host_listing(client, owner)
    room = client.get(f"/business/listings/{lid}", headers=owner).json()["rooms"][0]
    url = f"/business/listings/{lid}/rooms/{room['id']}"
    r = client.patch(url, headers=owner, json={"description": "Garden side", "amenities": ["wifi", "tv", "wifi"], "needs": ["kids", "pets"]})
    assert r.status_code == 200, r.text
    assert r.json()["amenities"] == ["wifi", "tv"]
    assert "pets" in client.get(f"/business/listings/{lid}", headers=owner).json()["needs_supported"]
    # No room allows pets any more, so the stay stops saying it does.
    client.patch(url, headers=owner, json={"needs": ["kids"]})
    assert "pets" not in client.get(f"/business/listings/{lid}", headers=owner).json()["needs_supported"]
    assert client.patch(url, headers=owner, json={"amenities": ["rocket"]}).status_code == 422
    png = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 40).decode()
    up = client.post(f"{url}/photo-upload", headers=owner, json={"data": png, "content_type": "image/png"})
    assert up.status_code == 201, up.text
    photo = up.json()["photos"][-1]
    assert client.post(f"{url}/photo-remove", headers=owner, json={"url": photo}).json()["photos"] == []
    assert client.post(f"{url}/photo-remove", headers=owner, json={"url": photo}).status_code == 404
    assert isinstance(client.get(f"/business/listings/{lid}/savers", headers=owner).json()["count"], int)


def test_room_page_is_private(client, owner, amina):
    lid = _host_listing(client, owner)
    room = client.get(f"/business/listings/{lid}", headers=owner).json()["rooms"][0]["id"]
    assert client.patch(f"/business/listings/{lid}/rooms/{room}", headers=amina, json={"needs": []}).status_code in (403, 404)
    assert client.get(f"/business/listings/{lid}/savers", headers=amina).status_code in (403, 404)


def test_guest_bookings_carry_extras_and_times(client, owner):
    rows = client.get("/business/bookings", headers=owner).json()
    assert rows and all("extras" in b and b["check_in_time"] and b["guest_trips"] >= 0 for b in rows)
    for b in rows:
        assert sum(x["price_cents"] for x in b["extras"]) == b["extras_cents"]


def test_saved_has_photo_and_price_and_taxi_can_be_ticked(client, amina):
    stay = client.get("/destinations/mombasa/stays", headers=amina).json()[0]
    client.put(f"/stays/{stay['id']}/save", headers=amina)
    row = next(r for r in client.get("/me/saved", headers=amina).json() if r["id"] == stay["id"])
    assert row["from_price_cents"] > 0 and row["currency"] and "photo_url" in row
    trip = client.post("/trips", headers=amina, json={"destination_slug": "mombasa", "start_date": (date.today() + timedelta(days=10)).isoformat(), "end_date": (date.today() + timedelta(days=12)).isoformat()}).json()
    r = client.patch(f"/trips/{trip['id']}", headers=amina, json={"checks": ["taxi", "contact"]})
    assert r.status_code == 200 and "taxi" in r.json()["checks"], r.text
