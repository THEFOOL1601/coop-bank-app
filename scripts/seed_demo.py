#!/usr/bin/env python3
"""
Idempotent realistic demo seeder for CoopBank (works on both SQLite & PostgreSQL/Supabase).

Usage:
  python scripts/seed_demo.py                  # Seed default DB (DATABASE_URL or data/coop_bank.db)
  python scripts/seed_demo.py --db-path ...    # Seed a specific SQLite file (e.g. isolated test copy)
  python scripts/seed_demo.py --reset          # Wipe existing rows before re-seeding (explicit opt-in)
"""
from __future__ import annotations

import argparse
import os
import sys
from datetime import datetime, timedelta

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from backend.database import CoopDatabase

SEED_VERSION = "demo_v1"

# 25 realistic Thai cooperative members (M004 - M028)
DEMO_MEMBERS = [
    # High-share executive savers (M004 - M008)
    ("M004", "สมชาย วัฒนากูล", 180000.0, 240000.0),
    ("M005", "สุกัญญา รัตนโชติ", 220000.0, 310000.0),
    ("M006", "กิตติพงศ์ เจริญสุข", 150000.0, 195000.0),
    ("M007", "ปิยะนุช อรุณสวัสดิ์", 120000.0, 165000.0),
    ("M008", "ธนกร พิพัฒน์พงศ์", 95000.0, 130000.0),
    # Borrowers ~20% utilization (M009 - M010)
    ("M009", "ณัฐวุฒิ ศรีสุวรรณ", 80000.0, 45000.0),
    ("M010", "วราภรณ์ มณีรัตน์", 100000.0, 62000.0),
    # Borrowers ~55% utilization (M011 - M013)
    ("M011", "พงศกร ชัยมงคล", 70000.0, 35000.0),
    ("M012", "กนกวรรณ ทองคำ", 90000.0, 48000.0),
    ("M013", "อนุชา บุญมี", 65000.0, 28000.0),
    # Borrowers ~85% utilization (M014 - M015)
    ("M014", "ศิริพร แก้วมณี", 80000.0, 22000.0),
    ("M015", "วีระยุทธ แสงทอง", 110000.0, 40000.0),
    # Borrowers right at 90% ceiling (M016 - M017)
    ("M016", "พรทิพย์ จันทร์เพ็ญ", 60000.0, 18000.0),
    ("M017", "เอกชัย วงศ์สุวรรณ", 50000.0, 15000.0),
    # Debt-free steady savers (M018 - M023)
    ("M018", "ชลธิชา ประเสริฐศรี", 45000.0, 82000.0),
    ("M019", "ภูริภัทร เดชากุล", 55000.0, 74000.0),
    ("M020", "รุ่งทิวา สมพงษ์", 38000.0, 51000.0),
    ("M021", "จตุพล นาคสุวรรณ", 42000.0, 64000.0),
    ("M022", "อัญชลี หอมจันทร์", 30000.0, 49000.0),
    ("M023", "ธีรภัทร์ อินทรักษา", 62000.0, 91000.0),
    # New small-balance members (M024 - M026)
    ("M024", "พิมพ์ชนก ลีลาวดี", 5000.0, 8500.0),
    ("M025", "ปฏิภาณ ขจรศักดิ์", 8000.0, 12000.0),
    ("M026", "กัญญารัตน์ ภูมิพัฒน์", 3000.0, 4500.0),
    # Zero-balance members (for Safe-Delete testing)
    ("M027", "สมศักดิ์ เตรียมปิดบัญชี", 0.0, 0.0),
    ("M028", "นฤมล ทดสอบปิดบัญชี", 0.0, 0.0),
]

