<<<<<<< HEAD
# StaffSync – Human Resource Management System

StaffSync is a MERN-stack HRMS starter project built on the supplied StarterPack. It brings employee records, attendance, leave, payroll, departments, shifts, performance, announcements and reports into one responsive workspace.

## Technology
- Frontend: React 18, Vite, React Router, Tailwind CSS, Lucide React, Axios
- Backend: Node.js, Express.js, REST API
- Database: MongoDB with Mongoose
- Security: JWT authentication, bcryptjs password hashing, role authorization

## Project structure
```
StarterPack/
  client/                 React + Vite frontend
    src/components/       Reusable UI and navigation
    src/context/          Authentication context
    src/layouts/          Dashboard layout
    src/pages/            Login, register, profile and HR workspace
    src/services/         Axios API client
  server/                 Express backend
    config/               MongoDB connection
    controllers/          Authentication and HR resource handlers
    middleware/           JWT, role and error middleware
    models/               User and HR record schemas
    routes/               Authentication and HR routes
```

## Run in VS Code

### Requirements
Install Node.js (LTS) and MongoDB Community Server, or create a MongoDB Atlas database.

### 1. Configure the backend
Open a terminal in `StarterPack/server`:
```bash
npm install
```
Copy `.env.example` to `.env` and configure:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/staffsync
JWT_SECRET=replace_with_a_long_random_secret
```
Start the API:
```bash
npm run dev
```
API base URL: `http://localhost:5000/api`

### 2. Configure the frontend
Open a second terminal in `StarterPack/client`:
```bash
npm install
```
Copy `.env.example` to `.env`:
```env
VITE_API_URL=http://localhost:5000/api
```
Start Vite:
```bash
npm run dev
```
Open the local URL printed by Vite (normally `http://localhost:5173`).

## First login
Use **Create Account** to register. Public self-registration always creates an `Employee` account; this prevents users from granting themselves administrator access. For development, change a user's `role` in MongoDB to one of `Admin`, `HR`, `Manager`, or `Employee` to test role-based permissions. Never expose privileged role selection in a public registration form.

## Main screens
- Dashboard: HR overview, workforce metrics and quick actions
- Employees: employee directory and employee records
- Attendance: check-in/check-out record management
- Leave requests: review requests and approve/reject status
- Payroll: salary, allowances, deductions and payment status
- Departments: department and manager information
- Work shifts: shift schedules and working days
- Performance: review period, rating and comments
- Announcements: organization-wide updates
- Reports: HR summary cards and report export placeholder
- My profile: account profile

## API endpoints
All endpoints are prefixed with `/api`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Register an Employee account |
| POST | `/auth/login` | Login and receive JWT |
| GET | `/auth/me` | Current authenticated user |
| GET | `/hr/:type` | List HR records |
| POST | `/hr/:type` | Create HR record (Admin, HR, Manager) |
| PATCH | `/hr/:type/:id` | Update HR record (Admin, HR, Manager) |
| DELETE | `/hr/:type/:id` | Delete HR record (Admin, HR) |

Supported `:type` values: `employees`, `attendance`, `leaves`, `payroll`, `departments`, `shifts`, `performance`, `announcements`.

Send `Authorization: Bearer <token>` with protected requests. The `HRRecord` collection uses a `type` discriminator field to store the supported HR resource records. The `User` collection stores account credentials and role/profile fields.

## Notes and next implementation steps
- Dashboard figures and sample table rows are illustrative preview data. Replace them with aggregated API data before production use.
- The workspace falls back to preview rows when the API/database is unavailable; preview changes are held only in browser state and are not persistent.
- Reports currently show summary placeholders; connect them to aggregation endpoints and implement CSV/PDF generation.
- Add organization-specific validation, audit logs, pagination, employee ownership rules, payroll approval controls, secure file upload, automated tests and production deployment configuration before real organizational use.
- External public holiday, currency conversion and corporate quote integrations were part of the project brief but are not wired into this starter implementation yet.

## Security
JWT secrets must be private and strong. Use HTTPS in deployment, validate every input, configure CORS for your frontend domain, add rate limiting and audit logging, and review role/record-level access rules before using real employee or payroll data.
=======
# StaffSync – HR management starter

StaffSync is a React/Vite frontend with an Express API and MongoDB. The existing public demo uses Vercel for the frontend and API. Use synthetic data only: this MVP still needs a full security and privacy review before real employee records belong in it.

## Local setup

Requirements: Node.js 20 LTS and MongoDB Community or Atlas.

1. In `backend`, run `npm ci` and copy `.env.example` to `.env`.
2. Set `MONGODB_URI`, a long random `JWT_SECRET`, and a separate random `BOOTSTRAP_SECRET` in `backend/.env`.
3. Start the API with `npm run dev` (port 5000).
4. In `frontend`, run `npm ci`, copy `.env.example` to `.env`, and run `npm run dev` (port 5173).
5. Register the first account with the Admin setup code. Later public signups receive the Employee role.

Keep `.env` files and secrets out of GitHub. Frontend variables are public after build; never put database or token signing secrets in `frontend`.

## Existing demo deployment

- Frontend: `https://staffsync-flax.vercel.app`
- API: `https://staffsync-api-delta.vercel.app`
- API health check: `/api/health`

The frontend reads `VITE_API_URL` when set and otherwise uses the Vercel API URL. Deployments connected to the `main` branch update automatically when changes are pushed to GitHub. The Vercel API project requires `MONGODB_URI`, `JWT_SECRET`, and `BOOTSTRAP_ADMIN_SECRET` in its Production environment. Add these in Vercel project settings; never commit them. Its CORS fallback is the exact Vercel frontend origin.

The first Admin account now requires `BOOTSTRAP_ADMIN_SECRET` in Vercel API project settings (the local `.env.example` uses `BOOTSTRAP_SECRET`). Set this to a random value in Vercel before creating an account in an empty database. Enter it only on the first account registration. Do not share it or commit it.

## Security limits

This remains an MVP. The API now omits salary from employee profile responses, restricts employee directory and payroll endpoints by role, and limits employee dashboard leave details to their own requests. It still needs rate limiting, audit logging, account recovery, more granular authorization, stronger validation, and an independent security review. Do not use real employee, payroll, attendance, or performance data until that work is complete.

>>>>>>> 9073f58b545fc1a8bc46b8a32937a234a315cfbd
## Project Demo Video

[Watch StaffSync Demo Video](https://drive.google.com/file/d/1v5P779NhIPZAvcyhYj3ko-smCMZcm35r/view?usp=drive_link)
