# CourseHub API

## Problem
Small training providers often take enrollments by chat and check payments by hand, which leads to
overfilled classes and unclear payment records. CourseHub lets students enroll and pay online,
enforces seat limits, and gives instructors and admins one place to manage it.

## Roles
| Role | Can do |
|---|---|
| Student | Browse, enroll, pay, cancel a pending enrollment, review approved courses |
| Instructor | Create, edit and delete own courses; approve, reject or complete enrollments |
| Admin | View all users, change roles, block users, see all enrollments and payments, delete courses |

## Features
- Email/password and Google login, JWT, role middleware, ownership checks
- Server-side search, category filter, sort and pagination
- SSLCommerz sandbox payment, validated on the server
- Status flow: Pending → Paid → Approved → Completed (or Cancelled)
- Business rules: one enrollment per student per course, and no overbooking

## Tech stack
Node.js, Express 5, MongoDB (Mongoose), Zod, JSON Web Tokens. Client: Next.js.

## Live links
- Client: TODO
- Server: TODO
- Client repo: TODO

## Test logins
| Role | Email | Password |
|---|---|---|
| Admin | admin@coursehub.test | TODO |
| Instructor | instructor@coursehub.test | TODO |
| Student | student@coursehub.test | TODO |

## Where the token is stored, and why
The JWT is in an `httpOnly` cookie, so page JavaScript cannot read it and an XSS bug cannot steal
it. `sameSite=lax` stops other sites sending it with POST requests, and `secure` limits it to HTTPS
in production. Secrets are in environment variables (`.env` locally, the host's settings when live).

## One design decision
The browser calls `/api/...` on the Next.js site, and Next.js forwards the request to Express. The
client and server are hosted on different domains, where browsers may block cross-site cookies.
With forwarding, the cookie belongs to the site the user is on, and no CORS setup is needed.
The cost is one extra network hop.

## Known limits
- Refunds are marked `refund_due` and handled manually.
- No email verification and no login rate limiting.
- Lists other than the course listing are not paginated.

## Run locally
```bash
npm install
cp .env.example .env   # fill in the values
npm run seed
npm run dev
```
MongoDB must support transactions (MongoDB Atlas does; a plain single local server does not).
