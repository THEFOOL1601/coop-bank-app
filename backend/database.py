from __future__ import annotations

import math
import os
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import datetime

from backend.auth import VALID_ROLES, hash_password, verify_password
from backend.models import CoopMember

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DB_PATH = os.path.join(PROJECT_ROOT, "data", "coop_bank.db")
SQLITE_SCHEMA_PATH = os.path.join(PROJECT_ROOT, "sql", "schema_sqlite.sql")
POSTGRES_SCHEMA_PATH = os.path.join(PROJECT_ROOT, "sql", "schema_postgres.sql")
ENV_PATH = os.path.join(PROJECT_ROOT, ".env")

MAX_ID_LENGTH = 64
MAX_NAME_LENGTH = 255
VALID_CATEGORIES = ("ประกาศทั่วไป", "ปันผล/ดอกเบี้ย", "โปรโมชันสินเชื่อ", "แจ้งปิดปรับปรุง")
SETTINGS_CACHE_TTL = 30.0
USER_CACHE_TTL = 10.0
PG_IDLE_PING_SECONDS = 25.0


def _is_finite(val: float) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(val)


def load_dotenv(env_path: str = ENV_PATH) -> None:
    """โหลดตัวแปรจากไฟล์ .env เข้า os.environ โดยไม่ต้องลงไลบรารีเพิ่ม"""
    if not os.path.isfile(env_path):
        return
    with open(env_path, "r", encoding="utf-8") as f:
        for raw_line in f:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value


