from uuid import uuid4

import pytest

from app.security import InvalidToken, create_access_token, decode_access_token, hash_password, verify_password

SECRET = "x" * 40


def test_password_round_trip():
    stored = hash_password("correct horse battery")
    assert stored.startswith("scrypt$")
    assert verify_password("correct horse battery", stored)
    assert not verify_password("wrong password", stored)


def test_same_password_gets_different_hashes():
    assert hash_password("same-password") != hash_password("same-password")


@pytest.mark.parametrize("bad", ["short", "x" * 129])
def test_password_length_limits(bad):
    with pytest.raises(ValueError):
        hash_password(bad)


@pytest.mark.parametrize("stored", ["", "plain", "bcrypt$1$2$3$4$5", "scrypt$a$b$c$d$e"])
def test_garbage_hashes_never_match(stored):
    assert not verify_password("anything", stored)


def test_token_round_trip():
    uid = uuid4()
    token = create_access_token(uid, "traveller", SECRET, 5)
    assert decode_access_token(token, SECRET) == uid


def test_token_rejects_wrong_secret_and_expiry():
    token = create_access_token(uuid4(), "traveller", SECRET, 5)
    with pytest.raises(InvalidToken):
        decode_access_token(token, "y" * 40)
    expired = create_access_token(uuid4(), "traveller", SECRET, -1)
    with pytest.raises(InvalidToken):
        decode_access_token(expired, SECRET)
    with pytest.raises(InvalidToken):
        decode_access_token("not-a-token", SECRET)


def test_admin_step_token_is_not_an_access_token():
    from app.security import decode_token

    uid = uuid4()
    step = create_access_token(uid, "admin", SECRET, 5, typ="admin_step")
    with pytest.raises(InvalidToken):
        decode_access_token(step, SECRET)
    assert decode_token(step, SECRET, typ="admin_step")["sub"] == uid
    full = create_access_token(uid, "admin", SECRET, 5, mfa=True)
    assert decode_token(full, SECRET)["mfa"] is True
