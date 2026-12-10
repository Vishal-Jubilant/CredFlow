# CredFlow FastAPI Backend

## Requirements
- Python 3.11
- PostgreSQL 17

## Setup

```powershell
cd backend
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create the database and update `.env`:

```sql
CREATE DATABASE credflow;
```

Create schema and seed the admin account:

```powershell
python -m app.seed
uvicorn app.main:app --reload --host 0.0.0.0 --port 6501
```

API docs: https://127.0.0.1:6501/docs
Health: https://127.0.0.1:6501/api/health

Default admin: Emp Code `Admin` (or `admin@credflow.app`) / `Admin@123`