DEMO_ANNOUNCEMENTS = [
    (
        "ประกาศอัตราเงินปันผลและดอกเบี้ยเงินฝากประจำปี 2569",
        "คณะกรรมการสหกรณ์มีมติเห็นชอบอัตราเงินปันผลทุนเรือนหุ้น 5.0% ต่อปี และดอกเบี้ยเงินฝากออมทรัพย์ 2.0% ต่อปี โดยจะโอนเข้าบัญชีออมทรัพย์สมาชิกอัตโนมัติหลังปิดงบดุล",
        "ปันผล/ดอกเบี้ย",
        True,
    ),
    (
        "โครงการสินเชื่อสวัสดิการสมาชิก ดอกเบี้ยพิเศษ 5.5% ต่อปี",
        "สมาชิกที่ถือทุนเรือนหุ้นครบตามเกณฑ์สามารถยื่นกู้ได้สูงสุด 90% ของมูลค่าหุ้นหักหนี้คงค้าง ผ่านพอร์ทัลสมาชิกหรือเคาน์เตอร์สหกรณ์ได้ตั้งแต่วันนี้",
        "โปรโมชันสินเชื่อ",
        True,
    ),
    (
        "แจ้งกำหนดการปรับปรุงระบบสำรองข้อมูลประจำเดือน",
        "ระบบจะทำการสำรองฐานข้อมูลอัตโนมัติทุกวันอาทิตย์เวลา 02:00 - 02:30 น. อาจมีความหน่วงเล็กน้อยในช่วงเวลาดังกล่าว ขออภัยในความไม่สะดวก",
        "แจ้งปิดปรับปรุง",
        False,
    ),
    (
        "เชิญชวนสมาชิกออมหุ้นเพิ่มรายเดือนรับสิทธิ์วงเงินกู้ที่สูงขึ้น",
        "การสะสมทุนเรือนหุ้นอย่างสม่ำเสมอช่วยเพิ่มทั้งเงินปันผลปลายปีและเพดานวงเงินกู้ 90% สามารถทดลองคำนวณผลตอบแทนได้ที่เมนูเครื่องคำนวณการเงิน",
        "ประกาศทั่วไป",
        False,
    ),
    (
        "เปิดให้บริการสมุดคู่ฝากดิจิทัลและใบเสร็จ E-Receipt ครบทุกธุรกรรม",
        "สมาชิกสามารถคลิกดูสลิปอ้างอิง COOP-xxxxxx และสั่งพิมพ์สมุดคู่ฝากเป็นไฟล์ PDF ได้ด้วยตนเองผ่านเมนูพอร์ทัลสมาชิก",
        "ประกาศทั่วไป",
        False,
    ),
    (
        "เตือนภัยมิจฉาชีพ: สหกรณ์ไม่มีนโยบายขอรหัสผ่านทางโทรศัพท์",
        "โปรดเก็บรักษารหัสผ่านเข้าสู่ระบบไว้เป็นความลับ และตรวจสอบ URL เว็บไซต์สหกรณ์ก่อนเข้าสู่ระบบทุกครั้ง",
        "ประกาศทั่วไป",
        False,
    ),
]


