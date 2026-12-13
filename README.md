# StaffSync – Human Resource Management System

A full-stack HRMS starter project built with React + Vite, Tailwind CSS, Node.js, Express, MongoDB, Mongoose and JWT authentication.

## Features included
- Register and log in with JWT authentication and bcrypt password hashing.
- Four account roles: Admin, HR, Manager and Employee.
- Dashboard summary, employee directory and employee CRUD (Admin/HR create/update; Admin delete).
- Department creation and deletion.
- Employee attendance check-in and check-out; attendance history.
- Leave application and approval/rejection workflow.
- Payroll record creation and salary calculation.
- Performance reviews and work-shift assignment.
- Company announcements.
- Responsive layout for desktop and mobile.

This is a learning/MVP project. Before production use, add stronger validation, audit logs, pagination, password reset, rate limiting, tests, granular authorization, secure deployment settings and privacy controls. The first account registered is automatically Admin for initial setup; later self-registrations receive the Employee role. Disable/change this bootstrap behavior before public deployment.

## Requirements
- Node.js 18.18+ (Node 20 LTS recommended)
- MongoDB Community Server running locally, or a MongoDB Atlas connection string
- VS Code

## 1. Open in VS Code
Extract the ZIP, open the `StaffSync` folder in VS Code, then open **Terminal → New Terminal**.

## 2. Configure the backend
Open a terminal:
```bash
cd backend
npm install
```
Copy `.env.example` to `.env` and update `MONGODB_URI` if needed. Set a long random `JWT_SECRET`.

Windows PowerShell:
```powershell
Copy-Item .env.example .env
```

Start the backend:
```bash
npm run dev
```
Expected message: `StaffSync API running on http://localhost:5000`.

## 3. Start the frontend
Open a **second** VS Code terminal:
```bash
cd frontend
npm install
npm run dev
```
Open the URL Vite prints (normally http://localhost:5173).

## 4. Create the first Admin account
Choose **Create an account**. The first registered account receives the Admin role automatically. Create additional accounts from the Admin/HR employee screen, or register another account as needed.

## API overview
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/dashboard`
- `/api/employees`, `/api/departments`, `/api/attendance`, `/api/leaves`
- `/api/payroll`, `/api/performance`, `/api/shifts`, `/api/announcements`

Protected endpoints require `Authorization: Bearer <token>`.

## Notes
- The frontend expects the backend at `http://localhost:5000`.
- MongoDB must be running before the backend starts.
- Payroll and employee salary data are sensitive; use test data while learning.
- External holiday, currency conversion and quote APIs are not wired into this starter yet; they can be added as a next enhancement.
