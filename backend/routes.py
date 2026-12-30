from __future__ import annotations

import csv
import gzip
import io
import json
import math
import mimetypes
import os
from datetime import datetime
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlparse

from backend.auth import SessionManager
from backend.database import CoopDatabase

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATES_DIR = os.path.join(PROJECT_ROOT, "templates")
STATIC_DIR = os.path.join(PROJECT_ROOT, "static")
SECRET_PATH = os.path.join(PROJECT_ROOT, "data", ".secret_key")
MAX_BODY_BYTES = 1_048_576  # 1 MB
STATIC_CACHE_CONTROL = "public, max-age=86400, stale-while-revalidate=604800"
GZIP_MIN_BYTES = 1024
COMPRESSIBLE_TYPES = (
    "text/",
    "application/javascript",
    "application/json",
    "image/svg+xml",
)

# In-memory cache for static/template files keyed by path -> (mtime_ns, size, raw, gz, etag)
_FILE_CACHE: dict[str, tuple[int, int, bytes, bytes | None, str]] = {}

# Protected HTML pages -> (template filename, allowed roles)
PROTECTED_PAGES: dict[str, tuple[str, tuple[str, ...]]] = {
    "/": ("index.html", ("admin", "staff")),
    "/index.html": ("index.html", ("admin", "staff")),
    "/admin": ("index.html", ("admin", "staff")),
    "/admin/users": ("admin_users.html", ("admin",)),
    "/register": ("register.html", ("admin", "staff")),
    "/transactions": ("transactions.html", ("admin", "staff")),
    "/transfer": ("transfer.html", ("admin", "staff")),
    "/returns": ("returns.html", ("admin",)),
    "/history": ("history.html", ("admin", "staff")),
    "/portal": ("portal.html", ("member", "admin", "staff")),
    "/calculator": ("calculator.html", ("admin", "staff", "member")),
    "/announcements": ("announcements.html", ("admin", "staff", "member")),
    "/guide": ("guide.html", ("admin", "staff", "member")),
}

CODE_TO_STATUS = {
    "OK": HTTPStatus.OK,
    "CREATED": HTTPStatus.CREATED,
    "VALIDATION_ERROR": HTTPStatus.BAD_REQUEST,
    "NOT_FOUND": HTTPStatus.NOT_FOUND,
    "CONFLICT": HTTPStatus.CONFLICT,
    "UNAUTHORIZED": HTTPStatus.UNAUTHORIZED,
    "FORBIDDEN": HTTPStatus.FORBIDDEN,
}

db = CoopDatabase()
sessions = SessionManager(SECRET_PATH)


def _parse_number(value, default: float | None = None) -> float:
    if value is None or value == "":
        if default is not None:
            return default
        raise ValueError("missing number")
    if isinstance(value, bool):
        raise ValueError("boolean not allowed")
    num = float(value)
    if not math.isfinite(num):
        raise ValueError("non-finite number")
    return num


def _csv_safe(value) -> str:
    text = str(value if value is not None else "")
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


def _home_for_role(role: str) -> str:
    return "/portal" if role == "member" else "/"


