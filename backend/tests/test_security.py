import pytest

from reelaff.security import (
    LoginRateLimiter,
    SecretBox,
    hash_password,
    load_or_create_key,
    mask,
    verify_password,
)


def test_password_hash_roundtrip_and_salted():
    h1, h2 = hash_password("matkhau123"), hash_password("matkhau123")
    assert h1 != h2 and h1.startswith("scrypt$")
    assert verify_password("matkhau123", h1)
    assert not verify_password("matkhau124", h1)
    assert not verify_password("x", "rac")


def test_secret_box_roundtrip_and_wrong_key():
    box = SecretBox(SecretBox.generate_key())
    token = box.encrypt("bi-mat-123")
    assert "bi-mat" not in token
    assert box.decrypt(token) == "bi-mat-123"
    with pytest.raises(ValueError):
        SecretBox(SecretBox.generate_key()).decrypt(token)


def test_mask():
    assert mask("abcdef123456") == "••••3456"
    assert mask("abc") == "••••"
    assert mask(None) is None


def test_load_or_create_key_persists(tmp_path):
    f = tmp_path / "k" / "encryption.key"
    k1 = load_or_create_key(None, f)
    assert f.exists() and load_or_create_key(None, f) == k1
    assert load_or_create_key("env-key", f) == "env-key"


def test_rate_limiter_window():
    now = [0.0]
    rl = LoginRateLimiter(max_failures=2, window=10, clock=lambda: now[0])
    rl.fail("k")
    rl.fail("k")
    assert rl.blocked("k")
    now[0] = 11
    assert not rl.blocked("k")
