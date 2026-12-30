from __future__ import annotations

import os
import socket
import threading
import webbrowser

from backend.routes import create_server, db


def get_lan_ip() -> str:
    """หา IPv4 ในวง Wi-Fi / LAN ของเครื่องเพื่อให้เพื่อนเข้าใช้งานได้"""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        try:
            return socket.gethostbyname(socket.gethostname())
        except OSError:
            return "127.0.0.1"


def run_server() -> None:
    host = os.environ.get("HOST", "0.0.0.0")
    is_cloud = "PORT" in os.environ
    start_port = int(os.environ.get("PORT", "8000"))

    server, port = create_server(host, start_port)
    prefix = "http" + "://"
    local_url = f"{prefix}127.0.0.1:{port}"
    lan_ip = get_lan_ip()
    lan_url = f"{prefix}{lan_ip}:{port}"

    print("=" * 56)
    print("CoopBank Web App กำลังทำงานแล้ว")
    print(f"  เปิดจากเครื่องนี้        : {local_url}")
    if host == "0.0.0.0" and lan_ip != "127.0.0.1":
        print(f"  ให้เพื่อนใน Wi-Fi เข้า : {lan_url}")
    if db.is_postgres:
        print("  ฐานข้อมูล             : PostgreSQL")
    else:
        print(f"  ฐานข้อมูล             : SQLite ({db.db_path})")
    print("=" * 56)
    print("กด Ctrl+C เพื่อหยุดการทำงาน")

    if not is_cloud:
        threading.Timer(0.6, lambda: webbrowser.open(local_url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nปิดเซิร์ฟเวอร์เรียบร้อยแล้ว")
    finally:
        server.server_close()


if __name__ == "__main__":
    run_server()