def _build_realistic_operations() -> list[tuple]:
    """
    100+ deterministic realistic operations executed via real CoopDatabase/CoopMember rules:
      ('action', mid, action_name, amount)
      ('transfer', from_id, to_id, amount)
    """
    ops: list[tuple] = []

    # Month 1: Initial share purchases & deposits across members
    share_buys_m1 = [
        ("M004", 20000), ("M005", 30000), ("M006", 15000), ("M007", 10000), ("M008", 5000),
        ("M009", 10000), ("M010", 10000), ("M011", 10000), ("M012", 10000), ("M013", 5000),
        ("M018", 5000), ("M019", 5000), ("M020", 4000), ("M021", 6000), ("M022", 5000),
        ("M023", 8000), ("M024", 2000), ("M025", 2000), ("M026", 1000),
    ]
    for mid, amt in share_buys_m1:
        ops.append(("action", mid, "buy-share", float(amt)))

    # Month 2: Regular deposits & savings movements
    deposits_m2 = [
        ("M004", 35000), ("M005", 42000), ("M006", 25000), ("M007", 18000), ("M008", 15000),
        ("M009", 12000), ("M010", 14000), ("M011", 8000), ("M012", 9500), ("M013", 7500),
        ("M014", 6000), ("M015", 11000), ("M018", 15000), ("M019", 12500), ("M020", 9000),
        ("M021", 11000), ("M022", 8500), ("M023", 16000), ("M024", 3500), ("M025", 4000),
    ]
    for mid, amt in deposits_m2:
        ops.append(("action", mid, "deposit", float(amt)))

    # Month 3: Loan requests calibrated to exact utilization tiers
    # M009 share=90k (90%=81k) -> loan 18k (~22%)
    # M010 share=110k (90%=99k) -> loan 20k (~20%)
    # M011 share=80k (90%=72k) -> loan 45k, later pay 5k -> 40k (~55.6%)
    # M012 share=100k (90%=90k) -> loan 55k, later pay 5k -> 50k (~55.6%)
    # M013 share=70k (90%=63k) -> loan 40k, later pay 5k -> 35k (~55.6%)
    # M014 share=80k (90%=72k) -> loan 64k, later pay 3k -> 61k (~84.7%)
    # M015 share=110k (90%=99k) -> loan 88k, later pay 4k -> 84k (~84.8%)
    # M016 share=60k (90%=54k) -> loan 54k (exact 100% of 90% ceiling!)
    # M017 share=50k (90%=45k) -> loan 45k (exact 100% of 90% ceiling!)
    loans = [
        ("M009", 22000), ("M010", 25000), ("M011", 45000), ("M012", 55000), ("M013", 40000),
        ("M014", 64000), ("M015", 88000), ("M016", 54000), ("M017", 45000),
    ]
    for mid, amt in loans:
        ops.append(("action", mid, "loan", float(amt)))

    # Month 3-4: Withdrawals & Member-to-Member Transfers
    withdrawals = [
        ("M004", 15000), ("M005", 20000), ("M006", 12000), ("M009", 10000), ("M011", 15000),
        ("M014", 20000), ("M015", 25000), ("M016", 18000), ("M017", 12000), ("M018", 8000),
        ("M019", 6500), ("M020", 4000), ("M021", 5000), ("M022", 3500), ("M023", 10000),
    ]
    for mid, amt in withdrawals:
        ops.append(("action", mid, "withdraw", float(amt)))

    transfers = [
        ("M004", "M018", 12000), ("M005", "M019", 15000), ("M006", "M020", 8500),
        ("M007", "M021", 9000), ("M008", "M022", 6500), ("M018", "M024", 4000),
        ("M019", "M025", 5500), ("M023", "M026", 3500), ("M004", "M007", 20000),
        ("M005", "M008", 18000), ("M010", "M012", 7000), ("M021", "M023", 4500),
    ]
    for f_id, t_id, amt in transfers:
        ops.append(("transfer", f_id, t_id, float(amt)))

    # Month 4-5: Loan repayments & additional deposits/shares
    repayments = [
        ("M009", 4000), ("M010", 5000), ("M011", 5000), ("M012", 5000),
        ("M013", 5000), ("M014", 3000), ("M015", 4000),
    ]
    for mid, amt in repayments:
        ops.append(("action", mid, "pay-loan", float(amt)))

    extra_activity = [
        ("M004", "deposit", 28000), ("M005", "buy-share", 20000), ("M006", "deposit", 19000),
        ("M007", "buy-share", 15000), ("M008", "deposit", 14000), ("M018", "deposit", 9500),
        ("M019", "buy-share", 5000), ("M020", "deposit", 6500), ("M021", "deposit", 7500),
        ("M022", "buy-share", 4000), ("M023", "deposit", 12500), ("M024", "deposit", 2500),
        ("M025", "deposit", 3000), ("M026", "deposit", 2000),
    ]
    for mid, act, amt in extra_activity:
        ops.append(("action", mid, act, float(amt)))

    return ops


