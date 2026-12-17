"""Checks for the business tools that don't need a database: deal labels, update and payout rules."""

from datetime import date, timedelta

import pytest
from pydantic import ValidationError

from app.routers.biz_tools import _CONTACT, deal_label
from app.schemas import HelpIn, PayoutIn, UpdateIn


def test_deal_labels():
    assert deal_label("long_stay", 15, 7) == "−15% for 7+ nights"
    assert deal_label("early_bird", 10, 60) == "Early bird −10%"
    assert deal_label("last_minute", 20, 3) == "Last minute −20%"


def test_fully_booked_needs_dates():
    with pytest.raises(ValidationError):
        UpdateIn(kind="full", body="We are full")
    d = date.today()
    with pytest.raises(ValidationError):
        UpdateIn(kind="full", body="We are full", full_from=d, full_to=d - timedelta(days=1))
    assert UpdateIn(kind="full", body="We are full", full_from=d, full_to=d + timedelta(days=2)).kind == "full"


def test_contact_details_are_caught():
    assert _CONTACT.search("Call 0712 345 678")
    assert _CONTACT.search("see www.example.com")
    assert _CONTACT.search("mail me@site.com")
    assert not _CONTACT.search("Live music by the pool every Friday from 7.")


def test_payout_rules():
    assert PayoutIn(method="card", account="4242").account == "4242"
    with pytest.raises(ValidationError):
        PayoutIn(method="card", account="4242424242424242")
    with pytest.raises(ValidationError):
        PayoutIn(method="mpesa", account="0712345678")


def test_questions_are_never_urgent():
    q = HelpIn(kind="other", subject="How do refunds work?", body="Asking", mode="question", urgent=True, wants="x")
    assert (q.urgent, q.wants) == (False, "")
    c = HelpIn(kind="booking", subject="No hot water", body="Since we arrived", mode="complaint", urgent=True, wants="A refund")
    assert c.urgent and c.wants == "A refund"
