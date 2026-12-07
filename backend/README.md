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
uvicorn app.main:app --reload --port 8000
```

API docs: http://127.0.0.1:8000/docs
Health: http://127.0.0.1:8000/api/health

Default admin: `noah@credflow.app` / `Admin@123`
