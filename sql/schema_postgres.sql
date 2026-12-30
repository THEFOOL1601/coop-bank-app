-- โครงสร้างฐานข้อมูล PostgreSQL สำหรับระบบสหกรณ์ออมทรัพย์ (CoopBank)

CREATE TABLE IF NOT EXISTS members (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    share DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    savings DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    loan DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    created_at VARCHAR(32) NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
    id SERIAL PRIMARY KEY,
    member_id VARCHAR(64) REFERENCES members(id) ON DELETE SET NULL,
    target_member_id VARCHAR(64) REFERENCES members(id) ON DELETE SET NULL,
    action_type VARCHAR(64) NOT NULL,
    amount DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    detail TEXT NOT NULL,
    created_at VARCHAR(32) NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'staff', 'member')),
    member_id VARCHAR(64) REFERENCES members(id) ON DELETE SET NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at VARCHAR(32) NOT NULL
);

CREATE TABLE IF NOT EXISTS announcements (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'ประกาศทั่วไป',
    is_pinned INTEGER NOT NULL DEFAULT 0,
    author_name VARCHAR(255) NOT NULL,
    created_at VARCHAR(32) NOT NULL
);

CREATE TABLE IF NOT EXISTS coop_settings (
    key VARCHAR(64) PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at VARCHAR(32) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pg_transactions_created_at
    ON transactions (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pg_transactions_member_id
    ON transactions (member_id);

CREATE INDEX IF NOT EXISTS idx_pg_users_role
    ON users (role);

CREATE INDEX IF NOT EXISTS idx_pg_announcements_pinned
    ON announcements (is_pinned DESC, id DESC);