def _backdate_transactions(db: CoopDatabase, tx_ids: list[int], span_days: int = 150) -> None:
    """Distribute seeded transaction timestamps chronologically across the last ~5 months."""
    if not tx_ids:
        return
    now = datetime.now()
    total = len(tx_ids)
    ph = db._ph
    with db.lock, db._connect() as conn:
        for idx, tx_id in enumerate(sorted(tx_ids)):
            # Older transactions get earlier timestamps while keeping strict monotonic order
            frac = idx / max(1, total - 1)
            minutes_ago = int((1.0 - frac) * span_days * 24 * 60) + (total - idx)
            ts = (now - timedelta(minutes=minutes_ago)).strftime("%Y-%m-%d %H:%M:%S")
            db._exec(
                conn,
                f"UPDATE transactions SET created_at = {ph} WHERE id = {ph}",
                (ts, tx_id),
            )


def _get_setting(db: CoopDatabase, key: str) -> str | None:
    ph = db._ph
    with db.lock, db._connect() as conn:
        row = db._exec(conn, f"SELECT value FROM coop_settings WHERE key = {ph}", (key,)).fetchone()
        return row["value"] if row else None


def _set_setting(db: CoopDatabase, key: str, value: str) -> None:
    ph = db._ph
    now = db._now()
    with db.lock, db._connect() as conn:
        exists = db._exec(conn, f"SELECT 1 FROM coop_settings WHERE key = {ph}", (key,)).fetchone()
        if exists:
            db._exec(
                conn,
                f"UPDATE coop_settings SET value = {ph}, updated_at = {ph} WHERE key = {ph}",
                (value, now, key),
            )
        else:
            db._exec(
                conn,
                f"INSERT INTO coop_settings (key, value, updated_at) VALUES ({ph}, {ph}, {ph})",
                (key, value, now),
            )


def _reset_database(db: CoopDatabase) -> None:
    """Explicit opt-in reset (--reset) clearing seeded tables cleanly."""
    with db.lock, db._connect() as conn:
        db._exec(conn, "DELETE FROM transactions")
        db._exec(conn, "DELETE FROM users")
        db._exec(conn, "DELETE FROM announcements")
        db._exec(conn, "DELETE FROM members")
        db._exec(conn, "DELETE FROM coop_settings")
    db._seed_defaults()


