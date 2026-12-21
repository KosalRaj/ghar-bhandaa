# Developer & Operations Guide

This guide provides step-by-step instructions for local development, database schema migrations, testing, Cloudflare deployment, and cron trigger operations for the **`ghar-bhandaa`** project.

---

## 1. Prerequisites & Environment Setup

### 1.1 Required Tools

- **Node.js**: `v22.0.0` or higher
- **pnpm**: `v10.0.0` or higher (`corepack enable pnpm`)
- **Cloudflare Wrangler CLI**: Installed as a dev dependency or globally (`npm i -g wrangler`)
- **Git**: For version control

### 1.2 Initial Installation

Clone the repository and install all dependencies:

```bash
git clone https://github.com/KosalRaj/ghar-bhandaa.git
cd ghar-bhandaa
pnpm install
```

### 1.3 Environment Variables Configuration

Create a local `.dev.vars` file in the root directory for Cloudflare Worker local development variables and secrets:

```ini
# .dev.vars
BETTER_AUTH_SECRET="super-secret-random-hex-string-at-least-32-chars"
```

To generate a secure secret for Better Auth:

```bash
pnpm dlx @better-auth/cli secret
```

---

## 2. Cloudflare D1 Database & Drizzle Migrations

The database is managed with [Drizzle ORM](https://orm.drizzle.team/) targeting Cloudflare D1 SQLite.

### 2.1 Database Configuration Files

- **Schema Definitions**: `src/db/schema.ts`
- **Drizzle Client Factory**: `src/db/index.ts`
- **Drizzle Kit Config**: `drizzle.config.ts`
- **Wrangler Bindings**: `wrangler.jsonc` (`d1_databases` with binding `DB`)

### 2.2 Schema Migration Workflow

```mermaid
flowchart LR
    Edit["1. Edit Schema<br/><code>src/db/schema.ts</code>"]
    Generate["2. Generate Migration<br/><code>pnpm run db:generate</code>"]
    LocalMigrate["3. Apply Locally<br/><code>pnpm run db:migrate</code>"]
    ProdMigrate["4. Apply Remote (Prod)<br/><code>pnpm run db:migrate:production</code>"]

    Edit --> Generate
    Generate --> LocalMigrate
    LocalMigrate --> ProdMigrate
```

#### Step 1: Modify Table Definitions

Update or add table definitions in `src/db/schema.ts`.

#### Step 2: Generate Migration SQL Files

Generate migration SQL files and update snapshot metadata in `drizzle/`:

```bash
pnpm run db:generate
```

_Behind the scenes_: Executes `drizzle-kit generate`, creating timestamped `.sql` files in `drizzle/` (e.g. `drizzle/0000_clear_punisher.sql`).

#### Step 3: Apply Migrations to Local D1 Database

Apply the generated migrations to the local Miniflare D1 database:

```bash
pnpm run db:migrate
```

_Behind the scenes_: Executes `wrangler d1 migrations apply ghar-bhandaa-db --local`.

#### Step 4: Apply Migrations to Production D1 Database

When deploying schema updates to live production:

```bash
pnpm run db:migrate:production
```

_Behind the scenes_: Executes `wrangler d1 migrations apply ghar-bhandaa-db --remote`.

---

## 3. Local Development

Start the development server with Hot Module Replacement (HMR) and Cloudflare Vite plugin emulation:

```bash
pnpm run dev
```

- The app will be available at **`http://localhost:3000`**.
- TanStack Devtools and TanStack Router Devtools are available on the bottom right of the UI.
- Local SQLite database states are stored inside `.wrangler/state/v3/d1`.

---

## 4. Testing & Code Quality Assurance

### 4.1 Running Vitest Test Suite

The repository includes comprehensive unit and invariant tests covering currency arithmetic, timezone offsets, invoice state transitions, and cash payment constraints.

```bash
# Run all tests once
pnpm test

# Run tests in watch mode
pnpm dlx vitest
```

#### Test Suite Structure:

- `src/lib/__tests__/dates.test.ts`: Tests Kathmandu timezone (+05:45) formatting, UTC midnight shifts, and leap year date arithmetic.
- `src/lib/__tests__/money.test.ts`: Tests integer paisa conversion, floating-point IEEE-754 precision mitigation, and NPR formatting.
- `src/lib/__tests__/invoices.server.test.ts`: Tests deterministic state transitions (`unpaid`, `partial`, `overdue`, `paid`) and manual invoice summation.
- `src/lib/__tests__/payments.server.test.ts`: Tests cash payment recording, ledger immutability, overpayment bounds, and landlord ownership checks.
- `src/lib/__tests__/stress.test.ts`: Fuzz testing and stress validation for high-frequency calculations.

### 4.2 Static Analysis & Formatting

Run all checks before submitting pull requests:

```bash
# 1. Typecheck the entire project with TypeScript
pnpm run typecheck

# 2. Lint code with ESLint
pnpm run lint

# 3. Check Prettier code style
pnpm run check

# 4. Automatically fix lint and formatting errors
pnpm run format
```

---

## 5. Cloudflare Workers Deployment

Run every command from the project folder. You need a Cloudflare account on the **Workers Paid** plan ($5 per month when this was written). The Free plan allows 10 ms of CPU time per request, and checking a password takes roughly 100 ms, so sign-in is likely to fail there with error 1102.

### 5.1 First Deployment

1. **Log in to Cloudflare**, then check that the right account is shown:

   ```bash
   pnpm exec wrangler login
   pnpm exec wrangler whoami
   ```

2. **Create the live database**. If Wrangler offers to update the configuration file, answer **no**:

   ```bash
   pnpm exec wrangler d1 create ghar-bhandaa-db
   ```

   In `wrangler.jsonc`, replace the value of `database_id` with the ID it prints, and commit the change. The ID is not a secret. Leave `preview_database_id` alone: it names your local database, and changing it makes your local data appear to be gone.

3. **Create the tables** in the live database:

   ```bash
   pnpm run db:migrate:production
   ```

4. **Set the login secret**. Generate a new one for the live app instead of reusing the one in `.dev.vars`:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   pnpm exec wrangler secret put BETTER_AUTH_SECRET
   ```

   Paste the value when asked. If Wrangler offers to create the Worker, answer **yes**. Never commit the secret. Changing it later signs everyone out.

5. **Set up email**. New accounts must confirm their email, so nobody can sign in to the live app without this. You need a [Resend](https://resend.com) account and a domain you own.
   - Add your domain in Resend and create the DNS records it shows you.
   - In `wrangler.jsonc`, change `EMAIL_FROM` to an address at that domain, and commit the change.
   - Create an API key in Resend that can only send emails, then store it as a secret:

   ```bash
   pnpm exec wrangler secret put RESEND_API_KEY
   ```

   Resend's free plan sends up to 100 emails a day.

6. **Deploy**:

   ```bash
   pnpm run deploy
   ```

   Include the word `run`; plain `pnpm deploy` is a different pnpm command. The address of the live app is printed at the end. Wrangler lists the database under its local name (`d1-placeholder-id-for-local-dev`), but it deploys with the real `database_id`.

### 5.2 Check the Live App

1. Open the address, create your landlord account, open the link you are emailed, and sign in. Also try **Forgot password?**.
2. Add a property, room, tenant and lease, then raise an invoice.
3. Invite the tenant from the Tenants page and open the link in a private window.
4. In the Cloudflare dashboard, open the Worker's settings and confirm that the `0 1 * * *` cron trigger is listed. After 06:45 Nepal time the next day, check its past runs, and check any invoices it raised.

The sign-up page is public, so anyone who finds the address can create a landlord account. Each landlord only sees their own data. Sign-ups and password resets are each limited to about 5 per minute from one network; change `ACCOUNT_LIMITER` in `wrangler.jsonc` to adjust this.

`pnpm db:seed` only ever writes to the local database, so the live app starts empty.

When you run the app locally without `RESEND_API_KEY`, no email is sent. The link is printed in the terminal running `pnpm dev` instead.

### 5.3 Later Deployments

Merging to `main` does not deploy. Migrate first, because new code may need the new columns:

```bash
git switch main
git pull
pnpm install
pnpm run db:migrate:production
pnpm run deploy
```

### 5.4 When Something Goes Wrong

- **See live errors**: `pnpm exec wrangler tail`
- **Go back to the previous version of the app**: `pnpm exec wrangler rollback`. This does not undo database changes.
- **Restore the database**: D1 keeps 30 days of history on the paid plan. The command below replaces all current data, including payments recorded since that time, so note the bookmark it prints; you can restore to it to undo.

  ```bash
  pnpm exec wrangler d1 time-travel restore ghar-bhandaa-db --timestamp="2026-01-31T10:00:00Z"
  ```

| Problem                                      | Likely cause                                                                                                                    |
| :------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| Error 1102 when signing in                   | The account is on the Free plan                                                                                                 |
| `no such table` or `no such column`          | Step 3 was skipped, or a newer migration has not been applied                                                                   |
| Sign-in or sign-up fails with a server error | `BETTER_AUTH_SECRET` is not set                                                                                                 |
| No email arrives                             | Run `wrangler tail` and try again. Usually `RESEND_API_KEY` is missing, or the domain in `EMAIL_FROM` is not verified in Resend |
| Deploy says the database cannot be found     | `database_id` still has the placeholder value, or is in another account                                                         |

---

## 6. Scheduled Cron Triggers (Automated Invoicing)

### 6.1 Schedule Specification

The system triggers automated maintenance daily:

- **Expression**: `0 1 * * *` (UTC 01:00)
- **Kathmandu Local Time**: **06:45 NPT (Asia/Kathmandu)**

### 6.2 Execution Tasks

On each cron trigger execution, the worker:

1. Iterates over all active leases where `leases.billingDay === currentDayInKathmandu`.
2. Generates the monthly invoice for `currentPeriod` (e.g. `2026-08`) if one does not already exist (idempotency backed by unique index `(lease_id, period)`).
3. Batches status updates for all unpaid invoices where `dueDate < todayInKathmandu`, setting status to `'overdue'`.

The job is `runDailyBilling` in `src/lib/billing.server.ts`, called by the `scheduled` handler in `src/worker.ts`. Rules worth knowing:

- Invoices are due 7 days after they are raised and contain one line item, the monthly rent. Landlords add utilities with **Add Charge** on the invoice page.
- A month the landlord already invoiced by hand is skipped.
- Billing days missed in the last 3 days are caught up on the next run.
- A lease is never billed for a billing day before it was entered, nor on or after its end date.
- A lease that starts after its billing day is first billed the following month. There is no proration.

Reminder notices (`notifications_log`) are not implemented yet.

### 6.3 Local Simulation of Cron Triggers

To run the daily job locally:

```bash
# With `pnpm dev` running, trigger the cron event against the local database:
curl "http://localhost:3000/cdn-cgi/handler/scheduled"
```

---

## 7. Developer Gotchas & Invariant Rules

| Topic              | Gotcha                                                                       | Correct Pattern                                                                                           |
| ------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Currency**       | Using JavaScript floating-point numbers (`12000.50`) for calculations in DB. | Store only integer Paisa (`1200050`). Use `nprToPaisa()` and `paisaToNpr()`.                              |
| **Timezone**       | Using client browser `new Date()` or `Date.now()` directly for due dates.    | Use `getTodayInKathmandu()` and `addDaysInKathmandu()` from `src/lib/dates.ts`.                           |
| **Multi-Tenancy**  | Trusting foreign keys in incoming payloads (e.g. `propertyId`, `tenantId`).  | Always query ownership `where: and(eq(id, payloadId), eq(landlordId, context.landlordId))` before insert. |
| **Overpayments**   | Recording cash payments without checking invoice balance.                    | Query current confirmed payments and verify `paymentAmountPaisa <= remainingPaisa`.                       |
| **Invoice Status** | Manually writing `invoices.status = 'paid'`.                                 | Always invoke `recalculateInvoiceStatus(tx, invoiceId)` to evaluate status deterministically.             |
