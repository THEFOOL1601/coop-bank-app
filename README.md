# ระบบสหกรณ์ออมทรัพย์ (CoopBank Digital Platform)

เว็บแอปพลิเคชันสหกรณ์ออมทรัพย์ยุคใหม่ พัฒนาต่อยอดจาก `Bank.py` ด้วยคลาส OOP (`CoopMember`) มาพร้อมส่วนต่อประสานสไตล์ **Modern Fintech** (Light/Dark Mode, Gradient KPI Cards, Interactive Charts & Animated Loan Gauges, 60fps GPU-Composited Animations), **First-Time Interactive Spotlight Onboarding + `/guide`**, ระบบ **Role-Based Access Control (RBAC)** เต็มรูปแบบด้วย Python stdlib (`PBKDF2-HMAC-SHA256` + `HttpOnly` Signed Cookies) และรองรับทั้ง **SQLite** (Local/LAN) และ **PostgreSQL / Supabase** + **Vercel Serverless**

## บัญชีทดลองใช้งาน (Demo Accounts)
> **หมายเหตุความปลอดภัย:** ควรเปลี่ยนรหัสผ่านในหน้า `/admin/users` และตั้งค่า `COOP_SECRET_KEY` ก่อนเปิดใช้งานจริงบน Production

| บทบาท (Role) | ชื่อผู้ใช้ (`username`) | รหัสผ่าน (`password`) | สิทธิ์การเข้าถึง |
|---|---|---|---|
| **Admin** | `admin` | `admin123` | สิทธิ์เต็มระบบ: แดชบอร์ด, สมาชิก CRUD + ปิดบัญชีอย่างปลอดภัย, จ่ายปันผล, ประกาศ, ตั้งค่านโยบาย, จัดการผู้ใช้ RBAC, สำรอง JSON |
| **Staff / Teller** | `staff` / `staff02` | `staff123` | ปฏิบัติการเคาน์เตอร์: แดชบอร์ด, สมัครสมาชิก, แก้ไขชื่อ, ฝาก/ถอน/หุ้น/กู้/คืนหนี้/โอน, ประวัติ, E-Receipt, CSV |
| **Member** | `M001`, `M004`–`M008` | `member123` | พอร์ทัลส่วนตัว (`/portal`): ดูและทำรายการเฉพาะบัญชีตนเอง, โอนให้สมาชิกอื่น, พิมพ์สมุดคู่ฝาก/E-Receipt, เครื่องคำนวณ, อ่านประกาศ |
| **Inactive (ทดสอบ)** | `staff_old` | `staff123` | บัญชีถูกระงับสำหรับทดสอบการบล็อกล็อกอิน (`401`) |

## เส้นทางหน้าหลักทั้งหมด (12 เส้นทาง)
- `/login` — หน้าเข้าสู่ระบบแบบ Split-Screen พร้อมปุ่มกรอกบัญชีทดลองด่วน และแท็บสมัครสมาชิกออนไลน์
- `/` และ `/admin` — แดชบอร์ดผู้บริหาร (4 การ์ด KPI, กราฟ Donut/Bar/Loan Gauge 90%, ทะเบียนสมาชิกพร้อม Drawer/Pagination, ตั้งค่านโยบาย, สำรอง JSON)
- `/portal` — พอร์ทัลบริการตนเองสมาชิก (ยอดคงเหลือส่วนตัว, เกจวงเงินกู้ 90%, ทำธุรกรรม/โอนด้วยตนเอง, สมุดคู่ฝากดิจิทัล & E-Receipt)
- `/guide` — คู่มือเริ่มต้นใช้งานฉบับเต็ม (Quick-Start 4 ขั้นตอน, แท็บแยกตามบทบาท, คำศัพท์สหกรณ์, FAQ Accordion, ปุ่มเริ่ม/รีเซ็ตทัวร์แนะนำ)
- `/admin/users` — จัดการผู้ใช้ & สิทธิ์ RBAC + Permissions Matrix
- `/calculator` — เครื่องคำนวณสินเชื่อ ออมทรัพย์ และปันผลแบบอินเทอร์แอกทีฟ
- `/announcements` — ศูนย์ประกาศข่าวสารและกระดิ่งแจ้งเตือน
- `/register`, `/transactions`, `/transfer`, `/returns` (Admin only), `/history`

