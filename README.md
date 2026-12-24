# Procurement Platform — Stage 1

A modern B2B procurement platform connecting buying companies with manufacturers and wholesalers. Built with Next.js 15, TypeScript, Tailwind CSS, shadcn/ui, and Prisma.

## Stage 1 Scope

The base layer that everything else is built on:

- **Company registration & verification** — buyer/supplier registration, TIN, trade licence, admin approval workflow
- **User management** — roles (company_admin, purchaser, signer, selector, attach_payment, confirm_receipt, cancel_order, review_supplier), permissions, invites, signing rules, company stamp
- **Telegram linking** — one-time codes, bot notifications, webhook handling
- **Supplier profiles** — categories, logo, proforma prefix, delivery terms, payment terms
- **Categories & units** — platform admin managed, soft-delete only
- **Activity logging** — immutable audit trail with IP, channel, user, old/new values
- **Security** — HTTPS, session timeouts, 5-attempt lockout, server-side permission checks, private uploads, bot secret token

## Tech Stack

- **Framework**: Next.js 15 (App Router), TypeScript
- **Styling**: Tailwind CSS + shadcn/ui
- **Database**: Prisma ORM (SQLite dev → PostgreSQL/Neon production)
- **Auth**: JWT (httpOnly cookies) + bcrypt
- **Validation**: Zod + React Hook Form
- **Telegram Bot**: Webhook-based linking
- **Email**: Nodemailer (dev-ready)

## Getting Started

```bash
# Install dependencies
npm install

# Set up environment
cp .env.example .env
# Edit .env with your settings

# Initialize database
npx prisma db push

# Run development server
npm run dev

# Open http://localhost:3000
```

## Project Structure

```
src/
  app/              # Next.js App Router pages & API routes
  components/       # React components (shadcn/ui + custom)
  hooks/            # Custom React hooks
  lib/              # Prisma client, auth, email, security, validations
prisma/
  schema.prisma     # Database schema
```

## API Routes

- `POST /api/auth/register` — Company registration
- `POST /api/auth/login` — Login (sets session cookie)
- `DELETE /api/auth/login` — Logout
- `POST /api/auth/forgot-password` — Password reset request
- `POST /api/auth/reset-password` — Password reset confirmation
- `GET /api/auth/me` — Current session user
- `GET/POST/PATCH/DELETE /api/companies` — Company management (admin)
- `GET/POST/PATCH/DELETE /api/users` — User management
- `POST /api/users/accept-invite` — Accept company invite
- `GET/POST/PUT /api/supplier` — Supplier profile
- `GET/POST/PATCH/DELETE /api/categories` — Categories (admin)
- `POST/PUT/GET /api/telegram` — Telegram linking
- `POST /api/telegram/webhook` — Telegram bot webhook

## Security Features

- Session timeout: 30 minutes
- Max failed login attempts: 5 (15-minute lockout)
- Invite links valid for 72 hours
- Telegram codes: single-use, never expire until used
- Last company admin cannot be deactivated
- Activity log auto-delete: 60 days
- Server-side permission enforcement on every request

## Production

Switch `DATABASE_URL` to PostgreSQL/Neon and set `COOKIE_SECURE=true`. Enums, arrays, and Decimal types work natively on PostgreSQL.
