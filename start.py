#!/usr/bin/env python
"""
CredFlow Unified Project Launcher (start.py)

Steps:
  Step 1  : Check virtual environment (backend/.venv); create and activate it if missing.
  Step 1b : Verify and install all backend (Python) and frontend (Node/npm) packages.
  Step 2  : Check database connectivity, auto-create database/tables if missing, and seed defaults.
  Step 3  : Start FastAPI backend (port 6501) and Vite frontend (port 6500) together.
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import datetime as dt
import importlib.metadata
import os
import re
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"
VENV_DIR = BACKEND_DIR / ".venv"
REQUIREMENTS_FILE = BACKEND_DIR / "requirements.txt"
ENV_FILE = BACKEND_DIR / ".env"

IS_WINDOWS = os.name == "nt"
VENV_BIN = VENV_DIR / ("Scripts" if IS_WINDOWS else "bin")
VENV_PYTHON = VENV_BIN / ("python.exe" if IS_WINDOWS else "python")

BACKEND_HOST = "0.0.0.0"
BACKEND_PORT = 6501
FRONTEND_PORT = 6500
CERT_DIR = BACKEND_DIR / "certs"
CA_CERT_FILE = CERT_DIR / "credflow-ca.crt"
CA_PEM_FILE = CERT_DIR / "credflow-ca.pem"
CA_KEY_FILE = CERT_DIR / "credflow-ca.key"
SERVER_CERT_FILE = CERT_DIR / "credflow-server.crt"
SERVER_CERT_PEM_FILE = CERT_DIR / "credflow-server.pem"
SERVER_KEY_FILE = CERT_DIR / "credflow-server.key"
SERVER_KEY_PEM_FILE = CERT_DIR / "credflow-server-key.pem"

IN_VENV_GUARD = "CREDFLOW_BOOTSTRAPPED_VENV"


def banner(step: str, message: str) -> None:
    print(f"\n[{step}] {message}", flush=True)


def info(message: str) -> None:
    print(f"  -> {message}", flush=True)


def warn(message: str) -> None:
    print(f"  [WARN] {message}", flush=True)


def fail(message: str, code: int = 1) -> None:
    print(f"  [ERROR] {message}", file=sys.stderr, flush=True)
    raise SystemExit(code)


def _same_executable(a: Path, b: Path) -> bool:
    return os.path.normcase(str(a.resolve())) == os.path.normcase(str(b.resolve()))


def _find_python_for_venv() -> list[str]:
    """Prefer Python 3.11 if available on Windows via py launcher, else current interpreter."""
    if IS_WINDOWS and shutil.which("py"):
        probe = subprocess.run(
            ["py", "-3.11", "-c", "import sys; print(sys.executable)"],
            capture_output=True,
            text=True,
        )
        if probe.returncode == 0 and probe.stdout.strip():
            return ["py", "-3.11"]
    if sys.version_info[:2] != (3, 11):
        warn(
            f"Current Python is {sys.version_info.major}.{sys.version_info.minor}; "
            "backend targets Python 3.11."
        )
    return [sys.executable]


def activate_venv_env() -> None:
    """Update current process environment variables to reflect the activated venv."""
    os.environ["VIRTUAL_ENV"] = str(VENV_DIR)
    current_path = os.environ.get("PATH", "")
    bin_str = str(VENV_BIN)
    path_parts = current_path.split(os.pathsep) if current_path else []
    if not path_parts or os.path.normcase(path_parts[0]) != os.path.normcase(bin_str):
        os.environ["PATH"] = f"{bin_str}{os.pathsep}{current_path}" if current_path else bin_str


# ---------------------------------------------------------------------------
# Step 1: Virtual Environment Check & Bootstrap
# ---------------------------------------------------------------------------
def step1_ensure_venv() -> None:
    already_bootstrapped = os.environ.get(IN_VENV_GUARD) == "1"
    if not already_bootstrapped:
        banner("STEP 1", "Checking Python virtual environment (backend/.venv)...")

    if not VENV_PYTHON.exists():
        info("Virtual environment not found. Creating backend/.venv...")
        py_cmd = _find_python_for_venv()
        result = subprocess.run([*py_cmd, "-m", "venv", str(VENV_DIR)], cwd=str(BACKEND_DIR))
        if result.returncode != 0 or not VENV_PYTHON.exists():
            fail("Failed to create virtual environment at backend/.venv.")
        info("Created backend/.venv successfully.")
    elif not already_bootstrapped:
        info(f"Found existing virtual environment: {VENV_DIR}")

    activate_venv_env()

    # Re-exec inside the venv Python if not already running under it
    if not already_bootstrapped and not _same_executable(Path(sys.executable), VENV_PYTHON):
        info(f"Activating virtual environment interpreter: {VENV_PYTHON}")
        env = os.environ.copy()
        env[IN_VENV_GUARD] = "1"
        try:
            result = subprocess.run(
                [str(VENV_PYTHON), str(Path(__file__).resolve()), *sys.argv[1:]],
                env=env,
            )
        except KeyboardInterrupt:
            raise SystemExit(130)
        raise SystemExit(result.returncode)

    info(f"Running inside virtual environment ({sys.executable}).")


# ---------------------------------------------------------------------------
# Step 1b: Backend & Frontend Package Check & Installation
# ---------------------------------------------------------------------------
def _parse_requirement(line: str) -> tuple[str, str | None] | None:
    """Parse a requirements.txt line into (package_name, pinned_version_or_none)."""
    cleaned = line.split("#", 1)[0].strip()
    if not cleaned or cleaned.startswith(("-", "--")):
        return None
    # Strip environment markers if present
    cleaned = cleaned.split(";", 1)[0].strip()
    match = re.match(r"^([A-Za-z0-9_.\-]+)(?:\[[^\]]+\])?(?:==([^\s]+))?", cleaned)
    if not match:
        return None
    return match.group(1), match.group(2)


def _missing_backend_packages() -> list[str]:
    if not REQUIREMENTS_FILE.exists():
        warn(f"Requirements file not found at {REQUIREMENTS_FILE}; skipping check.")
        return []

    missing: list[str] = []
    for raw_line in REQUIREMENTS_FILE.read_text(encoding="utf-8").splitlines():
        parsed = _parse_requirement(raw_line)
        if not parsed:
            continue
        pkg_name, pinned_ver = parsed
        try:
            installed_ver = importlib.metadata.version(pkg_name)
            if pinned_ver and installed_ver != pinned_ver:
                missing.append(f"{pkg_name} (installed {installed_ver} != {pinned_ver})")
        except importlib.metadata.PackageNotFoundError:
            missing.append(pkg_name)
    return missing


def _resolve_npm_cmd() -> str | None:
    if IS_WINDOWS:
        return shutil.which("npm.cmd") or shutil.which("npm")
    return shutil.which("npm")


def step1b_ensure_packages(force_install: bool = False) -> None:
    banner("STEP 1b", "Checking backend and frontend packages...")

    # Ensure pip exists inside venv
    pip_check = subprocess.run(
        [str(VENV_PYTHON), "-m", "pip", "--version"],
        capture_output=True,
        text=True,
    )
    if pip_check.returncode != 0:
        info("pip missing in .venv; bootstrapping with ensurepip...")
        subprocess.run([str(VENV_PYTHON), "-m", "ensurepip", "--upgrade"], check=True)

    missing_py = _missing_backend_packages()
    if force_install or missing_py:
        if missing_py:
            info(f"Missing or mismatched backend packages: {', '.join(missing_py)}")
        info("Installing backend dependencies from backend/requirements.txt...")
        res = subprocess.run(
            [str(VENV_PYTHON), "-m", "pip", "install", "-r", str(REQUIREMENTS_FILE)],
            cwd=str(BACKEND_DIR),
        )
        if res.returncode != 0:
            fail("pip install failed for backend/requirements.txt.")
        importlib.invalidate_caches()
        info("Backend packages installed successfully.")
    else:
        info("All backend Python packages are already installed.")

    # Check frontend packages
    if not FRONTEND_DIR.exists():
        fail(f"Frontend directory not found: {FRONTEND_DIR}")

    npm_cmd = _resolve_npm_cmd()
    if not npm_cmd:
        fail("Node.js / npm was not found on PATH. Please install Node.js.")

    node_modules = FRONTEND_DIR / "node_modules"
    vite_bin = node_modules / ".bin" / ("vite.cmd" if IS_WINDOWS else "vite")
    needs_npm_install = force_install or not node_modules.exists() or not vite_bin.exists()

    if needs_npm_install:
        info("Installing frontend dependencies (npm install)...")
        res = subprocess.run([npm_cmd, "install"], cwd=str(FRONTEND_DIR))
        if res.returncode != 0:
            fail("npm install failed in frontend/.")
        info("Frontend packages installed successfully.")
    else:
        info("Frontend node_modules are already installed.")


# ---------------------------------------------------------------------------
# Step 2: Database Connectivity, Database Creation, Table Creation & Seeding
# ---------------------------------------------------------------------------
def _generate_vapid_keypair() -> tuple[str, str]:
    """Generate a URL-safe base64 VAPID P-256 keypair (RFC 8292)."""
    from cryptography.hazmat.primitives import serialization
    from py_vapid import Vapid

    vapid = Vapid()
    vapid.generate_keys()
    public_bytes = vapid.public_key.public_bytes(
        serialization.Encoding.X962,
        serialization.PublicFormat.UncompressedPoint,
    )
    private_bytes = vapid.private_key.private_numbers().private_value.to_bytes(32, "big")
    public_key = base64.urlsafe_b64encode(public_bytes).rstrip(b"=").decode("ascii")
    private_key = base64.urlsafe_b64encode(private_bytes).rstrip(b"=").decode("ascii")
    return public_key, private_key


def _parse_env_map(lines: list[str]) -> dict[str, str]:
    env_map: dict[str, str] = {}
    for raw in lines:
        stripped = raw.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, value = stripped.split("=", 1)
        env_map[key.strip()] = value.strip().strip('"').strip("'")
    return env_map


def _upsert_env_lines(lines: list[str], updates: dict[str, str]) -> list[str]:
    remaining = dict(updates)
    next_lines: list[str] = []
    for raw in lines:
        stripped = raw.strip()
        if stripped and not stripped.startswith("#") and "=" in stripped:
            key = stripped.split("=", 1)[0].strip()
            if key in remaining:
                next_lines.append(f"{key}={remaining.pop(key)}")
                continue
        next_lines.append(raw)
    for key, value in remaining.items():
        next_lines.append(f"{key}={value}")
    return next_lines


def _ensure_env_file() -> None:
    if not ENV_FILE.exists():
        warn("backend/.env not found. Creating default development .env...")
        secret_key = secrets.token_urlsafe(32)
        env_lines = [
            "APP_NAME=CredFlow API",
            "APP_ENV=development",
            f"SECRET_KEY={secret_key}",
            "ACCESS_TOKEN_EXPIRE_MINUTES=1440",
            "DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/credflow",
            f"CORS_ORIGINS=https://localhost:{FRONTEND_PORT},https://127.0.0.1:{FRONTEND_PORT}",
        ]
        try:
            vapid_public, vapid_private = _generate_vapid_keypair()
            env_lines.extend([
                f"VAPID_PUBLIC_KEY={vapid_public}",
                f"VAPID_PRIVATE_KEY={vapid_private}",
                "VAPID_SUBJECT=mailto:admin@credflow.app",
            ])
        except Exception as exc:
            warn(f"Could not generate VAPID keys automatically ({exc}); Web Push stays disabled.")
        ENV_FILE.write_text("\n".join(env_lines) + "\n", encoding="utf-8")
        info(f"Created {ENV_FILE} with generated SECRET_KEY and VAPID push keys.")
        return

    lines = ENV_FILE.read_text(encoding="utf-8").splitlines()
    env_map = _parse_env_map(lines)
    updates: dict[str, str] = {}
    if not env_map.get("SECRET_KEY"):
        updates["SECRET_KEY"] = secrets.token_urlsafe(32)
    if not env_map.get("VAPID_PUBLIC_KEY") or not env_map.get("VAPID_PRIVATE_KEY"):
        try:
            vapid_public, vapid_private = _generate_vapid_keypair()
            updates["VAPID_PUBLIC_KEY"] = vapid_public
            updates["VAPID_PRIVATE_KEY"] = vapid_private
            if not env_map.get("VAPID_SUBJECT"):
                updates["VAPID_SUBJECT"] = "mailto:admin@credflow.app"
        except Exception as exc:
            warn(f"Could not generate missing VAPID keys ({exc}); Web Push stays disabled.")

    if updates:
        merged = _upsert_env_lines(lines, updates)
        ENV_FILE.write_text("\n".join(merged) + "\n", encoding="utf-8")
        info(f"Updated {ENV_FILE} with missing keys: {', '.join(sorted(updates.keys()))}.")


async def _ensure_postgres_database_exists(database_url: str) -> None:
    """If using PostgreSQL and target database does not exist, connect to 'postgres' DB and create it."""
    if not database_url.startswith("postgresql"):
        return

    import asyncpg
    from sqlalchemy.engine import make_url

    parsed = make_url(database_url)
    target_db = parsed.database
    if not target_db:
        return

    host = parsed.host or "localhost"
    port = parsed.port or 5432
    user = parsed.username or "postgres"
    password = parsed.password or ""

    try:
        conn = await asyncpg.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database=target_db,
            timeout=5,
        )
        await conn.close()
        info(f"Connected to PostgreSQL database '{target_db}' at {host}:{port}.")
        return
    except asyncpg.InvalidCatalogNameError:
        info(f"Database '{target_db}' does not exist. Creating it automatically...")
    except Exception as exc:
        detail = f"{type(exc).__name__}: {exc}" if str(exc) else type(exc).__name__
        fail(
            f"Cannot connect to PostgreSQL at {host}:{port} as '{user}' ({detail}).\n"
            "Ensure PostgreSQL service is running and backend/.env DATABASE_URL is valid."
        )

    # Connect to default 'postgres' database to create target_db
    try:
        admin_conn = await asyncpg.connect(
            host=host,
            port=port,
            user=user,
            password=password,
            database="postgres",
            timeout=5,
        )
    except Exception as exc:
        detail = f"{type(exc).__name__}: {exc}" if str(exc) else type(exc).__name__
        fail(f"Connection failed while attempting to create database '{target_db}' ({detail}).")

    try:
        exists = await admin_conn.fetchval(
            "SELECT 1 FROM pg_database WHERE datname = $1", target_db
        )
        if not exists:
            safe_db_ident = '"' + target_db.replace('"', '""') + '"'
            await admin_conn.execute(f"CREATE DATABASE {safe_db_ident}")
            info(f"Database '{target_db}' created successfully.")
    finally:
        await admin_conn.close()


async def _verify_and_create_tables_and_seed() -> None:
    # Ensure backend/ is cwd and on sys.path so `app.*` and `.env` load accurately
    os.chdir(str(BACKEND_DIR))
    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))

    from sqlalchemy import inspect

    from app.config import get_settings
    from app.database import engine
    from app.models import Base
    from app.seed import seed

    settings = get_settings()
    info(f"Target DATABASE_URL: {settings.database_url}")

    await _ensure_postgres_database_exists(settings.database_url)

    expected_tables = sorted(Base.metadata.tables.keys())
    info(f"Expected tables: {', '.join(expected_tables)}")

    def _get_existing_tables(sync_conn) -> list[str]:
        return sorted(inspect(sync_conn).get_table_names())

    async with engine.begin() as conn:
        existing_before = await conn.run_sync(_get_existing_tables)
        missing_tables = [t for t in expected_tables if t not in existing_before]

        if missing_tables:
            info(f"Missing tables detected ({', '.join(missing_tables)}). Creating tables...")
            await conn.run_sync(Base.metadata.create_all)
            existing_after = await conn.run_sync(_get_existing_tables)
            still_missing = [t for t in expected_tables if t not in existing_after]
            if still_missing:
                fail(f"Failed to create tables: {', '.join(still_missing)}")
            info(f"All tables created and verified: {', '.join(existing_after)}")
        else:
            info(f"All tables already exist: {', '.join(existing_before)}")

    info("Ensuring default admin account & workspace settings are seeded...")
    created_users = await seed() or []
    for entry in created_users:
        info(
            f"Created default {entry['role'].value} user -> "
            f"Emp Code: {entry['emp_code']} | Email: {entry['email']}"
        )
    await engine.dispose()
    info("Database check, table verification, and seeding complete.")


def step2_check_database() -> None:
    banner("STEP 2", "Checking database connection and tables...")
    _ensure_env_file()
    asyncio.run(_verify_and_create_tables_and_seed())


# ---------------------------------------------------------------------------
# Step 3: Start Backend & Frontend
# ---------------------------------------------------------------------------
def _is_port_in_use(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.5)
        return sock.connect_ex((host, port)) == 0


def _get_lan_ips() -> list[str]:
    ips: set[str] = set()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            ips.add(sock.getsockname()[0])
    except Exception:
        pass

    try:
        for _family, _type, _proto, _canonname, sockaddr in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            if sockaddr and sockaddr[0]:
                ips.add(sockaddr[0])
    except Exception:
        pass

    return sorted(ip for ip in ips if ip and not ip.startswith("127."))


def _get_lan_ip() -> str | None:
    ips = _get_lan_ips()
    return ips[0] if ips else None


def _ensure_https_certificates(lan_ip: str | None) -> tuple[Path, Path]:
    CERT_DIR.mkdir(parents=True, exist_ok=True)

    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

    now = dt.datetime.now(dt.timezone.utc)

    ca_valid = False
    if CA_CERT_FILE.exists() and CA_KEY_FILE.exists():
        try:
            ca_cert = x509.load_pem_x509_certificate(CA_CERT_FILE.read_bytes())
            ca_key = serialization.load_pem_private_key(CA_KEY_FILE.read_bytes(), password=None)
            ca_valid = ca_cert.not_valid_after_utc > now and ca_cert.extensions.get_extension_for_class(x509.BasicConstraints).value.ca
        except (ValueError, x509.ExtensionNotFound, TypeError):
            ca_valid = False

    if ca_valid:
        CA_PEM_FILE.write_bytes(ca_cert.public_bytes(serialization.Encoding.PEM))

    if not ca_valid:
        ca_key = rsa.generate_private_key(public_exponent=65537, key_size=4096)
        ca_name = x509.Name([
            x509.NameAttribute(NameOID.COMMON_NAME, "CredFlow Local Development CA"),
        ])
        ca_cert = (
            x509.CertificateBuilder()
            .subject_name(ca_name)
            .issuer_name(ca_name)
            .public_key(ca_key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - dt.timedelta(minutes=5))
            .not_valid_after(now + dt.timedelta(days=3650))
            .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
            .add_extension(
                x509.KeyUsage(
                    digital_signature=True,
                    key_encipherment=False,
                    key_cert_sign=True,
                    crl_sign=True,
                    content_commitment=False,
                    data_encipherment=False,
                    key_agreement=False,
                    encipher_only=None,
                    decipher_only=None,
                ),
                critical=True,
            )
            .sign(ca_key, hashes.SHA256())
        )
        CA_CERT_FILE.write_bytes(ca_cert.public_bytes(serialization.Encoding.PEM))
        CA_PEM_FILE.write_bytes(ca_cert.public_bytes(serialization.Encoding.PEM))
        CA_KEY_FILE.write_bytes(ca_key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.TraditionalOpenSSL,
            serialization.NoEncryption(),
        ))

    import ipaddress

    server_valid = False
    if SERVER_CERT_PEM_FILE.exists() and SERVER_KEY_PEM_FILE.exists():
        try:
            existing_cert = x509.load_pem_x509_certificate(SERVER_CERT_PEM_FILE.read_bytes())
            existing_key = serialization.load_pem_private_key(SERVER_KEY_PEM_FILE.read_bytes(), password=None)
            cert_sans = existing_cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
            san_dns = set(cert_sans.get_values_for_type(x509.DNSName))
            san_ips = {str(value) for value in cert_sans.get_values_for_type(x509.IPAddress)}
            expected_ips = {"127.0.0.1", *_get_lan_ips()}
            cert_public_key = existing_cert.public_key()
            key_public_key = existing_key.public_key()
            server_valid = (
                existing_cert.not_valid_after_utc > now
                and existing_cert.issuer == ca_cert.subject
                and "localhost" in san_dns
                and expected_ips.issubset(san_ips)
                and cert_public_key.public_numbers() == key_public_key.public_numbers()
            )
        except (ValueError, x509.ExtensionNotFound, AttributeError, TypeError):
            server_valid = False

    if server_valid:
        if IS_WINDOWS:
            subprocess.run(
                ["certutil.exe", "-user", "-addstore", "-f", "Root", str(CA_PEM_FILE)],
                capture_output=True,
                text=True,
            )
        return SERVER_CERT_PEM_FILE, SERVER_KEY_PEM_FILE

    server_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    server_name = x509.Name([
        x509.NameAttribute(NameOID.COMMON_NAME, lan_ip or "localhost"),
    ])

    ip_addresses = [x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]
    for local_ip in _get_lan_ips():
        ip_addresses.append(x509.IPAddress(ipaddress.ip_address(local_ip)))

    server_cert = (
        x509.CertificateBuilder()
        .subject_name(server_name)
        .issuer_name(ca_cert.subject)
        .public_key(server_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - dt.timedelta(minutes=5))
        .not_valid_after(now + dt.timedelta(days=825))
        .add_extension(x509.SubjectAlternativeName([
            x509.DNSName("localhost"),
            *ip_addresses,
        ]), critical=False)
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
        .sign(ca_key, hashes.SHA256())
    )

    server_cert_pem = server_cert.public_bytes(serialization.Encoding.PEM)
    server_key_pem = server_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.TraditionalOpenSSL,
        serialization.NoEncryption(),
    )
    SERVER_CERT_FILE.write_bytes(server_cert_pem)
    SERVER_CERT_PEM_FILE.write_bytes(server_cert_pem)
    SERVER_KEY_FILE.write_bytes(server_key_pem)
    SERVER_KEY_PEM_FILE.write_bytes(server_key_pem)

    if IS_WINDOWS:
        subprocess.run(
            ["certutil.exe", "-user", "-addstore", "-f", "Root", str(CA_PEM_FILE)],
            capture_output=True,
            text=True,
        )

    return SERVER_CERT_PEM_FILE, SERVER_KEY_PEM_FILE


def step1c_check_https_certificates() -> tuple[Path, Path]:
    banner("STEP 1c", "Checking HTTPS certificate and PEM files...")
    lan_ip = _get_lan_ip()
    lan_ips = _get_lan_ips()
    cert_file, key_file = _ensure_https_certificates(lan_ip)

    for label, path in (
        ("CA PEM", CA_PEM_FILE),
        ("Server PEM", cert_file),
        ("Private key PEM", key_file),
    ):
        if path.exists() and path.stat().st_size > 0:
            info(f"{label} ready: {path}")
        else:
            fail(f"Missing or empty HTTPS PEM file: {path}")

    if lan_ips:
        info(f"LAN certificate SAN IP(s): {', '.join(lan_ips)}")
    return cert_file, key_file


def _stream_output(proc: subprocess.Popen, label: str) -> None:
    if proc.stdout is None:
        return
    try:
        for line in iter(proc.stdout.readline, ""):
            if not line:
                break
            print(f"[{label}] {line.rstrip()}", flush=True)
    except Exception:
        pass


def _terminate_process_tree(proc: subprocess.Popen, label: str) -> None:
    if proc.poll() is not None:
        return
    info(f"Stopping {label} (PID {proc.pid})...")
    if IS_WINDOWS:
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            capture_output=True,
        )
    else:
        try:
            os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
        except Exception:
            proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()


def step3_start_services(reload_backend: bool = True) -> None:
    banner("STEP 3", "Starting backend and frontend servers...")

    if _is_port_in_use("127.0.0.1", BACKEND_PORT):
        fail(f"Port {BACKEND_PORT} is already in use. Stop the existing process and retry.")
    if _is_port_in_use("127.0.0.1", FRONTEND_PORT):
        fail(f"Port {FRONTEND_PORT} is already in use. Stop the existing process and retry.")

    npm_cmd = _resolve_npm_cmd()
    if not npm_cmd:
        fail("npm command not found.")

    lan_ip = _get_lan_ip()
    lan_ips = _get_lan_ips()
    server_cert_file, server_key_file = _ensure_https_certificates(lan_ip)

    backend_cmd = [
        str(VENV_PYTHON),
        "-m",
        "uvicorn",
        "app.main:app",
        "--host",
        BACKEND_HOST,
        "--port",
        str(BACKEND_PORT),
        "--ssl-certfile",
        str(server_cert_file),
        "--ssl-keyfile",
        str(server_key_file),
    ]
    if reload_backend:
        backend_cmd.append("--reload")

    frontend_cmd = [npm_cmd, "run", "dev"]

    cors_origins = [
        f"https://localhost:{FRONTEND_PORT}",
        f"https://127.0.0.1:{FRONTEND_PORT}",
    ]
    for local_ip in lan_ips:
        cors_origins.append(f"https://{local_ip}:{FRONTEND_PORT}")

    backend_env = os.environ.copy()
    backend_env["PYTHONUNBUFFERED"] = "1"
    backend_env["CORS_ORIGINS"] = ",".join(cors_origins)

    popen_kwargs: dict = {
        "stdout": subprocess.PIPE,
        "stderr": subprocess.STDOUT,
        "text": True,
        "encoding": "utf-8",
        "errors": "replace",
        "bufsize": 1,
    }
    if not IS_WINDOWS:
        popen_kwargs["start_new_session"] = True
    else:
        popen_kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP

    info(f"Starting Backend  -> https://127.0.0.1:{BACKEND_PORT} (Docs: /docs)")
    for local_ip in lan_ips:
        info(f"Backend LAN URL   -> https://{local_ip}:{BACKEND_PORT}")
    backend_proc = subprocess.Popen(
        backend_cmd,
        cwd=str(BACKEND_DIR),
        env=backend_env,
        **popen_kwargs,
    )

    info(f"Starting Frontend -> https://localhost:{FRONTEND_PORT}")
    for local_ip in lan_ips:
        info(f"Mobile / LAN URL  -> https://{local_ip}:{FRONTEND_PORT}")
    frontend_proc = subprocess.Popen(
        frontend_cmd,
        cwd=str(FRONTEND_DIR),
        env=os.environ.copy(),
        **popen_kwargs,
    )

    threading.Thread(target=_stream_output, args=(backend_proc, "BACKEND"), daemon=True).start()
    threading.Thread(target=_stream_output, args=(frontend_proc, "FRONTEND"), daemon=True).start()

    print("\n  Press Ctrl+C to stop both servers.\n", flush=True)

    try:
        while True:
            b_code = backend_proc.poll()
            f_code = frontend_proc.poll()
            if b_code is not None:
                warn(f"Backend exited unexpectedly with code {b_code}. Shutting down...")
                _terminate_process_tree(frontend_proc, "Frontend")
                raise SystemExit(b_code or 1)
            if f_code is not None:
                warn(f"Frontend exited unexpectedly with code {f_code}. Shutting down...")
                _terminate_process_tree(backend_proc, "Backend")
                raise SystemExit(f_code or 1)
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\n[SHUTDOWN] Ctrl+C received. Stopping services...", flush=True)
        _terminate_process_tree(frontend_proc, "Frontend")
        _terminate_process_tree(backend_proc, "Backend")
        info("All services stopped.")


def main() -> None:
    parser = argparse.ArgumentParser(description="CredFlow unified setup & launcher")
    parser.add_argument(
        "--check-only",
        action="store_true",
        help="Run Step 1, Step 1b, Step 1c, and Step 2 without starting servers.",
    )
    parser.add_argument(
        "--install",
        action="store_true",
        help="Force reinstall/verify backend & frontend packages.",
    )
    parser.add_argument(
        "--no-reload",
        action="store_true",
        help="Run uvicorn without --reload.",
    )
    args = parser.parse_args()

    step1_ensure_venv()
    step1b_ensure_packages(force_install=args.install)
    step1c_check_https_certificates()
    step2_check_database()

    if args.check_only:
        banner("DONE", "Environment, packages, HTTPS certificates, and database checks completed (--check-only).")
        return

    step3_start_services(reload_backend=not args.no_reload)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[SHUTDOWN] Ctrl+C received. Services stopped.", flush=True)
        raise SystemExit(130)
