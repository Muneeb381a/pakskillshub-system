# Purelogics Digital Institute — management system

A standalone system (own database, own login) for running the institute:

- **Public website** — courses, online admission form, application tracking, certificate verification, inquiry form
- **Admin panel** — applications (approve → student + login + fee plan in one step), inquiries/leads, courses & batches,
  students, fees & printable receipts, teachers & salaries, expenses & other income, attendance, certificates, settings
- **Reports & exports** — profit & loss by date range (printable), revenue per course, defaulters with WhatsApp reminder links, referral/promo report, Excel (CSV) export of students, fees, payments, expenses, income, applications, inquiries
- **Fees** — printable fee vouchers (student + office copy), receipts with the institute logo, daily cash closing
- **Academics** — quizzes/exams with marks and grade suggestion, class materials shown in the student portal, weekly timetable with room/teacher clash detection, teacher attendance (absences auto-deducted in payroll), low-attendance alerts
- **Admissions** — promo codes, referral tracking, waiting list, student reviews on the home page, ID cards, certificate QR codes
- **Control** — activity (audit) log, receptionist role (applications/inquiries only, cannot approve), logo upload, installable PWA
- **Teacher login** — marks attendance for their own batches only
- **Student portal** — own courses, fees, receipts, attendance, certificates

## Structure

| Folder | What |
| --- | --- |
| `server/` | Node.js + Express + PostgreSQL API |
| `client/` | React + Vite + Tailwind front end |

## Run locally

```bash
# 1. API
cd server
npm install
cp .env.example .env        # fill DATABASE_URL and JWT_SECRET (24+ random chars)
npm run setup               # creates tables, the first admin and the 13-course catalogue (prints the admin password once)
npm run dev                 # http://localhost:5000

# 2. Website + admin panel
cd ../client
npm install
npm run dev                 # http://localhost:5173  (proxies /api to :5000)
```

Courses are added hidden. Log in → **Courses & Batches** → set the fee, tick *Open for admission*, and create a batch.
Then share the website link — applicants apply at `/apply`, staff log in at `/login`.

## Deploy (Vercel + any PostgreSQL such as Neon)

Create **two** Vercel projects from this repo:

1. **API** — root directory `server`. Environment variables: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS` (the website URL).
2. **Website** — root directory `client`, framework *Vite*. Environment variable `VITE_API_URL` = the API project URL (no trailing slash).

Run `npm run setup` once against the production database (from your computer, with `DATABASE_URL` set).

## Tests

`server/tests/e2e.js` exercises admissions, fees, void, payroll, attendance, certificates and role access.
Run it against an empty scratch PostgreSQL: `DATABASE_URL=postgres://… node server/tests/e2e.js`.

## Security notes

Passwords are hashed (bcrypt); new accounts get a one-time temporary password and must change it at first login.
Public forms have a honeypot and rate limits. Disabled users lose access immediately. Never commit `.env`.