class CoopDatabase:
    """
    ชั้นจัดการฐานข้อมูลสำหรับระบบสหกรณ์ออมทรัพย์
    - รองรับ PostgreSQL (ผ่าน DATABASE_URL) และ SQLite (ค่าเริ่มต้น)
    - Auto-migration ตาราง users, announcements, coop_settings อย่างปลอดภัยโดยไม่กระทบข้อมูลเดิม
    """

    def __init__(
        self,
        database_url: str | None = None,
        db_path: str = DEFAULT_DB_PATH,
    ):
        load_dotenv()
        self.database_url = (
            database_url
            if database_url is not None
            else os.environ.get("DATABASE_URL", "").strip()
        )
        self.db_path = db_path
        self.lock = threading.RLock()
        self.is_postgres = self.database_url.startswith(
            ("postgres://", "postgresql://")
        )
        self._pg_driver = None
        self._pg_conn = None
        self._pg_last_used = 0.0
        self._active_conn = None
        self._conn_depth = 0
        self._settings_cache: tuple[float, dict] | None = None
        self._user_cache: dict[int, tuple[float, dict]] = {}

        if self.is_postgres:
            if self.database_url.startswith("postgres://"):
                self.database_url = "postgresql://" + self.database_url[len("postgres://"):]
            self._pg_driver = self._import_pg_driver()
            self.backend_label = "PostgreSQL (Supabase / Cloud)"
        else:
            if os.environ.get("VERCEL") and self.db_path == DEFAULT_DB_PATH:
                self.db_path = "/tmp/coop_bank.db"
                self.backend_label = "SQLite (/tmp ephemeral — set DATABASE_URL)"
            else:
                self.backend_label = "SQLite (data/coop_bank.db)"
            os.makedirs(os.path.dirname(os.path.abspath(self.db_path)), exist_ok=True)

        skip_init = os.environ.get("COOP_SKIP_INIT", "").strip() == "1"
        force_init = os.environ.get("COOP_FORCE_INIT", "").strip() == "1"
        is_vercel_pg = bool(os.environ.get("VERCEL")) and self.is_postgres
        if not skip_init and (force_init or not is_vercel_pg):
            self._init_db()
            self._seed_defaults()

    def clear_caches(self) -> None:
        with self.lock:
            self._settings_cache = None
            self._user_cache.clear()

    def close(self) -> None:
        with self.lock:
            if self._pg_conn is not None:
                try:
                    self._pg_conn.close()
                except Exception:
                    pass
                self._pg_conn = None
                self._pg_last_used = 0.0

    @staticmethod
    def _import_pg_driver():
        try:
            import psycopg
            from psycopg.rows import dict_row

            return ("psycopg", psycopg, dict_row)
        except ImportError:
            pass
        try:
            import psycopg2
            from psycopg2.extras import RealDictCursor

            return ("psycopg2", psycopg2, RealDictCursor)
        except ImportError:
            raise RuntimeError(
                "กรุณาติดตั้งไดรเวอร์ PostgreSQL ก่อนใช้งานด้วยคำสั่ง: pip install -r requirements.txt"
            )

    @property
    def _ph(self) -> str:
        return "%s" if self.is_postgres else "?"

    def _open_pg_connection(self):
        driver_name, mod, row_helper = self._pg_driver
        pg_kwargs = {"connect_timeout": 8}
        is_local_pg = any(
            h in self.database_url for h in ("localhost", "127.0.0.1")
        )
        if "sslmode=" not in self.database_url and not is_local_pg:
            pg_kwargs["sslmode"] = "require"
        if driver_name == "psycopg":
            # Disable server-side prepared statements for Supabase PgBouncer / Transaction Pooler compatibility
            return mod.connect(
                self.database_url,
                row_factory=row_helper,
                prepare_threshold=None,
                **pg_kwargs,
            )
        return mod.connect(
            self.database_url, cursor_factory=row_helper, **pg_kwargs
        )

    def _get_or_open_pg_conn(self):
        conn = self._pg_conn
        if conn is not None:
            is_closed = bool(getattr(conn, "closed", False)) or bool(
                getattr(conn, "broken", False)
            )
            if is_closed:
                self._pg_conn = None
                conn = None
            elif (time.monotonic() - self._pg_last_used) > PG_IDLE_PING_SECONDS:
                # Lightweight liveness probe only after idle window
                try:
                    cur = conn.cursor()
                    cur.execute("SELECT 1")
                    cur.fetchone()
                    cur.close()
                    conn.commit()
                    self._pg_last_used = time.monotonic()
                except Exception:
                    try:
                        conn.close()
                    except Exception:
                        pass
                    self._pg_conn = None
                    conn = None

        if conn is None:
            conn = self._open_pg_connection()
            self._pg_conn = conn
            self._pg_last_used = time.monotonic()
        return conn

    def _drop_pg_conn(self) -> None:
        if self._pg_conn is not None:
            try:
                self._pg_conn.close()
            except Exception:
                pass
            self._pg_conn = None
            self._pg_last_used = 0.0

    @contextmanager
    def _connect(self):
        with self.lock:
            # Re-entrant reuse for composite methods (get_state, get_portal_data, etc.)
            if self._active_conn is not None:
                self._conn_depth += 1
                try:
                    yield self._active_conn
                finally:
                    self._conn_depth -= 1
                return

            if self.is_postgres:
                conn = self._get_or_open_pg_conn()
                self._active_conn = conn
                self._conn_depth = 1
                try:
                    yield conn
                    conn.commit()
                    self._pg_last_used = time.monotonic()
                except Exception:
                    try:
                        conn.rollback()
                    except Exception:
                        self._drop_pg_conn()
                    else:
                        if bool(getattr(conn, "closed", False)) or bool(
                            getattr(conn, "broken", False)
                        ):
                            self._drop_pg_conn()
                    raise
                finally:
                    self._active_conn = None
                    self._conn_depth = 0
            else:
                conn = sqlite3.connect(self.db_path, timeout=15.0)
                conn.row_factory = sqlite3.Row
                conn.execute("PRAGMA foreign_keys = ON;")
                self._active_conn = conn
                self._conn_depth = 1
                try:
                    yield conn
                    conn.commit()
                except Exception:
                    conn.rollback()
                    raise
                finally:
                    self._active_conn = None
                    self._conn_depth = 0
                    conn.close()

    def _exec(self, conn, sql: str, params: tuple | list = ()):
        if self.is_postgres:
            cur = conn.cursor()
            cur.execute(sql, params)
            return cur
        return conn.execute(sql, params)

    def _init_db(self) -> None:
        schema_path = POSTGRES_SCHEMA_PATH if self.is_postgres else SQLITE_SCHEMA_PATH
        with open(schema_path, "r", encoding="utf-8") as f:
            schema_sql = f.read()

        with self._connect() as conn:
            if self.is_postgres:
                cur = conn.cursor()
                for stmt in schema_sql.split(";"):
                    stmt = stmt.strip()
                    if stmt:
                        cur.execute(stmt)
                cur.close()
            else:
                try:
                    conn.execute("PRAGMA journal_mode = WAL;")
                    conn.execute("PRAGMA synchronous = NORMAL;")
                except sqlite3.Error:
                    pass
                conn.executescript(schema_sql)

    def _seed_defaults(self) -> None:
        """สร้างบัญชีตัวอย่าง ประกาศเริ่มต้น และค่าตั้งต้นเฉพาะเมื่อตารางยังว่าง (ไม่แตะต้องสมาชิกเดิม)"""
        ph = self._ph
        now = self._now()
        with self.lock, self._connect() as conn:
            # 1. Default cooperative settings
            default_settings = {
                "coop_name": "CoopBank สหกรณ์ออมทรัพย์",
                "default_div_rate": "5.0",
                "default_int_rate": "2.0",
                "loan_ceiling_ratio": "0.9",
            }
            for k, v in default_settings.items():
                exists = self._exec(
                    conn, f"SELECT 1 FROM coop_settings WHERE key = {ph}", (k,)
                ).fetchone()
                if not exists:
                    self._exec(
                        conn,
                        f"INSERT INTO coop_settings (key, value, updated_at) VALUES ({ph}, {ph}, {ph})",
                        (k, v, now),
                    )

            # 2. Seed demo users if users table is empty
            user_count = int(
                self._exec(conn, "SELECT COUNT(*) AS c FROM users").fetchone()["c"]
            )
            if user_count == 0:
                first_member = self._exec(
                    conn,
                    "SELECT id, name FROM members ORDER BY id ASC LIMIT 1",
                ).fetchone()
                linked_mid = first_member["id"] if first_member else None
                linked_name = (
                    first_member["name"] if first_member else "สมาชิกตัวอย่าง"
                )
                demo_pwd_override = os.environ.get("COOP_DEFAULT_DEMO_PASSWORD", "").strip()
                demo_users = [
                    ("admin", demo_pwd_override or "admin123", "ผู้ดูแลระบบสหกรณ์", "admin", None),
                    ("staff", demo_pwd_override or "staff123", "เจ้าหน้าที่เคาน์เตอร์", "staff", None),
                    (
                        linked_mid or "M001",
                        demo_pwd_override or "member123",
                        linked_name,
                        "member",
                        linked_mid,
                    ),
                ]
                for uname, pwd, fname, role, mid in demo_users:
                    self._exec(
                        conn,
                        f"""
                        INSERT INTO users (username, password_hash, full_name, role, member_id, is_active, created_at)
                        VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, 1, {ph})
                        """,
                        (uname, hash_password(pwd), fname, role, mid, now),
                    )

            # 3. Seed welcome announcements if announcements table is empty
            ann_count = int(
                self._exec(conn, "SELECT COUNT(*) AS c FROM announcements").fetchone()["c"]
            )
            if ann_count == 0:
                starter_announcements = [
                    (
                        "เปิดใช้งานระบบ CoopBank รุ่นใหม่ พร้อมพอร์ทัลสมาชิกออนไลน์",
                        "สมาชิกสามารถเข้าสู่ระบบเพื่อตรวจสอบยอดหุ้น เงินฝาก วงเงินกู้ 90% ทำธุรกรรม โอนเงิน และพิมพ์ใบเสร็จอิเล็กทรอนิกส์ (E-Receipt) ได้ตลอด 24 ชั่วโมง",
                        "ประกาศทั่วไป",
                        1,
                        "ผู้ดูแลระบบสหกรณ์",
                    ),
                    (
                        "แนวทางการคำนวณปันผลและดอกเบี้ยเงินฝากประจำปี",
                        "สหกรณ์คำนวณผลตอบแทนตามสูตร (ทุนเรือนหุ้น × อัตราปันผล%) + (เงินฝาก × อัตราดอกเบี้ย%) และโอนเข้าบัญชีออมทรัพย์อัตโนมัติ สมาชิกสามารถทดลองคำนวณล่วงหน้าได้ที่เมนูเครื่องคำนวณการเงิน",
                        "ปันผล/ดอกเบี้ย",
                        0,
                        "ผู้ดูแลระบบสหกรณ์",
                    ),
                ]
                for title, content, cat, pinned, author in starter_announcements:
                    self._exec(
                        conn,
                        f"""
                        INSERT INTO announcements (title, content, category, is_pinned, author_name, created_at)
                        VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                        """,
                        (title, content, cat, pinned, author, now),
                    )

    @staticmethod
    def _now() -> str:
        return datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    @staticmethod
    def _row_to_member(row) -> CoopMember:
        return CoopMember(
            mid=row["id"],
            name=row["name"],
            share=row["share"],
            savings=row["savings"],
            loan=row["loan"],
            created_at=row["created_at"],
        )

    @staticmethod
    def _row_to_user(row) -> dict:
        return {
            "id": int(row["id"]),
            "username": row["username"],
            "full_name": row["full_name"],
            "role": row["role"],
            "member_id": row["member_id"],
            "is_active": bool(row["is_active"]),
            "created_at": row["created_at"],
        }

    # ======================================================================
    # Auth & User Management (RBAC)
    # ======================================================================

    def authenticate_user(self, username: str, password: str) -> tuple[bool, str, dict | None]:
        uname = str(username).strip()
        if not uname or not password:
            return False, "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน", None

        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                f"SELECT id, username, password_hash, full_name, role, member_id, is_active, created_at FROM users WHERE LOWER(username) = LOWER({ph})",
                (uname,),
            ).fetchone()
            if not row or not verify_password(password, row["password_hash"]):
                return False, "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง", None
            if not int(row["is_active"]):
                return False, "บัญชีผู้ใช้นี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ", None
            return True, "เข้าสู่ระบบสำเร็จ", self._row_to_user(row)

    def get_user_by_id(self, uid: int) -> dict | None:
        uid_int = int(uid)
        now = time.monotonic()
        with self.lock:
            cached = self._user_cache.get(uid_int)
            if cached and (now - cached[0]) < USER_CACHE_TTL:
                return dict(cached[1])

            ph = self._ph
            with self._connect() as conn:
                row = self._exec(
                    conn,
                    f"SELECT id, username, full_name, role, member_id, is_active, created_at FROM users WHERE id = {ph}",
                    (uid_int,),
                ).fetchone()
                if not row:
                    self._user_cache.pop(uid_int, None)
                    return None
                user = self._row_to_user(row)
                self._user_cache[uid_int] = (time.monotonic(), user)
                return dict(user)

    def list_users(self) -> list[dict]:
        with self.lock, self._connect() as conn:
            rows = self._exec(
                conn,
                """
                SELECT u.id, u.username, u.full_name, u.role, u.member_id, u.is_active, u.created_at,
                       m.name AS member_name
                FROM users u
                LEFT JOIN members m ON m.id = u.member_id
                ORDER BY
                    CASE u.role WHEN 'admin' THEN 1 WHEN 'staff' THEN 2 ELSE 3 END,
                    u.id ASC
                """,
            ).fetchall()
            result = []
            for r in rows:
                d = self._row_to_user(r)
                d["member_name"] = r["member_name"]
                result.append(d)
            return result

    def create_user(
        self,
        username: str,
        password: str,
        full_name: str,
        role: str,
        member_id: str | None = None,
    ) -> tuple[bool, str, str]:
        uname = str(username).strip()
        fname = str(full_name).strip()
        role = str(role).strip().lower()
        mid = str(member_id).strip() if member_id else None

        if not uname or not fname:
            return False, "กรุณากรอกชื่อผู้ใช้และชื่อ-นามสกุลให้ครบถ้วน", "VALIDATION_ERROR"
        if len(uname) > 64:
            return False, "ชื่อผู้ใช้ต้องยาวไม่เกิน 64 ตัวอักษร", "VALIDATION_ERROR"
        if len(password or "") < 4:
            return False, "รหัสผ่านต้องมีความยาวอย่างน้อย 4 ตัวอักษร", "VALIDATION_ERROR"
        if role not in VALID_ROLES:
            return False, "บทบาทผู้ใช้ไม่ถูกต้อง (ต้องเป็น admin, staff หรือ member)", "VALIDATION_ERROR"

        ph = self._ph
        now = self._now()
        with self.lock, self._connect() as conn:
            exists = self._exec(
                conn, f"SELECT 1 FROM users WHERE LOWER(username) = LOWER({ph})", (uname,)
            ).fetchone()
            if exists:
                return False, f"ชื่อผู้ใช้ '{uname}' มีอยู่ในระบบแล้ว", "CONFLICT"

            if mid:
                m_row = self._exec(
                    conn, f"SELECT 1 FROM members WHERE id = {ph}", (mid,)
                ).fetchone()
                if not m_row:
                    return False, f"ไม่พบรหัสสมาชิก '{mid}' สำหรับเชื่อมโยงบัญชี", "NOT_FOUND"

            self._exec(
                conn,
                f"""
                INSERT INTO users (username, password_hash, full_name, role, member_id, is_active, created_at)
                VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, 1, {ph})
                """,
                (uname, hash_password(password), fname, role, mid, now),
            )
            return True, f"สร้างบัญชีผู้ใช้ '{uname}' ({role}) สำเร็จ", "CREATED"

    def update_user(
        self,
        uid: int,
        full_name: str,
        role: str,
        member_id: str | None,
        is_active: bool,
        new_password: str = "",
        acting_user_id: int | None = None,
    ) -> tuple[bool, str, str]:
        fname = str(full_name).strip()
        role = str(role).strip().lower()
        mid = str(member_id).strip() if member_id else None

        if not fname:
            return False, "กรุณาระบุชื่อ-นามสกุล", "VALIDATION_ERROR"
        if role not in VALID_ROLES:
            return False, "บทบาทผู้ใช้ไม่ถูกต้อง", "VALIDATION_ERROR"
        if new_password and len(new_password) < 4:
            return False, "รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 4 ตัวอักษร", "VALIDATION_ERROR"

        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                f"SELECT id, username, role, is_active FROM users WHERE id = {ph}",
                (int(uid),),
            ).fetchone()
            if not row:
                return False, "ไม่พบบัญชีผู้ใช้นี้", "NOT_FOUND"

            # Prevent removing or disabling the last active admin
            was_active_admin = row["role"] == "admin" and bool(row["is_active"])
            will_be_active_admin = role == "admin" and bool(is_active)
            if was_active_admin and not will_be_active_admin:
                admin_count = int(
                    self._exec(
                        conn,
                        "SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1",
                    ).fetchone()["c"]
                )
                if admin_count <= 1:
                    return (
                        False,
                        "ไม่สามารถลดสิทธิ์หรือระงับผู้ดูแลระบบคนสุดท้ายได้",
                        "CONFLICT",
                    )

            if acting_user_id is not None and int(uid) == int(acting_user_id) and not is_active:
                return False, "ไม่สามารถระงับบัญชีของตนเองที่กำลังใช้งานอยู่ได้", "CONFLICT"

            if mid:
                m_row = self._exec(
                    conn, f"SELECT 1 FROM members WHERE id = {ph}", (mid,)
                ).fetchone()
                if not m_row:
                    return False, f"ไม่พบรหัสสมาชิก '{mid}' สำหรับเชื่อมโยง", "NOT_FOUND"

            active_val = 1 if is_active else 0
            if new_password:
                self._exec(
                    conn,
                    f"""
                    UPDATE users
                    SET full_name = {ph}, role = {ph}, member_id = {ph}, is_active = {ph}, password_hash = {ph}
                    WHERE id = {ph}
                    """,
                    (fname, role, mid, active_val, hash_password(new_password), int(uid)),
                )
            else:
                self._exec(
                    conn,
                    f"""
                    UPDATE users
                    SET full_name = {ph}, role = {ph}, member_id = {ph}, is_active = {ph}
                    WHERE id = {ph}
                    """,
                    (fname, role, mid, active_val, int(uid)),
                )
            self._user_cache.pop(int(uid), None)
            return True, f"อัปเดตข้อมูลผู้ใช้ '{row['username']}' เรียบร้อยแล้ว", "OK"

    def delete_user(self, uid: int, acting_user_id: int | None = None) -> tuple[bool, str, str]:
        if acting_user_id is not None and int(uid) == int(acting_user_id):
            return False, "ไม่สามารถลบบัญชีผู้ใช้ของตนเองได้", "CONFLICT"

        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                f"SELECT id, username, role, is_active FROM users WHERE id = {ph}",
                (int(uid),),
            ).fetchone()
            if not row:
                return False, "ไม่พบบัญชีผู้ใช้นี้", "NOT_FOUND"

            if row["role"] == "admin" and bool(row["is_active"]):
                admin_count = int(
                    self._exec(
                        conn,
                        "SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1",
                    ).fetchone()["c"]
                )
                if admin_count <= 1:
                    return False, "ไม่สามารถลบผู้ดูแลระบบคนสุดท้ายได้", "CONFLICT"

            self._exec(conn, f"DELETE FROM users WHERE id = {ph}", (int(uid),))
            self._user_cache.pop(int(uid), None)
            return True, f"ลบบัญชีผู้ใช้ '{row['username']}' เรียบร้อยแล้ว", "OK"

    def self_register_member_user(
        self,
        mid: str,
        name: str,
        username: str,
        password: str,
        share: float = 0.0,
        savings: float = 0.0,
    ) -> tuple[bool, str, str, dict | None]:
        mid = str(mid).strip()
        name = str(name).strip()
        uname = str(username).strip()
        if not mid or not name or not uname:
            return False, "กรุณากรอกรหัสสมาชิก ชื่อ-นามสกุล และชื่อผู้ใช้ให้ครบถ้วน", "VALIDATION_ERROR", None
        if len(mid) > MAX_ID_LENGTH or len(uname) > 64 or len(name) > MAX_NAME_LENGTH:
            return False, "ความยาวข้อมูลเกินกำหนด", "VALIDATION_ERROR", None
        if len(password or "") < 4:
            return False, "รหัสผ่านต้องมีความยาวอย่างน้อย 4 ตัวอักษร", "VALIDATION_ERROR", None
        if not _is_finite(share) or not _is_finite(savings) or share < 0 or savings < 0:
            return False, "หุ้นและเงินฝากเริ่มต้นต้องไม่ติดลบ", "VALIDATION_ERROR", None

        ph = self._ph
        now = self._now()
        with self.lock, self._connect() as conn:
            if self._exec(conn, f"SELECT 1 FROM members WHERE id = {ph}", (mid,)).fetchone():
                return False, f"รหัสสมาชิก '{mid}' มีอยู่ในระบบแล้ว", "CONFLICT", None
            if self._exec(conn, f"SELECT 1 FROM users WHERE LOWER(username) = LOWER({ph})", (uname,)).fetchone():
                return False, f"ชื่อผู้ใช้ '{uname}' ถูกใช้งานแล้ว", "CONFLICT", None

            member = CoopMember(mid, name, share, savings, 0.0, now)
            self._exec(
                conn,
                f"""
                INSERT INTO members (id, name, share, savings, loan, created_at)
                VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (member.id, member.name, member.share, member.savings, member.loan, now),
            )
            msg = (
                f"สมัครสมาชิก [{member.id}] {member.name} สำเร็จ "
                f"(หุ้น {member.share:,.2f} บาท, เงินฝาก {member.savings:,.2f} บาท)"
            )
            self._exec(
                conn,
                f"""
                INSERT INTO transactions (member_id, target_member_id, action_type, amount, detail, created_at)
                VALUES ({ph}, NULL, {ph}, {ph}, {ph}, {ph})
                """,
                (member.id, "สมัครสมาชิก", round(share + savings, 2), msg, now),
            )
            self._exec(
                conn,
                f"""
                INSERT INTO users (username, password_hash, full_name, role, member_id, is_active, created_at)
                VALUES ({ph}, {ph}, {ph}, 'member', {ph}, 1, {ph})
                """,
                (uname, hash_password(password), member.name, member.id, now),
            )
            created_user = self._exec(
                conn,
                f"SELECT id, username, full_name, role, member_id, is_active, created_at FROM users WHERE LOWER(username) = LOWER({ph})",
                (uname,),
            ).fetchone()
            return True, msg, "CREATED", self._row_to_user(created_user)

    # ======================================================================
    # Announcements & Settings
    # ======================================================================

    def list_announcements(self, limit: int = 50) -> list[dict]:
        ph = self._ph
        safe_limit = min(200, max(1, int(limit)))
        with self.lock, self._connect() as conn:
            rows = self._exec(
                conn,
                f"""
                SELECT id, title, content, category, is_pinned, author_name, created_at
                FROM announcements
                ORDER BY is_pinned DESC, id DESC
                LIMIT {ph}
                """,
                (safe_limit,),
            ).fetchall()
            return [
                {
                    "id": int(r["id"]),
                    "title": r["title"],
                    "content": r["content"],
                    "category": r["category"],
                    "is_pinned": bool(r["is_pinned"]),
                    "author_name": r["author_name"],
                    "created_at": r["created_at"],
                }
                for r in rows
            ]

    def create_announcement(
        self, title: str, content: str, category: str, is_pinned: bool, author_name: str
    ) -> tuple[bool, str, str]:
        title = str(title).strip()
        content = str(content).strip()
        category = str(category).strip() or "ประกาศทั่วไป"
        if not title or not content:
            return False, "กรุณากรอกหัวข้อและเนื้อหาประกาศให้ครบถ้วน", "VALIDATION_ERROR"
        if category not in VALID_CATEGORIES:
            category = "ประกาศทั่วไป"

        ph = self._ph
        with self.lock, self._connect() as conn:
            self._exec(
                conn,
                f"""
                INSERT INTO announcements (title, content, category, is_pinned, author_name, created_at)
                VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (title, content, category, 1 if is_pinned else 0, author_name, self._now()),
            )
            return True, f"เผยแพร่ประกาศ '{title}' เรียบร้อยแล้ว", "CREATED"

    def toggle_pin_announcement(self, ann_id: int) -> tuple[bool, str, str]:
        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                f"SELECT id, is_pinned FROM announcements WHERE id = {ph}",
                (int(ann_id),),
            ).fetchone()
            if not row:
                return False, "ไม่พบประกาศนี้", "NOT_FOUND"
            new_val = 0 if int(row["is_pinned"]) else 1
            self._exec(
                conn,
                f"UPDATE announcements SET is_pinned = {ph} WHERE id = {ph}",
                (new_val, int(ann_id)),
            )
            return True, "ปักหมุดประกาศแล้ว" if new_val else "ยกเลิกการปักหมุดแล้ว", "OK"

    def delete_announcement(self, ann_id: int) -> tuple[bool, str, str]:
        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn, f"SELECT id FROM announcements WHERE id = {ph}", (int(ann_id),)
            ).fetchone()
            if not row:
                return False, "ไม่พบประกาศนี้", "NOT_FOUND"
            self._exec(conn, f"DELETE FROM announcements WHERE id = {ph}", (int(ann_id),))
            return True, "ลบประกาศเรียบร้อยแล้ว", "OK"

    def get_settings(self) -> dict:
        now = time.monotonic()
        with self.lock:
            if self._settings_cache and (now - self._settings_cache[0]) < SETTINGS_CACHE_TTL:
                return dict(self._settings_cache[1])
            with self._connect() as conn:
                rows = self._exec(conn, "SELECT key, value FROM coop_settings").fetchall()
                raw = {r["key"]: r["value"] for r in rows}
                settings = {
                    "coop_name": raw.get("coop_name", "CoopBank สหกรณ์ออมทรัพย์"),
                    "default_div_rate": float(raw.get("default_div_rate", "5.0")),
                    "default_int_rate": float(raw.get("default_int_rate", "2.0")),
                    "loan_ceiling_ratio": 0.9,
                }
                self._settings_cache = (time.monotonic(), settings)
                return dict(settings)

    def update_settings(
        self, coop_name: str, default_div_rate: float, default_int_rate: float
    ) -> tuple[bool, str, str]:
        name = str(coop_name).strip()
        if not name:
            return False, "กรุณาระบุชื่อสหกรณ์", "VALIDATION_ERROR"
        if (
            not _is_finite(default_div_rate)
            or not _is_finite(default_int_rate)
            or default_div_rate < 0
            or default_int_rate < 0
        ):
            return False, "อัตราปันผลและดอกเบี้ยเริ่มต้นต้องไม่ติดลบ", "VALIDATION_ERROR"

        ph = self._ph
        now = self._now()
        updates = {
            "coop_name": name[:120],
            "default_div_rate": str(round(default_div_rate, 2)),
            "default_int_rate": str(round(default_int_rate, 2)),
            "loan_ceiling_ratio": "0.9",
        }
        with self.lock, self._connect() as conn:
            for k, v in updates.items():
                exists = self._exec(
                    conn, f"SELECT 1 FROM coop_settings WHERE key = {ph}", (k,)
                ).fetchone()
                if exists:
                    self._exec(
                        conn,
                        f"UPDATE coop_settings SET value = {ph}, updated_at = {ph} WHERE key = {ph}",
                        (v, now, k),
                    )
                else:
                    self._exec(
                        conn,
                        f"INSERT INTO coop_settings (key, value, updated_at) VALUES ({ph}, {ph}, {ph})",
                        (k, v, now),
                    )
            self._settings_cache = None
            return True, "บันทึกการตั้งค่านโยบายสหกรณ์เรียบร้อยแล้ว", "OK"

    # ======================================================================
    # Members, Transactions & Analytics (OOP Rules Preserved)
    # ======================================================================

    def get_all_members(self) -> list[CoopMember]:
        with self.lock, self._connect() as conn:
            cur = self._exec(
                conn,
                "SELECT id, name, share, savings, loan, created_at FROM members ORDER BY id ASC",
            )
            return [self._row_to_member(r) for r in cur.fetchall()]

    def get_member(self, mid: str) -> CoopMember | None:
        mid = str(mid).strip()
        if not mid:
            return None
        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                f"SELECT id, name, share, savings, loan, created_at FROM members WHERE id = {ph}",
                (mid,),
            ).fetchone()
            return self._row_to_member(row) if row else None

    def get_recipients_for_member(self, exclude_mid: str) -> list[dict]:
        """คืนเฉพาะรหัสและชื่อสมาชิกปลายทาง (ไม่เปิดเผยยอดเงินของผู้อื่น)"""
        ph = self._ph
        with self.lock, self._connect() as conn:
            rows = self._exec(
                conn,
                f"SELECT id, name FROM members WHERE id <> {ph} ORDER BY id ASC",
                (exclude_mid,),
            ).fetchall()
            return [{"id": r["id"], "name": r["name"]} for r in rows]

    def get_summary(self) -> dict:
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                """
                SELECT
                    COUNT(*) AS member_count,
                    COALESCE(SUM(share), 0.0) AS total_share,
                    COALESCE(SUM(savings), 0.0) AS total_savings,
                    COALESCE(SUM(loan), 0.0) AS total_loan
                FROM members
                """,
            ).fetchone()
            total_share = round(float(row["total_share"]), 2)
            total_savings = round(float(row["total_savings"]), 2)
            total_loan = round(float(row["total_loan"]), 2)
            total_assets = round(total_share + total_savings, 2)
            credit_capacity = round(max(0.0, (total_share * 0.9) - total_loan), 2)
            loan_utilization = (
                round((total_loan / (total_share * 0.9)) * 100.0, 1)
                if total_share > 0
                else 0.0
            )
            return {
                "member_count": int(row["member_count"]),
                "total_share": total_share,
                "total_savings": total_savings,
                "total_loan": total_loan,
                "total_assets": total_assets,
                "credit_capacity": credit_capacity,
                "loan_utilization_pct": loan_utilization,
            }

    def get_analytics(self) -> dict:
        with self.lock, self._connect() as conn:
            rows = self._exec(
                conn,
                """
                SELECT action_type, COUNT(*) AS tx_count, COALESCE(SUM(amount), 0.0) AS total_amount
                FROM transactions
                GROUP BY action_type
                ORDER BY total_amount DESC
                """,
            ).fetchall()
            by_action = [
                {
                    "action_type": r["action_type"],
                    "count": int(r["tx_count"]),
                    "total_amount": round(float(r["total_amount"]), 2),
                }
                for r in rows
            ]
            return {"by_action": by_action}

    def get_transactions(
        self,
        limit: int = 100,
        action_type: str = "",
        search: str = "",
        member_scope: str | None = None,
    ) -> list[dict]:
        ph = self._ph
        like_op = "ILIKE" if self.is_postgres else "LIKE"
        clauses = []
        params: list = []

        if member_scope:
            clauses.append(f"(member_id = {ph} OR target_member_id = {ph})")
            params.extend([member_scope, member_scope])

        if action_type:
            clauses.append(f"action_type = {ph}")
            params.append(action_type)

        if search:
            like = f"%{search}%"
            clauses.append(
                f"(COALESCE(member_id, '') {like_op} {ph} "
                f"OR COALESCE(target_member_id, '') {like_op} {ph} "
                f"OR detail {like_op} {ph})"
            )
            params.extend([like, like, like])

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        safe_limit = min(1000, max(1, int(limit)))
        sql = f"""
            SELECT id, member_id, target_member_id, action_type, amount, detail, created_at
            FROM transactions
            {where_sql}
            ORDER BY id DESC
            LIMIT {ph}
        """
        params.append(safe_limit)

        with self.lock, self._connect() as conn:
            rows = self._exec(conn, sql, params).fetchall()
            return [
                {
                    "id": int(r["id"]),
                    "member_id": r["member_id"],
                    "target_member_id": r["target_member_id"],
                    "action_type": r["action_type"],
                    "amount": round(float(r["amount"]), 2),
                    "detail": r["detail"],
                    "created_at": r["created_at"],
                }
                for r in rows
            ]

    def get_transaction_by_id(self, tx_id: int) -> dict | None:
        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                f"""
                SELECT t.id, t.member_id, t.target_member_id, t.action_type, t.amount, t.detail, t.created_at,
                       m1.name AS member_name, m2.name AS target_member_name
                FROM transactions t
                LEFT JOIN members m1 ON m1.id = t.member_id
                LEFT JOIN members m2 ON m2.id = t.target_member_id
                WHERE t.id = {ph}
                """,
                (int(tx_id),),
            ).fetchone()
            if not row:
                return None
            return {
                "id": int(row["id"]),
                "reference_no": f"COOP-{int(row['id']):06d}",
                "member_id": row["member_id"],
                "member_name": row["member_name"],
                "target_member_id": row["target_member_id"],
                "target_member_name": row["target_member_name"],
                "action_type": row["action_type"],
                "amount": round(float(row["amount"]), 2),
                "detail": row["detail"],
                "created_at": row["created_at"],
            }

    @staticmethod
    def _summarize_members(members: list[CoopMember]) -> dict:
        total_share = round(sum(m.share for m in members), 2)
        total_savings = round(sum(m.savings for m in members), 2)
        total_loan = round(sum(m.loan for m in members), 2)
        total_assets = round(total_share + total_savings, 2)
        credit_capacity = round(max(0.0, (total_share * 0.9) - total_loan), 2)
        loan_utilization = (
            round((total_loan / (total_share * 0.9)) * 100.0, 1)
            if total_share > 0
            else 0.0
        )
        return {
            "member_count": len(members),
            "total_share": total_share,
            "total_savings": total_savings,
            "total_loan": total_loan,
            "total_assets": total_assets,
            "credit_capacity": credit_capacity,
            "loan_utilization_pct": loan_utilization,
        }

    def get_state(self) -> dict:
        with self.lock, self._connect():
            members = self.get_all_members()
            return {
                "backend": self.backend_label,
                "members": [m.to_dict() for m in members],
                "summary": self._summarize_members(members),
                "analytics": self.get_analytics(),
                "transactions": self.get_transactions(limit=20),
                "announcements": self.list_announcements(limit=5),
                "settings": self.get_settings(),
            }

    def get_portal_data(self, member_id: str | None) -> dict:
        with self.lock, self._connect():
            member = self.get_member(member_id) if member_id else None
            txs = (
                self.get_transactions(limit=100, member_scope=member.id)
                if member
                else []
            )
            recipients = (
                self.get_recipients_for_member(member.id) if member else []
            )
            return {
                "backend": self.backend_label,
                "member": member.to_dict() if member else None,
                "transactions": txs,
                "recipients": recipients,
                "announcements": self.list_announcements(limit=6),
                "settings": self.get_settings(),
            }

    def get_backup_snapshot(self) -> dict:
        with self.lock, self._connect():
            members = self.get_all_members()
            return {
                "exported_at": self._now(),
                "backend": self.backend_label,
                "settings": self.get_settings(),
                "summary": self._summarize_members(members),
                "members": [m.to_dict() for m in members],
                "transactions": self.get_transactions(limit=1000),
                "announcements": self.list_announcements(limit=200),
            }

    def register_member(
        self, mid: str, name: str, share: float, savings: float
    ) -> tuple[bool, str, str]:
        mid = str(mid).strip()
        name = str(name).strip()
        if not mid or not name:
            return False, "กรุณากรอกรหัสสมาชิกและชื่อ-นามสกุลให้ครบถ้วน", "VALIDATION_ERROR"
        if len(mid) > MAX_ID_LENGTH:
            return False, f"รหัสสมาชิกต้องยาวไม่เกิน {MAX_ID_LENGTH} ตัวอักษร", "VALIDATION_ERROR"
        if len(name) > MAX_NAME_LENGTH:
            return False, f"ชื่อสมาชิกต้องยาวไม่เกิน {MAX_NAME_LENGTH} ตัวอักษร", "VALIDATION_ERROR"
        if not _is_finite(share) or not _is_finite(savings) or share < 0 or savings < 0:
            return False, "หุ้นและเงินฝากเริ่มต้นต้องเป็นตัวเลขที่ไม่ติดลบ", "VALIDATION_ERROR"

        ph = self._ph
        now = self._now()
        with self.lock, self._connect() as conn:
            exists = self._exec(
                conn, f"SELECT 1 FROM members WHERE id = {ph}", (mid,)
            ).fetchone()
            if exists:
                return False, f"รหัสสมาชิก '{mid}' มีอยู่ในระบบแล้ว", "CONFLICT"

            member = CoopMember(mid, name, share, savings, 0.0, now)
            self._exec(
                conn,
                f"""
                INSERT INTO members (id, name, share, savings, loan, created_at)
                VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (member.id, member.name, member.share, member.savings, member.loan, now),
            )
            msg = (
                f"สมัครสมาชิก [{member.id}] {member.name} สำเร็จ "
                f"(หุ้น {member.share:,.2f} บาท, เงินฝาก {member.savings:,.2f} บาท)"
            )
            self._exec(
                conn,
                f"""
                INSERT INTO transactions (member_id, target_member_id, action_type, amount, detail, created_at)
                VALUES ({ph}, NULL, {ph}, {ph}, {ph}, {ph})
                """,
                (member.id, "สมัครสมาชิก", round(share + savings, 2), msg, now),
            )
            return True, msg, "CREATED"

    def update_member(self, mid: str, name: str) -> tuple[bool, str, str]:
        mid = str(mid).strip()
        name = str(name).strip()
        if not name:
            return False, "กรุณาระบุชื่อ-นามสกุลสมาชิก", "VALIDATION_ERROR"
        if len(name) > MAX_NAME_LENGTH:
            return False, f"ชื่อสมาชิกต้องยาวไม่เกิน {MAX_NAME_LENGTH} ตัวอักษร", "VALIDATION_ERROR"

        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                f"SELECT id, name, share, savings, loan, created_at FROM members WHERE id = {ph}",
                (mid,),
            ).fetchone()
            if not row:
                return False, f"ไม่พบสมาชิกหมายเลข '{mid}'", "NOT_FOUND"

            old_name = row["name"]
            if old_name == name:
                return True, f"ข้อมูลสมาชิก [{mid}] เป็นปัจจุบันอยู่แล้ว", "OK"

            self._exec(
                conn,
                f"UPDATE members SET name = {ph} WHERE id = {ph}",
                (name, mid),
            )
            msg = f"แก้ไขชื่อสมาชิก [{mid}] จาก '{old_name}' เป็น '{name}' สำเร็จ"
            self._exec(
                conn,
                f"""
                INSERT INTO transactions (member_id, target_member_id, action_type, amount, detail, created_at)
                VALUES ({ph}, NULL, {ph}, {ph}, {ph}, {ph})
                """,
                (mid, "แก้ไขข้อมูล", 0.0, msg, self._now()),
            )
            return True, msg, "OK"

    def delete_member(self, mid: str) -> tuple[bool, str, str]:
        mid = str(mid).strip()
        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                f"SELECT id, name, share, savings, loan, created_at FROM members WHERE id = {ph}",
                (mid,),
            ).fetchone()
            if not row:
                return False, f"ไม่พบสมาชิกหมายเลข '{mid}'", "NOT_FOUND"

            member = self._row_to_member(row)
            if (
                abs(member.share) >= 0.005
                or abs(member.savings) >= 0.005
                or abs(member.loan) >= 0.005
            ):
                return (
                    False,
                    (
                        f"ไม่สามารถลบสมาชิก [{member.id}] ได้ เนื่องจากยังมียอดคงค้าง "
                        f"(หุ้น {member.share:,.2f} ฿, เงินฝาก {member.savings:,.2f} ฿, หนี้ {member.loan:,.2f} ฿) "
                        "— กรุณาเคลียร์ยอดให้เป็น 0.00 ก่อนปิดบัญชี"
                    ),
                    "CONFLICT",
                )

            msg = f"ปิดบัญชีและลบสมาชิก [{member.id}] {member.name} เรียบร้อยแล้ว"
            self._exec(
                conn,
                f"""
                INSERT INTO transactions (member_id, target_member_id, action_type, amount, detail, created_at)
                VALUES (NULL, NULL, {ph}, {ph}, {ph}, {ph})
                """,
                ("ปิดบัญชีสมาชิก", 0.0, msg, self._now()),
            )
            self._exec(conn, f"DELETE FROM members WHERE id = {ph}", (member.id,))
            return True, msg, "OK"

    def perform_member_action(
        self, mid: str, action: str, amount: float
    ) -> tuple[bool, str, str]:
        action_labels = {
            "buy-share": "ซื้อหุ้น",
            "deposit": "ฝากเงิน",
            "withdraw": "ถอนเงิน",
            "loan": "กู้เงิน",
            "pay-loan": "คืนหนี้",
        }
        if action not in action_labels:
            return False, "ไม่รองรับประเภทรายการนี้", "VALIDATION_ERROR"
        if not _is_finite(amount):
            return False, "กรุณากรอกจำนวนเงินให้ถูกต้อง", "VALIDATION_ERROR"

        ph = self._ph
        with self.lock, self._connect() as conn:
            row = self._exec(
                conn,
                f"SELECT id, name, share, savings, loan, created_at FROM members WHERE id = {ph}",
                (mid,),
            ).fetchone()
            if not row:
                return False, f"ไม่พบสมาชิกหมายเลข '{mid}'", "NOT_FOUND"

            member = self._row_to_member(row)
            method_map = {
                "buy-share": member.buy_share,
                "deposit": member.deposit,
                "withdraw": member.withdraw,
                "loan": member.request_loan,
                "pay-loan": member.pay_loan,
            }
            ok, msg = method_map[action](amount)
            if not ok:
                return False, msg, "VALIDATION_ERROR"

            self._exec(
                conn,
                f"UPDATE members SET share = {ph}, savings = {ph}, loan = {ph} WHERE id = {ph}",
                (member.share, member.savings, member.loan, member.id),
            )
            detail = f"[{member.id}] {member.name}: {msg}"
            self._exec(
                conn,
                f"""
                INSERT INTO transactions (member_id, target_member_id, action_type, amount, detail, created_at)
                VALUES ({ph}, NULL, {ph}, {ph}, {ph}, {ph})
                """,
                (member.id, action_labels[action], round(amount, 2), detail, self._now()),
            )
            return True, msg, "OK"

    def transfer(self, from_id: str, to_id: str, amount: float) -> tuple[bool, str, str]:
        from_id = str(from_id).strip()
        to_id = str(to_id).strip()
        if not _is_finite(amount):
            return False, "กรุณากรอกจำนวนเงินให้ถูกต้อง", "VALIDATION_ERROR"

        ph = self._ph
        with self.lock, self._connect() as conn:
            r1 = self._exec(
                conn,
                f"SELECT id, name, share, savings, loan, created_at FROM members WHERE id = {ph}",
                (from_id,),
            ).fetchone()
            r2 = self._exec(
                conn,
                f"SELECT id, name, share, savings, loan, created_at FROM members WHERE id = {ph}",
                (to_id,),
            ).fetchone()
            if not r1:
                return False, f"ไม่พบผู้โอนรหัส '{from_id}'", "NOT_FOUND"
            if not r2:
                return False, f"ไม่พบผู้รับรหัส '{to_id}'", "NOT_FOUND"

            m1 = self._row_to_member(r1)
            m2 = self._row_to_member(r2)
            ok, msg = m1.transfer(m2, amount)
            if not ok:
                return False, msg, "VALIDATION_ERROR"

            self._exec(
                conn, f"UPDATE members SET savings = {ph} WHERE id = {ph}", (m1.savings, m1.id)
            )
            self._exec(
                conn, f"UPDATE members SET savings = {ph} WHERE id = {ph}", (m2.savings, m2.id)
            )
            detail = f"[{m1.id} -> {m2.id}] {msg}"
            self._exec(
                conn,
                f"""
                INSERT INTO transactions (member_id, target_member_id, action_type, amount, detail, created_at)
                VALUES ({ph}, {ph}, {ph}, {ph}, {ph}, {ph})
                """,
                (m1.id, m2.id, "โอนเงิน", round(amount, 2), detail, self._now()),
            )
            return True, msg, "OK"

    def distribute_returns(
        self, div_r: float, int_r: float
    ) -> tuple[bool, str, list[str], str]:
        if not _is_finite(div_r) or not _is_finite(int_r) or div_r < 0 or int_r < 0:
            return False, "อัตราปันผลและดอกเบี้ยต้องเป็นตัวเลขที่ไม่ติดลบ", [], "VALIDATION_ERROR"

        ph = self._ph
        with self.lock, self._connect() as conn:
            rows = self._exec(
                conn,
                "SELECT id, name, share, savings, loan, created_at FROM members ORDER BY id ASC",
            ).fetchall()
            if not rows:
                return False, "ยังไม่มีสมาชิกในระบบ", [], "VALIDATION_ERROR"

            now = self._now()
            details: list[str] = []
            total_paid = 0.0

            for r in rows:
                member = self._row_to_member(r)
                ret, msg = member.calc_returns(div_r, int_r)
                total_paid += ret
                details.append(msg)
                self._exec(
                    conn,
                    f"UPDATE members SET savings = {ph} WHERE id = {ph}",
                    (member.savings, member.id),
                )
                self._exec(
                    conn,
                    f"""
                    INSERT INTO transactions (member_id, target_member_id, action_type, amount, detail, created_at)
                    VALUES ({ph}, NULL, {ph}, {ph}, {ph}, {ph})
                    """,
                    (member.id, "ปันผล/ดอกเบี้ย", round(ret, 2), f"[{member.id}] {msg}", now),
                )

            summary_msg = (
                f"จ่ายปันผล ({div_r:g}%) และดอกเบี้ย ({int_r:g}%) "
                f"ให้สมาชิก {len(rows)} คน รวมทั้งสิ้น {total_paid:,.2f} บาท"
            )
            return True, summary_msg, details, "OK"