def seed(db: CoopDatabase, reset: bool = False) -> dict:
    if reset:
        print("[seed] --reset requested: clearing existing data and re-seeding defaults...")
        _reset_database(db)

    already_seeded = _get_setting(db, "demo_seed_version") == SEED_VERSION
    if already_seeded:
        summary = db.get_summary()
        tx_count = len(db.get_transactions(limit=1000))
        ann_count = len(db.list_announcements(limit=200))
        user_count = len(db.list_users())
        print(f"[seed] Already seeded ({SEED_VERSION}). Skipping to remain idempotent.")
        return {
            "skipped": True,
            "members": summary["member_count"],
            "transactions": tx_count,
            "users": user_count,
            "announcements": ann_count,
            "summary": summary,
        }

    # Capture max existing transaction ID so we only backdate newly created demo rows
    with db.lock, db._connect() as conn:
        row = db._exec(conn, "SELECT COALESCE(MAX(id), 0) AS max_id FROM transactions").fetchone()
        start_tx_id = int(row["max_id"])

    # 1. Seed 25 realistic members (preserving any existing M001-M003)
    created_members = 0
    for mid, name, share, savings in DEMO_MEMBERS:
        if not db.get_member(mid):
            ok, msg, _ = db.register_member(mid, name, share, savings)
            if not ok:
                raise RuntimeError(f"Failed registering {mid}: {msg}")
            created_members += 1

    # 2. Execute 100+ realistic chronological transactions via real OOP methods
    ops = _build_realistic_operations()
    executed_ops = 0
    for op in ops:
        if op[0] == "action":
            _, mid, action, amt = op
            ok, msg, _ = db.perform_member_action(mid, action, amt)
            if not ok:
                raise RuntimeError(f"Op failed {op}: {msg}")
            executed_ops += 1
        elif op[0] == "transfer":
            _, from_id, to_id, amt = op
            ok, msg, _ = db.transfer(from_id, to_id, amt)
            if not ok:
                raise RuntimeError(f"Transfer failed {op}: {msg}")
            executed_ops += 1

    # 3. Backdate new transactions chronologically across ~5 months
    with db.lock, db._connect() as conn:
        ph = db._ph
        rows = db._exec(
            conn, f"SELECT id FROM transactions WHERE id > {ph} ORDER BY id ASC", (start_tx_id,)
        ).fetchall()
        new_tx_ids = [int(r["id"]) for r in rows]
    _backdate_transactions(db, new_tx_ids, span_days=150)

    # 4. Seed realistic user accounts (staff02, M004-M008 member logins, 1 inactive staff_old)
    existing_usernames = {u["username"].lower() for u in db.list_users()}
    extra_users = [
        ("staff02", "staff123", "นภาพร สุขสันต์", "staff", None, True),
        ("staff_old", "staff123", "สมปอง พักใช้งาน", "staff", None, False),
        ("M004", "member123", "สมชาย วัฒนากูล", "member", "M004", True),
        ("M005", "member123", "สุกัญญา รัตนโชติ", "member", "M005", True),
        ("M006", "member123", "กิตติพงศ์ เจริญสุข", "member", "M006", True),
        ("M007", "member123", "ปิยะนุช อรุณสวัสดิ์", "member", "M007", True),
        ("M008", "member123", "ธนกร พิพัฒน์พงศ์", "member", "M008", True),
    ]
    created_users = 0
    for uname, pwd, fname, role, mid, is_active in extra_users:
        if uname.lower() not in existing_usernames:
            ok, msg, _ = db.create_user(uname, pwd, fname, role, mid)
            if not ok:
                raise RuntimeError(f"Failed creating user {uname}: {msg}")
            created_users += 1
            if not is_active:
                u_rec = [u for u in db.list_users() if u["username"].lower() == uname.lower()][0]
                db.update_user(u_rec["id"], fname, role, mid, False, "")

    # 5. Seed 6 additional realistic Thai announcements (skip if title already exists)
    existing_titles = {a["title"] for a in db.list_announcements(limit=200)}
    created_anns = 0
    for title, content, cat, pinned in DEMO_ANNOUNCEMENTS:
        if title not in existing_titles:
            ok, msg, _ = db.create_announcement(title, content, cat, pinned, "ผู้ดูแลระบบสหกรณ์")
            if not ok:
                raise RuntimeError(f"Failed creating announcement: {msg}")
            created_anns += 1

    _set_setting(db, "demo_seed_version", SEED_VERSION)

    summary = db.get_summary()
    total_txs = len(db.get_transactions(limit=1000))
    total_users = len(db.list_users())
    total_anns = len(db.list_announcements(limit=200))

    print("=" * 60)
    print(f"CoopBank Demo Seed Complete ({db.backend_label})")
    print(f"  Created members      : +{created_members} (total: {summary['member_count']})")
    print(f"  Executed operations  : +{executed_ops} (new txs: {len(new_tx_ids)}, total txs: {total_txs})")
    print(f"  Created users        : +{created_users} (total: {total_users})")
    print(f"  Created announcements: +{created_anns} (total: {total_anns})")
    print(f"  Total Share Capital  : {summary['total_share']:,.2f} THB")
    print(f"  Total Savings        : {summary['total_savings']:,.2f} THB")
    print(f"  Total Loans          : {summary['total_loan']:,.2f} THB ({summary['loan_utilization_pct']}%)")
    print("=" * 60)

    return {
        "skipped": False,
        "members": summary["member_count"],
        "transactions": total_txs,
        "users": total_users,
        "announcements": total_anns,
        "summary": summary,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed realistic demo data for CoopBank.")
    parser.add_argument("--db-path", default="", help="Optional SQLite path override (ignores DATABASE_URL).")
    parser.add_argument("--reset", action="store_true", help="Wipe existing tables before seeding.")
    args = parser.parse_args()

    if args.db_path:
        db = CoopDatabase(database_url="", db_path=args.db_path)
    else:
        db = CoopDatabase()

    seed(db, reset=args.reset)


if __name__ == "__main__":
    main()