## โครงสร้างโฟลเดอร์
```text
coop_bank_app/
├── app.py                  # รันบน Local / LAN (0.0.0.0:8000) หรือ Render
├── api/
│   └── index.py            # Vercel Python Serverless entrypoint (BaseHTTPRequestHandler)
├── vercel.json             # Vercel Functions bundling + URL rewrites
├── requirements.txt        # psycopg[binary]>=3.2.0,<4.0.0 (PostgreSQL / Supabase)
├── .env.example            # ตัวอย่างตั้งค่า DATABASE_URL, COOP_SECRET_KEY
├── scripts/
│   └── seed_demo.py        # สคริปต์สร้างข้อมูลจำลอง 28 สมาชิก / 100+ ธุรกรรม (Idempotent)
├── backend/
│   ├── auth.py             # PBKDF2-HMAC-SHA256 + HMAC-SHA256 Signed HttpOnly Cookies (Auto-Secure on HTTPS)
│   ├── models.py           # คลาส OOP CoopMember (รักษากติกาเดิมจาก Bank.py 100%)
│   ├── database.py         # SQLite & Supabase PostgreSQL (PgBouncer prepare_threshold=None + SSL)
│   └── routes.py           # Page Router, Strict RBAC API Guards (401/403), E-Receipt, CSV/JSON Export
├── sql/
│   ├── schema_sqlite.sql
│   └── schema_postgres.sql
├── templates/              # 13 หน้า HTML (รวม guide.html, login.html, portal.html, 403.html)
└── static/
    ├── css/style.css       # 60fps Modern Fintech Design System (Light/Dark + Spotlight Tour + Print)
    ├── js/core.js          # Shared Shell, Auth, Theme, Charts, E-Receipt, Passbook & Spotlight Tour Engine
    └── js/app.js           # Page Controllers ทั้งหมด
```

## วิธีรันใช้งานบนเครื่อง (Local & LAN)
```bash
cd coop_bank_app
python app.py
```
- สร้างข้อมูลจำลองเพิ่มเติม (ปลอดภัย ไม่ลบข้อมูลเดิม และรันซ้ำไม่เกิดข้อมูลซ้ำ):
  ```bash
  python scripts/seed_demo.py
  ```

## การ Deploy ขึ้น Vercel + Supabase PostgreSQL
1. **สร้างฐานข้อมูลบน Supabase:**
   - สร้างโปรเจกต์บน Supabase แล้วคัดลอก **Connection String** แบบ **Transaction Pooler (port 6543)** หรือ Direct (port 5432) เช่น:
     `postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:6543/postgres?sslmode=require`
   - ระบบรองรับ Supabase Transaction Pooler (PgBouncer) โดยปิด Server-side Prepared Statements (`prepare_threshold=None`) และบังคับ `sslmode=require` อัตโนมัติ
2. **Migration & Seed ข้อมูลเริ่มต้นขึ้น Supabase:**
   - ติดตั้งไดรเวอร์: `pip install -r requirements.txt`
   - ตั้งตัวแปร `DATABASE_URL` ชั่วคราวในเทอร์มินัล (หรือใส่ในไฟล์ `.env` ซึ่งถูกกันไว้ใน `.gitignore`) แล้วรัน:
     ```bash
     python scripts/seed_demo.py
     ```
     *(สคริปต์จะสร้างตารางจาก `sql/schema_postgres.sql` อัตโนมัติและเติมข้อมูลจำลองแบบ Idempotent)*
3. **Deploy บน Vercel:**
   - เชื่อม GitHub Repository เข้ากับโปรเจกต์ใหม่บน Vercel (ไม่ต้องตั้ง Build Command เพิ่ม — ใช้ `vercel.json` + `api/index.py` อัตโนมัติ)
   - ตั้งค่า **Environment Variables** ใน Vercel Dashboard (`Production` และ `Preview`):
     - `DATABASE_URL` = Supabase PostgreSQL Connection String
     - `COOP_SECRET_KEY` = สตริงสุ่ม 64 ตัวอักษร (สร้างด้วย `python -c "import secrets; print(secrets.token_hex(32))"`)
     - *(ทางเลือก)* `COOP_DEFAULT_DEMO_PASSWORD` = รหัสผ่านเริ่มต้นสำหรับบัญชีทดลองหากสร้างฐานข้อมูลใหม่
   - หลัง Deploy ตรวจสอบ `/api/health`, `/login`, และ `/guide`
