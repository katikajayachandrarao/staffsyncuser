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

