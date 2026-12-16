"""Bảo mật: băm mật khẩu (scrypt), token phiên, mã hoá khoá API (Fernet), che giá trị bí mật."""

import base64
import hashlib
import hmac
import logging
import secrets
import time
from collections import defaultdict, deque
from pathlib import Path

from cryptography.fernet import Fernet, InvalidToken

log = logging.getLogger(__name__)

# scrypt: N=2^14, r=8, p=1 (khuyến nghị OWASP tối thiểu), salt 16 byte.
_N, _R, _P, _DKLEN = 2**14, 8, 1, 32


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=_DKLEN)
    return f"scrypt${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, salt_b64, dk_b64 = stored.split("$")
    except ValueError:
        return False
    if algo != "scrypt":
        return False
    salt, expected = base64.b64decode(salt_b64), base64.b64decode(dk_b64)
    dk = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=len(expected))
    return hmac.compare_digest(dk, expected)


def new_session_token() -> str:
    return secrets.token_urlsafe(32)


def token_digest(token: str) -> str:
    """Chỉ lưu bản băm của token trong DB (lộ DB không lộ phiên)."""
    return hashlib.sha256(token.encode()).hexdigest()


def mask(value: str | None, visible: int = 4) -> str | None:
    if not value:
        return None
    tail = value[-visible:] if len(value) > visible else ""
    return "••••" + tail


class SecretBox:
    """Mã hoá/giải mã chuỗi bằng Fernet (AES-128-CBC + HMAC-SHA256)."""

    def __init__(self, key: str | bytes) -> None:
        self._f = Fernet(key)

    @staticmethod
    def generate_key() -> str:
        return Fernet.generate_key().decode()

    def encrypt(self, plaintext: str) -> str:
        return self._f.encrypt(plaintext.encode()).decode()

    def decrypt(self, token: str) -> str:
        try:
            return self._f.decrypt(token.encode()).decode()
        except InvalidToken as e:
            raise ValueError("Không giải mã được dữ liệu (sai ENCRYPTION_KEY?)") from e


def load_or_create_key(env_key: str | None, key_file: Path) -> str:
    """Ưu tiên ENCRYPTION_KEY trong .env; nếu không có thì tạo file khoá cục bộ (gitignored)."""
    if env_key:
        return env_key
    if key_file.exists():
        return key_file.read_text().strip()
    key_file.parent.mkdir(parents=True, exist_ok=True)
    key = SecretBox.generate_key()
    key_file.write_text(key)
    log.warning("Chưa có ENCRYPTION_KEY — đã tạo khoá tại %s. Hãy sao lưu file này.", key_file)
    return key


class LoginRateLimiter:
    """Giới hạn số lần đăng nhập sai: tối đa `max_failures` trong `window` giây cho mỗi khoá."""

    def __init__(self, max_failures: int = 5, window: float = 900, clock=time.monotonic) -> None:
        self.max_failures = max_failures
        self.window = window
        self.clock = clock
        self._fails: dict[str, deque[float]] = defaultdict(deque)

    def _prune(self, key: str) -> deque[float]:
        q = self._fails[key]
        now = self.clock()
        while q and now - q[0] > self.window:
            q.popleft()
        return q

    def blocked(self, key: str) -> bool:
        return len(self._prune(key)) >= self.max_failures

    def fail(self, key: str) -> None:
        self._prune(key).append(self.clock())

    def reset(self, key: str) -> None:
        self._fails.pop(key, None)
