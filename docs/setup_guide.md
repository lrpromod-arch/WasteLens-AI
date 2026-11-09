# WasteLense0.1 — Windows Setup & Execution Guide

This guide details step-by-step instructions to configure, run, and evaluate **WasteLense0.1** on a Windows environment using PowerShell.

---

## 1. Prerequisites Check

Ensure the following tools are installed:
1. **Python 3.11+**:
   ```powershell
   python --version
   ```
2. **Node.js 18+ and npm**:
   ```powershell
   node --version
   npm --version
   ```
3. **MySQL Server 8.0**:
   Verify the Windows service is running:
   ```powershell
   Get-Service *mysql*
   ```
4. **Git**:
   ```powershell
   git --version
   ```

---

## 2. MySQL Database Setup

1. Open MySQL Command Line Client or run via PowerShell:
   ```powershell
   & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p
   ```
2. Create the target database:
   ```sql
   CREATE DATABASE IF NOT EXISTS wastelense0_1 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   SHOW DATABASES;
   EXIT;
   ```

---

## 3. Backend Environment Setup

1. Navigate to the project root:
   ```powershell
   cd C:\Users\chait\.gemini\antigravity\scratch\wastelense0.1
   ```
2. Create and activate a Python virtual environment:
   ```powershell
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   ```
   *(If script execution is disabled in PowerShell, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`)*
3. Upgrade pip and install dependencies:
   ```powershell
   pip install --upgrade pip
   pip install -r backend/requirements.txt
   ```
4. Configure `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
   Open `.env` in VS Code and set your MySQL root password:
   ```env
   DB_PASSWORD="your_actual_mysql_password"
   DATABASE_URL="mysql+pymysql://root:your_actual_mysql_password@localhost:3306/wastelense0_1?charset=utf8mb4"
   ```

---

## 4. Database Migrations & Seed Data

1. Run Alembic migrations to build tables:
   ```powershell
   alembic upgrade head
   ```
2. Seed initial material reference pricing and sample historical records:
   ```powershell
   python backend/seed_data.py
   ```

---

## 5. Starting the FastAPI Backend

Run the server using Uvicorn with auto-reload:
```powershell
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```
- API Base URL: `http://127.0.0.1:8000/api`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

---

## 6. Starting the React Frontend

Open a new PowerShell terminal:
1. Navigate to the frontend directory:
   ```powershell
   cd C:\Users\chait\.gemini\antigravity\scratch\wastelense0.1\frontend
   ```
2. Install frontend packages:
   ```powershell
   npm install
   ```
3. Start the Vite development server:
   ```powershell
   npm run dev
   ```
- Frontend application URL: `http://localhost:5173`

---

## 7. Running Backend Unit Tests

Execute the automated test suite with Pytest:
```powershell
pytest backend/tests -v
```
