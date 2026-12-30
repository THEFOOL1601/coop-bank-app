from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import sys
import time
from http.cookies import SimpleCookie

PBKDF2_ITERATIONS = 120_000
SESSION_COOKIE_NAME = "coop_session"
SESSION_TTL_SECONDS = 8 * 60 * 60  # 8 hours

VALID_ROLES = ("admin", "staff", "member")


def _is_https_env() -> bool:
    return bool(
        os.environ.get("VERCEL")
        or os.environ.get("COOP_COOKIE_SECURE", "").strip() == "1"
    )


def hash_password(password: str) -> str:
    """Hash password with PBKDF2-HMAC-SHA256 using stdlib only."""
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Constant-time verification for PBKDF2-HMAC-SHA256 password hashes."""
    try:
        parts = stored_hash.split("$")
        if len(parts) != 4 or parts[0] != "pbkdf2_sha256":
            return False
        iterations = int(parts[1])
        salt = bytes.fromhex(parts[2])
        expected = bytes.fromhex(parts[3])
        derived = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt, iterations
        )
        return hmac.compare_digest(derived, expected)
    except (ValueError, TypeError):
        return False


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    pad = "=" * ((4 - len(encoded) % 4) % 4)
    return base64.urlsafe_b64decode(encoded + pad)


class SessionManager:
    """Stateless HMAC-SHA256 signed HttpOnly cookie session manager."""

    def __init__(self, secret_path: str):
        self.secret_key = self._load_or_create_secret(secret_path)

    @staticmethod
    def _load_or_create_secret(secret_path: str) -> bytes:
        env_secret = os.environ.get("COOP_SECRET_KEY", "").strip()
        if env_secret:
            return env_secret.encode("utf-8")

        # On Vercel serverless the deployment directory is read-only.
        if os.environ.get("VERCEL"):
            print(
                "[CoopBank WARNING] COOP_SECRET_KEY is not set in Vercel Environment Variables. "
                "Set COOP_SECRET_KEY for persistent sessions across serverless instances.",
                file=sys.stderr,
            )
            fallback_seed = (
                os.environ.get("VERCEL_PROJECT_ID", "")
                + ":"
                + os.environ.get("VERCEL_ORG_ID", "")
                + ":"
                + os.environ.get("DATABASE_URL", "")
            )
            if fallback_seed.strip(":"):
                return hashlib.sha256(fallback_seed.encode("utf-8")).digest()
            return secrets.token_bytes(32)

        try:
            os.makedirs(os.path.dirname(os.path.abspath(secret_path)), exist_ok=True)
            if os.path.isfile(secret_path):
                with open(secret_path, "r", encoding="utf-8") as f:
                    val = f.read().strip()
                if len(val) >= 32:
                    return val.encode("utf-8")
            generated = secrets.token_hex(32)
            with open(secret_path, "w", encoding="utf-8") as f:
                f.write(generated)
            return generated.encode("utf-8")
        except OSError:
            return secrets.token_bytes(32)

    def create_token(self, user: dict, ttl: int = SESSION_TTL_SECONDS) -> str:
        payload = {
            "uid": int(user["id"]),
            "username": str(user["username"]),
            "role": str(user["role"]),
            "member_id": user.get("member_id"),
            "exp": int(time.time()) + ttl,
        }
        payload_b64 = _b64url_encode(
            json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        )
        sig = hmac.new(
            self.secret_key, payload_b64.encode("ascii"), hashlib.sha256
        ).digest()
        return f"{payload_b64}.{_b64url_encode(sig)}"

    def parse_token(self, token: str) -> dict | None:
        if not token or "." not in token:
            return None
        try:
            payload_b64, sig_b64 = token.split(".", 1)
            expected_sig = hmac.new(
                self.secret_key, payload_b64.encode("ascii"), hashlib.sha256
            ).digest()
            actual_sig = _b64url_decode(sig_b64)
            if not hmac.compare_digest(expected_sig, actual_sig):
                return None
            payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
            if not isinstance(payload, dict):
                return None
            if int(payload.get("exp", 0)) < int(time.time()):
                return None
            return payload
        except (ValueError, TypeError, json.JSONDecodeError):
            return None

    def extract_cookie_token(self, cookie_header: str | None) -> str | None:
        if not cookie_header:
            return None
        cookie = SimpleCookie()
        try:
            cookie.load(cookie_header)
        except Exception:
            return None
        morsel = cookie.get(SESSION_COOKIE_NAME)
        return morsel.value if morsel else None

    @staticmethod
    def build_set_cookie_header(token: str, max_age: int = SESSION_TTL_SECONDS) -> str:
        secure = "; Secure" if _is_https_env() else ""
        return (
            f"{SESSION_COOKIE_NAME}={token}; HttpOnly{secure}; Path=/; "
            f"SameSite=Lax; Max-Age={max_age}"
        )

    @staticmethod
    def build_clear_cookie_header() -> str:
        secure = "; Secure" if _is_https_env() else ""
        return f"{SESSION_COOKIE_NAME}=; HttpOnly{secure}; Path=/; SameSite=Lax; Max-Age=0"