class CoopRequestHandler(BaseHTTPRequestHandler):
    def _client_accepts_gzip(self) -> bool:
        enc = self.headers.get("Accept-Encoding", "")
        return "gzip" in enc.lower()

    @staticmethod
    def _is_compressible(content_type: str) -> bool:
        base = content_type.split(";", 1)[0].strip().lower()
        return any(base.startswith(p) for p in COMPRESSIBLE_TYPES)

    def _send_bytes(
        self,
        payload: bytes,
        content_type: str,
        status: int = HTTPStatus.OK,
        extra_headers: dict[str, str] | None = None,
        cache_control: str = "no-store",
        precompressed_gzip: bytes | None = None,
        allow_gzip: bool = True,
    ) -> None:
        body = payload
        use_gzip = False
        if (
            allow_gzip
            and status != HTTPStatus.NOT_MODIFIED
            and len(payload) >= GZIP_MIN_BYTES
            and self._is_compressible(content_type)
            and self._client_accepts_gzip()
        ):
            compressed = (
                precompressed_gzip
                if precompressed_gzip is not None
                else gzip.compress(payload, compresslevel=6)
            )
            if len(compressed) < len(payload):
                body = compressed
                use_gzip = True

        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache_control)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        if body:
            self.wfile.write(body)

    def _send_redirect(self, location: str, extra_headers: dict[str, str] | None = None) -> None:
        headers = {"Location": location}
        if extra_headers:
            headers.update(extra_headers)
        self._send_bytes(b"", "text/plain; charset=utf-8", HTTPStatus.FOUND, headers, allow_gzip=False)

    def _send_json(
        self,
        data: dict,
        status: int = HTTPStatus.OK,
        extra_headers: dict[str, str] | None = None,
    ) -> None:
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self._send_bytes(raw, "application/json; charset=utf-8", status, extra_headers)

    def _send_csv(self, filename: str, headers: list[str], rows: list[list]) -> None:
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(headers)
        for r in rows:
            writer.writerow([_csv_safe(c) for c in r])
        payload = ("\ufeff" + buf.getvalue()).encode("utf-8")
        self._send_bytes(
            payload,
            "text/csv; charset=utf-8",
            HTTPStatus.OK,
            extra_headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    def _load_cached_file(
        self, file_path: str, content_type: str
    ) -> tuple[bytes, bytes | None, str]:
        st = os.stat(file_path)
        cached = _FILE_CACHE.get(file_path)
        if cached and cached[0] == st.st_mtime_ns and cached[1] == st.st_size:
            return cached[2], cached[3], cached[4]
        with open(file_path, "rb") as f:
            raw = f.read()
        gz = (
            gzip.compress(raw, compresslevel=6)
            if len(raw) >= GZIP_MIN_BYTES and self._is_compressible(content_type)
            else None
        )
        etag = f'W/"{st.st_mtime_ns:x}-{st.st_size:x}"'
        _FILE_CACHE[file_path] = (st.st_mtime_ns, st.st_size, raw, gz, etag)
        return raw, gz, etag

    def _send_file(
        self,
        file_path: str,
        status: int = HTTPStatus.OK,
        is_static: bool = False,
    ) -> None:
        if not os.path.isfile(file_path):
            self._send_json(
                {"ok": False, "message": "ไม่พบทรัพยากรที่ร้องขอ", "error_code": "NOT_FOUND"},
                HTTPStatus.NOT_FOUND,
            )
            return
        mime, _ = mimetypes.guess_type(file_path)
        content_type = mime or "application/octet-stream"
        if content_type.startswith("text/") or content_type in (
            "application/javascript",
            "application/json",
            "image/svg+xml",
        ):
            content_type += "; charset=utf-8"

        raw, gz, etag = self._load_cached_file(file_path, content_type)

        if is_static:
            if self.headers.get("If-None-Match") == etag:
                self._send_bytes(
                    b"",
                    content_type,
                    HTTPStatus.NOT_MODIFIED,
                    extra_headers={
                        "ETag": etag,
                        "CDN-Cache-Control": STATIC_CACHE_CONTROL,
                    },
                    cache_control=STATIC_CACHE_CONTROL,
                    allow_gzip=False,
                )
                return
            self._send_bytes(
                raw,
                content_type,
                status,
                extra_headers={
                    "ETag": etag,
                    "CDN-Cache-Control": STATIC_CACHE_CONTROL,
                },
                cache_control=STATIC_CACHE_CONTROL,
                precompressed_gzip=gz,
            )
            return

        self._send_bytes(
            raw,
            content_type,
            status,
            cache_control="no-store",
            precompressed_gzip=gz,
        )

    def _current_user(self) -> dict | None:
        token = sessions.extract_cookie_token(self.headers.get("Cookie"))
        if not token:
            return None
        payload = sessions.parse_token(token)
        if not payload:
            return None
        user = db.get_user_by_id(int(payload["uid"]))
        if not user or not user["is_active"]:
            return None
        return user

    def _require_api_auth(self, allowed_roles: tuple[str, ...] | None = None) -> dict | None:
        user = self._current_user()
        if not user:
            self._send_json(
                {
                    "ok": False,
                    "message": "กรุณาเข้าสู่ระบบก่อนดำเนินการ",
                    "error_code": "UNAUTHORIZED",
                },
                HTTPStatus.UNAUTHORIZED,
            )
            return None
        if allowed_roles is not None and user["role"] not in allowed_roles:
            self._send_json(
                {
                    "ok": False,
                    "message": "บัญชีของคุณไม่มีสิทธิ์เข้าถึงฟังก์ชันนี้",
                    "error_code": "FORBIDDEN",
                },
                HTTPStatus.FORBIDDEN,
            )
            return None
        return user

    def _read_json_body(self) -> tuple[dict | None, tuple[dict, int] | None]:
        raw_len = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_len)
        except ValueError:
            return None, (
                {
                    "ok": False,
                    "message": "Header Content-Length ไม่ถูกต้อง",
                    "error_code": "BAD_REQUEST",
                },
                HTTPStatus.BAD_REQUEST,
            )
        if length < 0:
            return None, (
                {
                    "ok": False,
                    "message": "ขนาดข้อมูลคำขอไม่ถูกต้อง",
                    "error_code": "BAD_REQUEST",
                },
                HTTPStatus.BAD_REQUEST,
            )
        if length > MAX_BODY_BYTES:
            return None, (
                {
                    "ok": False,
                    "message": "ขนาดข้อมูลคำขอเกินขีดจำกัดที่อนุญาต",
                    "error_code": "PAYLOAD_TOO_LARGE",
                },
                HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
            )
        if length == 0:
            return {}, None
        try:
            raw = self.rfile.read(length).decode("utf-8")
            parsed = json.loads(raw)
        except (UnicodeDecodeError, ValueError, json.JSONDecodeError):
            return None, (
                {
                    "ok": False,
                    "message": "รูปแบบข้อมูล JSON ไม่ถูกต้อง",
                    "error_code": "INVALID_JSON",
                },
                HTTPStatus.BAD_REQUEST,
            )
        if not isinstance(parsed, dict):
            return None, (
                {
                    "ok": False,
                    "message": "ข้อมูล JSON ต้องเป็น Object",
                    "error_code": "INVALID_JSON",
                },
                HTTPStatus.BAD_REQUEST,
            )
        return parsed, None

    def _safe_handle(self, handler_fn) -> None:
        try:
            handler_fn()
        except Exception:
            self._send_json(
                {
                    "ok": False,
                    "message": "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง",
                    "error_code": "INTERNAL_ERROR",
                },
                HTTPStatus.INTERNAL_SERVER_ERROR,
            )

    def do_GET(self) -> None:
        self._safe_handle(self._handle_get)

    def do_POST(self) -> None:
        self._safe_handle(self._handle_post)

    def do_PUT(self) -> None:
        self._safe_handle(self._handle_put)

    def do_PATCH(self) -> None:
        self._safe_handle(self._handle_put)

    def do_DELETE(self) -> None:
        self._safe_handle(self._handle_delete)

    # ======================================================================
    # GET Handler
    # ======================================================================

    def _handle_get(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        # Public login page
        if path == "/login":
            self._send_file(os.path.join(TEMPLATES_DIR, "login.html"))
            return

        if path in ("/api/index", "/api/index.py"):
            path = "/"

        # Static assets
        if path.startswith("/static/"):
            rel_path = os.path.normpath(unquote(path[len("/static/"):])).lstrip("\\/")
            static_root = os.path.abspath(STATIC_DIR)
            full_path = os.path.abspath(os.path.join(static_root, rel_path))
            try:
                if os.path.commonpath([full_path, static_root]) == static_root:
                    self._send_file(full_path, is_static=True)
                    return
            except ValueError:
                pass
            self._send_json(
                {"ok": False, "message": "Forbidden", "error_code": "FORBIDDEN"},
                HTTPStatus.FORBIDDEN,
            )
            return

        # Protected HTML pages
        if path in PROTECTED_PAGES:
            template_name, allowed_roles = PROTECTED_PAGES[path]
            user = self._current_user()
            if not user:
                next_q = quote(self.path, safe="/?=&")
                self._send_redirect(f"/login?next={next_q}")
                return
            if user["role"] not in allowed_roles:
                # Redirect members visiting root "/" or "/admin" gracefully to "/portal"
                if user["role"] == "member" and path in ("/", "/index.html", "/admin"):
                    self._send_redirect("/portal")
                    return
                self._send_file(
                    os.path.join(TEMPLATES_DIR, "403.html"), HTTPStatus.FORBIDDEN
                )
                return
            self._send_file(os.path.join(TEMPLATES_DIR, template_name))
            return

        # Public Health & Auth Check APIs
        if path == "/api/health":
            self._send_json(
                {"ok": True, "status": "healthy", "backend": db.backend_label}
            )
            return

        if path == "/api/auth/me":
            with db._connect():
                user = self._current_user()
                settings = db.get_settings()
                anns = db.list_announcements(limit=5) if user else []
            self._send_json(
                {
                    "ok": True,
                    "authenticated": user is not None,
                    "user": user,
                    "backend": db.backend_label,
                    "settings": settings,
                    "announcements": anns,
                }
            )
            return

        # Executive State (Admin & Staff only)
        if path == "/api/state":
            with db._connect():
                user = self._require_api_auth(("admin", "staff"))
                if not user:
                    return
                state = db.get_state()
            state["ok"] = True
            state["user"] = user
            self._send_json(state)
            return

        # Member Self-Service Portal Data
        if path == "/api/portal":
            with db._connect():
                user = self._require_api_auth(("member", "admin", "staff"))
                if not user:
                    return
                qs = parse_qs(parsed.query)
                req_mid = qs.get("member", [""])[0].strip()
                if user["role"] == "member":
                    target_mid = user.get("member_id")
                else:
                    target_mid = req_mid or user.get("member_id")
                    if not target_mid:
                        all_m = db.get_all_members()
                        target_mid = all_m[0].id if all_m else None
                portal = db.get_portal_data(target_mid)
            portal["ok"] = True
            portal["user"] = user
            self._send_json(portal)
            return

        # Transactions list (Member sees ONLY own transactions)
        if path == "/api/transactions":
            with db._connect():
                user = self._require_api_auth(("admin", "staff", "member"))
                if not user:
                    return
                qs = parse_qs(parsed.query)
                action_type = qs.get("action", [""])[0].strip()
                search = qs.get("q", [""])[0].strip()
                try:
                    limit = min(500, max(1, int(qs.get("limit", ["100"])[0])))
                except ValueError:
                    limit = 100

                if user["role"] == "member":
                    if not user.get("member_id"):
                        self._send_json({"ok": True, "transactions": []})
                        return
                    txs = db.get_transactions(
                        limit=limit,
                        action_type=action_type,
                        search=search,
                        member_scope=user["member_id"],
                    )
                else:
                    txs = db.get_transactions(
                        limit=limit, action_type=action_type, search=search
                    )
            self._send_json({"ok": True, "transactions": txs})
            return

        # Announcements & Settings (All authenticated roles)
        if path == "/api/announcements":
            with db._connect():
                user = self._require_api_auth(("admin", "staff", "member"))
                if not user:
                    return
                anns = db.list_announcements()
            self._send_json({"ok": True, "announcements": anns})
            return

        if path == "/api/settings":
            with db._connect():
                user = self._require_api_auth(("admin", "staff", "member"))
                if not user:
                    return
                settings = db.get_settings()
            self._send_json({"ok": True, "settings": settings})
            return

        # Admin Users list
        if path == "/api/users":
            with db._connect():
                user = self._require_api_auth(("admin",))
                if not user:
                    return
                users = db.list_users()
                members = [{"id": m.id, "name": m.name} for m in db.get_all_members()]
            self._send_json({"ok": True, "users": users, "members": members})
            return

        # Exports (RBAC enforced)
        if path == "/api/export/members.csv":
            user = self._require_api_auth(("admin", "staff"))
            if not user:
                return
            stamp = datetime.now().strftime("%Y%m%d-%H%M")
            members = db.get_all_members()
            rows = [
                [
                    m.id,
                    m.name,
                    f"{m.share:.2f}",
                    f"{m.savings:.2f}",
                    f"{m.loan:.2f}",
                    f"{m.max_loan_available:.2f}",
                    m.created_at,
                ]
                for m in members
            ]
            self._send_csv(
                f"coopbank-members-{stamp}.csv",
                [
                    "รหัสสมาชิก",
                    "ชื่อ-นามสกุล",
                    "ทุนเรือนหุ้น (บาท)",
                    "เงินฝากออมทรัพย์ (บาท)",
                    "ยอดหนี้คงเหลือ (บาท)",
                    "วงเงินกู้คงเหลือ (บาท)",
                    "วันที่สมัคร",
                ],
                rows,
            )
            return

        if path == "/api/export/transactions.csv":
            user = self._require_api_auth(("admin", "staff", "member"))
            if not user:
                return
            qs = parse_qs(parsed.query)
            action_type = qs.get("action", [""])[0].strip()
            search = qs.get("q", [""])[0].strip()
            stamp = datetime.now().strftime("%Y%m%d-%H%M")
            scope = user.get("member_id") if user["role"] == "member" else None
            if user["role"] == "member" and not scope:
                txs = []
            else:
                txs = db.get_transactions(
                    limit=1000,
                    action_type=action_type,
                    search=search,
                    member_scope=scope,
                )
            rows = [
                [
                    tx["id"],
                    tx["created_at"],
                    tx["action_type"],
                    tx["member_id"] or "",
                    tx["target_member_id"] or "",
                    f"{tx['amount']:.2f}",
                    tx["detail"],
                ]
                for tx in txs
            ]
            self._send_csv(
                f"coopbank-transactions-{stamp}.csv",
                [
                    "รหัสรายการ",
                    "วัน-เวลา",
                    "ประเภทรายการ",
                    "รหัสสมาชิก",
                    "ผู้รับโอน",
                    "จำนวนเงิน (บาท)",
                    "รายละเอียด",
                ],
                rows,
            )
            return

        if path == "/api/export/backup.json":
            user = self._require_api_auth(("admin",))
            if not user:
                return
            stamp = datetime.now().strftime("%Y%m%d-%H%M")
            snapshot = db.get_backup_snapshot()
            raw = json.dumps(snapshot, ensure_ascii=False, indent=2).encode("utf-8")
            self._send_bytes(
                raw,
                "application/json; charset=utf-8",
                HTTPStatus.OK,
                extra_headers={
                    "Content-Disposition": f'attachment; filename="coopbank-backup-{stamp}.json"'
                },
            )
            return

        parts = [p for p in path.split("/") if p]

        # E-Receipt detail: GET /api/transactions/<id>
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "transactions":
            user = self._require_api_auth(("admin", "staff", "member"))
            if not user:
                return
            try:
                tx_id = int(parts[2])
            except ValueError:
                self._send_json(
                    {"ok": False, "message": "รหัสรายการไม่ถูกต้อง", "error_code": "VALIDATION_ERROR"},
                    HTTPStatus.BAD_REQUEST,
                )
                return
            tx = db.get_transaction_by_id(tx_id)
            if not tx:
                self._send_json(
                    {"ok": False, "message": "ไม่พบรายการธุรกรรมนี้", "error_code": "NOT_FOUND"},
                    HTTPStatus.NOT_FOUND,
                )
                return
            if user["role"] == "member":
                mid = user.get("member_id")
                if not mid or (tx["member_id"] != mid and tx["target_member_id"] != mid):
                    self._send_json(
                        {"ok": False, "message": "คุณไม่มีสิทธิ์ดูใบเสร็จของผู้อื่น", "error_code": "FORBIDDEN"},
                        HTTPStatus.FORBIDDEN,
                    )
                    return
            self._send_json(
                {"ok": True, "transaction": tx, "settings": db.get_settings()}
            )
            return

        # Member detail: GET /api/members/<id>
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "members":
            user = self._require_api_auth(("admin", "staff", "member"))
            if not user:
                return
            mid = unquote(parts[2])
            if user["role"] == "member" and user.get("member_id") != mid:
                self._send_json(
                    {"ok": False, "message": "คุณไม่มีสิทธิ์ดูข้อมูลบัญชีของสมาชิกท่านอื่น", "error_code": "FORBIDDEN"},
                    HTTPStatus.FORBIDDEN,
                )
                return
            member = db.get_member(mid)
            if not member:
                self._send_json(
                    {
                        "ok": False,
                        "message": f"ไม่พบสมาชิกหมายเลข '{mid}'",
                        "error_code": "NOT_FOUND",
                    },
                    HTTPStatus.NOT_FOUND,
                )
                return
            self._send_json({"ok": True, "member": member.to_dict()})
            return

        # Member transactions: GET /api/members/<id>/transactions
        if (
            len(parts) == 4
            and parts[0] == "api"
            and parts[1] == "members"
            and parts[3] == "transactions"
        ):
            with db._connect():
                user = self._require_api_auth(("admin", "staff", "member"))
                if not user:
                    return
                mid = unquote(parts[2])
                if user["role"] == "member" and user.get("member_id") != mid:
                    self._send_json(
                        {"ok": False, "message": "คุณไม่มีสิทธิ์ดูประวัติบัญชีของสมาชิกท่านอื่น", "error_code": "FORBIDDEN"},
                        HTTPStatus.FORBIDDEN,
                    )
                    return
                member = db.get_member(mid)
                if not member:
                    self._send_json(
                        {"ok": False, "message": f"ไม่พบสมาชิกหมายเลข '{mid}'", "error_code": "NOT_FOUND"},
                        HTTPStatus.NOT_FOUND,
                    )
                    return
                txs = db.get_transactions(limit=200, member_scope=mid)
            self._send_json(
                {"ok": True, "member": member.to_dict(), "transactions": txs}
            )
            return

        self._send_json(
            {"ok": False, "message": "Not Found", "error_code": "NOT_FOUND"},
            HTTPStatus.NOT_FOUND,
        )

    # ======================================================================
    # POST Handler
    # ======================================================================

    def _handle_post(self) -> None:
        path = urlparse(self.path).path
        body, err = self._read_json_body()
        if err is not None:
            self._send_json(err[0], err[1])
            return
        assert body is not None

        # Auth: Login
        if path == "/api/auth/login":
            ok, msg, user = db.authenticate_user(
                str(body.get("username", "")), str(body.get("password", ""))
            )
            if not ok or not user:
                self._send_json(
                    {"ok": False, "message": msg, "error_code": "UNAUTHORIZED"},
                    HTTPStatus.UNAUTHORIZED,
                )
                return
            token = sessions.create_token(user)
            self._send_json(
                {
                    "ok": True,
                    "message": msg,
                    "user": user,
                    "redirect": _home_for_role(user["role"]),
                },
                HTTPStatus.OK,
                extra_headers={"Set-Cookie": sessions.build_set_cookie_header(token)},
            )
            return

        # Auth: Logout
        if path == "/api/auth/logout":
            self._send_json(
                {"ok": True, "message": "ออกจากระบบเรียบร้อยแล้ว"},
                HTTPStatus.OK,
                extra_headers={"Set-Cookie": sessions.build_clear_cookie_header()},
            )
            return

        # Auth: Self-registration for new Member account
        if path == "/api/auth/register-member":
            try:
                share = _parse_number(body.get("share", 0), default=0.0)
                savings = _parse_number(body.get("savings", 0), default=0.0)
            except (TypeError, ValueError):
                self._send_json(
                    {
                        "ok": False,
                        "message": "กรุณากรอกจำนวนหุ้นและเงินฝากเป็นตัวเลขที่ถูกต้อง",
                        "error_code": "VALIDATION_ERROR",
                    },
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code, user = db.self_register_member_user(
                str(body.get("id", "")),
                str(body.get("name", "")),
                str(body.get("username", "")),
                str(body.get("password", "")),
                share,
                savings,
            )
            if not ok or not user:
                self._send_json(
                    {"ok": False, "message": msg, "error_code": code},
                    CODE_TO_STATUS.get(code, HTTPStatus.BAD_REQUEST),
                )
                return
            token = sessions.create_token(user)
            self._send_json(
                {
                    "ok": True,
                    "message": msg,
                    "user": user,
                    "redirect": "/portal",
                },
                HTTPStatus.CREATED,
                extra_headers={"Set-Cookie": sessions.build_set_cookie_header(token)},
            )
            return

        # Register Member (Admin & Staff)
        if path == "/api/members":
            user = self._require_api_auth(("admin", "staff"))
            if not user:
                return
            try:
                share = _parse_number(body.get("share", 0), default=0.0)
                savings = _parse_number(body.get("savings", 0), default=0.0)
            except (TypeError, ValueError):
                self._send_json(
                    {
                        "ok": False,
                        "message": "กรุณากรอกจำนวนหุ้นและเงินฝากเป็นตัวเลขที่ถูกต้อง",
                        "error_code": "VALIDATION_ERROR",
                    },
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.register_member(
                str(body.get("id", "")),
                str(body.get("name", "")),
                share,
                savings,
            )
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Transfer (Admin & Staff any; Member ONLY from own account)
        if path == "/api/transfer":
            user = self._require_api_auth(("admin", "staff", "member"))
            if not user:
                return
            from_id = str(body.get("from_id", "")).strip()
            if user["role"] == "member":
                if not user.get("member_id") or from_id != user["member_id"]:
                    self._send_json(
                        {
                            "ok": False,
                            "message": "สมาชิกสามารถโอนเงินได้เฉพาะจากบัญชีของตนเองเท่านั้น",
                            "error_code": "FORBIDDEN",
                        },
                        HTTPStatus.FORBIDDEN,
                    )
                    return
            try:
                amount = _parse_number(body.get("amount"))
            except (TypeError, ValueError):
                self._send_json(
                    {
                        "ok": False,
                        "message": "กรุณากรอกจำนวนเงินให้ถูกต้อง",
                        "error_code": "VALIDATION_ERROR",
                    },
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.transfer(from_id, str(body.get("to_id", "")), amount)
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Bulk Returns Distribution (Admin ONLY)
        if path == "/api/returns":
            user = self._require_api_auth(("admin",))
            if not user:
                return
            try:
                div_rate = _parse_number(body.get("div_rate", 0), default=0.0)
                int_rate = _parse_number(body.get("int_rate", 0), default=0.0)
            except (TypeError, ValueError):
                self._send_json(
                    {
                        "ok": False,
                        "message": "กรุณากรอกอัตราเปอร์เซ็นต์ให้ถูกต้อง",
                        "details": [],
                        "error_code": "VALIDATION_ERROR",
                    },
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, details, code = db.distribute_returns(div_rate, int_rate)
            self._send_json(
                {
                    "ok": ok,
                    "message": msg,
                    "details": details,
                    "error_code": None if ok else code,
                },
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Portal Convenience Self-Action
        if path == "/api/portal/action":
            user = self._require_api_auth(("member", "admin", "staff"))
            if not user:
                return
            mid = (
                user.get("member_id")
                if user["role"] == "member"
                else str(body.get("member_id") or user.get("member_id") or "").strip()
            )
            if not mid:
                self._send_json(
                    {
                        "ok": False,
                        "message": "บัญชีผู้ใช้นี้ยังไม่ได้เชื่อมโยงกับรหัสสมาชิก",
                        "error_code": "VALIDATION_ERROR",
                    },
                    HTTPStatus.BAD_REQUEST,
                )
                return
            action = str(body.get("action", "")).strip()
            try:
                amount = _parse_number(body.get("amount"))
            except (TypeError, ValueError):
                self._send_json(
                    {
                        "ok": False,
                        "message": "กรุณากรอกจำนวนเงินให้ถูกต้อง",
                        "error_code": "VALIDATION_ERROR",
                    },
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.perform_member_action(mid, action, amount)
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Portal Convenience Self-Transfer
        if path == "/api/portal/transfer":
            user = self._require_api_auth(("member", "admin", "staff"))
            if not user:
                return
            from_id = (
                user.get("member_id")
                if user["role"] == "member"
                else str(body.get("from_id") or user.get("member_id") or "").strip()
            )
            if not from_id:
                self._send_json(
                    {
                        "ok": False,
                        "message": "บัญชีผู้ใช้นี้ยังไม่ได้เชื่อมโยงกับรหัสสมาชิก",
                        "error_code": "VALIDATION_ERROR",
                    },
                    HTTPStatus.BAD_REQUEST,
                )
                return
            try:
                amount = _parse_number(body.get("amount"))
            except (TypeError, ValueError):
                self._send_json(
                    {
                        "ok": False,
                        "message": "กรุณากรอกจำนวนเงินให้ถูกต้อง",
                        "error_code": "VALIDATION_ERROR",
                    },
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.transfer(from_id, str(body.get("to_id", "")), amount)
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Admin: Create User
        if path == "/api/users":
            user = self._require_api_auth(("admin",))
            if not user:
                return
            ok, msg, code = db.create_user(
                str(body.get("username", "")),
                str(body.get("password", "")),
                str(body.get("full_name", "")),
                str(body.get("role", "member")),
                body.get("member_id"),
            )
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Admin: Create Announcement
        if path == "/api/announcements":
            user = self._require_api_auth(("admin",))
            if not user:
                return
            ok, msg, code = db.create_announcement(
                str(body.get("title", "")),
                str(body.get("content", "")),
                str(body.get("category", "ประกาศทั่วไป")),
                bool(body.get("is_pinned", False)),
                user["full_name"],
            )
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        parts = [p for p in path.split("/") if p]

        # Member Actions: POST /api/members/<id>/<action>
        if len(parts) == 4 and parts[0] == "api" and parts[1] == "members":
            user = self._require_api_auth(("admin", "staff", "member"))
            if not user:
                return
            mid = unquote(parts[2])
            action = parts[3]
            if user["role"] == "member" and user.get("member_id") != mid:
                self._send_json(
                    {
                        "ok": False,
                        "message": "สมาชิกสามารถทำธุรกรรมได้เฉพาะบัญชีของตนเองเท่านั้น",
                        "error_code": "FORBIDDEN",
                    },
                    HTTPStatus.FORBIDDEN,
                )
                return
            try:
                amount = _parse_number(body.get("amount"))
            except (TypeError, ValueError):
                self._send_json(
                    {
                        "ok": False,
                        "message": "กรุณากรอกจำนวนเงินให้ถูกต้อง",
                        "error_code": "VALIDATION_ERROR",
                    },
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.perform_member_action(mid, action, amount)
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Admin: Toggle Pin Announcement: POST /api/announcements/<id>/pin
        if (
            len(parts) == 4
            and parts[0] == "api"
            and parts[1] == "announcements"
            and parts[3] == "pin"
        ):
            user = self._require_api_auth(("admin",))
            if not user:
                return
            try:
                ann_id = int(parts[2])
            except ValueError:
                self._send_json(
                    {"ok": False, "message": "รหัสประกาศไม่ถูกต้อง", "error_code": "VALIDATION_ERROR"},
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.toggle_pin_announcement(ann_id)
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK),
            )
            return

        self._send_json(
            {"ok": False, "message": "Not Found", "error_code": "NOT_FOUND"},
            HTTPStatus.NOT_FOUND,
        )

    # ======================================================================
    # PUT / PATCH Handler
    # ======================================================================

    def _handle_put(self) -> None:
        path = urlparse(self.path).path
        body, err = self._read_json_body()
        if err is not None:
            self._send_json(err[0], err[1])
            return
        assert body is not None

        # Admin: Update Settings
        if path == "/api/settings":
            user = self._require_api_auth(("admin",))
            if not user:
                return
            try:
                div_r = _parse_number(body.get("default_div_rate", 5.0), default=5.0)
                int_r = _parse_number(body.get("default_int_rate", 2.0), default=2.0)
            except (TypeError, ValueError):
                self._send_json(
                    {"ok": False, "message": "กรุณากรอกอัตราเปอร์เซ็นต์ให้ถูกต้อง", "error_code": "VALIDATION_ERROR"},
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.update_settings(
                str(body.get("coop_name", "")), div_r, int_r
            )
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK),
            )
            return

        parts = [p for p in path.split("/") if p]

        # Edit Member Name (Admin & Staff)
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "members":
            user = self._require_api_auth(("admin", "staff"))
            if not user:
                return
            mid = unquote(parts[2])
            ok, msg, code = db.update_member(mid, str(body.get("name", "")))
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Edit User (Admin ONLY)
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "users":
            user = self._require_api_auth(("admin",))
            if not user:
                return
            try:
                uid = int(parts[2])
            except ValueError:
                self._send_json(
                    {"ok": False, "message": "รหัสผู้ใช้ไม่ถูกต้อง", "error_code": "VALIDATION_ERROR"},
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.update_user(
                uid=uid,
                full_name=str(body.get("full_name", "")),
                role=str(body.get("role", "member")),
                member_id=body.get("member_id"),
                is_active=bool(body.get("is_active", True)),
                new_password=str(body.get("password", "")),
                acting_user_id=user["id"],
            )
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        self._send_json(
            {"ok": False, "message": "Not Found", "error_code": "NOT_FOUND"},
            HTTPStatus.NOT_FOUND,
        )

    # ======================================================================
    # DELETE Handler
    # ======================================================================

    def _handle_delete(self) -> None:
        path = urlparse(self.path).path
        parts = [p for p in path.split("/") if p]

        # Delete Member (Admin ONLY + 0 balance check)
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "members":
            user = self._require_api_auth(("admin",))
            if not user:
                return
            mid = unquote(parts[2])
            ok, msg, code = db.delete_member(mid)
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Delete User (Admin ONLY)
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "users":
            user = self._require_api_auth(("admin",))
            if not user:
                return
            try:
                uid = int(parts[2])
            except ValueError:
                self._send_json(
                    {"ok": False, "message": "รหัสผู้ใช้ไม่ถูกต้อง", "error_code": "VALIDATION_ERROR"},
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.delete_user(uid, acting_user_id=user["id"])
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        # Delete Announcement (Admin ONLY)
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "announcements":
            user = self._require_api_auth(("admin",))
            if not user:
                return
            try:
                ann_id = int(parts[2])
            except ValueError:
                self._send_json(
                    {"ok": False, "message": "รหัสประกาศไม่ถูกต้อง", "error_code": "VALIDATION_ERROR"},
                    HTTPStatus.BAD_REQUEST,
                )
                return
            ok, msg, code = db.delete_announcement(ann_id)
            self._send_json(
                {"ok": ok, "message": msg, "error_code": None if ok else code},
                CODE_TO_STATUS.get(code, HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST),
            )
            return

        self._send_json(
            {"ok": False, "message": "Not Found", "error_code": "NOT_FOUND"},
            HTTPStatus.NOT_FOUND,
        )

    def log_message(self, format: str, *args) -> None:
        return


def create_server(
    host: str = "0.0.0.0", start_port: int = 8000
) -> tuple[ThreadingHTTPServer, int]:
    for port in range(start_port, start_port + 20):
        try:
            return ThreadingHTTPServer((host, port), CoopRequestHandler), port
        except OSError:
            continue
    raise RuntimeError("ไม่พบพอร์ตว่างสำหรับเปิดเซิร์ฟเวอร์")
