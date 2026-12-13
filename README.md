# Purelogics Digital Institute — management system

Standalone system (own database, own login): online admission, inquiries, courses & batches, students,
fees & receipts, teachers & payroll, expenses, attendance, certificates.

- `server/` — Node.js + Express + PostgreSQL API (`npm install`, copy `.env.example` to `.env`, `npm run setup`, `npm start`)
- `client/` — React front end (in progress)
- Tests: `server/tests/e2e.js` (needs an empty scratch Postgres via `DATABASE_URL`)
