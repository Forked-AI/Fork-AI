# ForkAI

ForkAI is a Next.js chat application with account-based conversation
management, branching message trees, public sharing, account export, and
multi-model AI chat.

## Quick Start

Prerequisites:

- Node.js 22.12+ (the CI workflow uses Node.js 22)
- pnpm 10.31.0 (matching CI)
- PostgreSQL
- Redis, required for BullMQ workers and recommended for rate limits

Install dependencies:

```bash
pnpm install
```

Create a local environment file:

```bash
cp .env.example .env
```

Set `DATABASE_URL`, `BETTER_AUTH_SECRET`, `NEXT_PUBLIC_BASE_URL`, and
`NEXT_PUBLIC_BETTER_AUTH_URL`. Generate a random auth secret with
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
Set `MISTRAL_API_KEY` before using Mistral chat models. Configure SMTP for account
verification and password-reset emails, and Google credentials if enabling Google
sign-in. [`.env.example`](.env.example) lists the available settings.

For production, use `https://forkai.tech` for the app and auth URLs, and configure
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` with a sender
your mail provider permits. Port 465 uses implicit TLS; port 587 uses STARTTLS.
Account verification and password recovery both use SMTP, independently of the
Resend settings for product email. The recovery flow starts at `/forgot-password`
and returns to `/reset-password` through the emailed link.

Prepare Prisma:

```bash
pnpm prisma:generate
pnpm exec prisma db push
```

Run the app:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

The Windows and macOS desktop app is a separate project in the sibling
`../ForkAI-Desktop` folder, with its own dependencies, build commands, and
installers. It connects to this application's existing backend. This web repo
contains only the desktop sign-in integration and `/desktop/auth` handoff page.

Run background workers in a second terminal when testing queued jobs:

```bash
pnpm worker
```

## Common Commands

| Command              | Purpose                                      |
| -------------------- | -------------------------------------------- |
| `pnpm dev`           | Start the Next.js development server         |
| `pnpm build`         | Generate Prisma client and build production  |
| `pnpm start`         | Start the production server after a build    |
| `pnpm lint`          | Run ESLint                                   |
| `pnpm test`          | Run Vitest once                              |
| `pnpm test:watch`    | Run Vitest in watch mode                     |
| `pnpm test:coverage` | Run tests with coverage                      |
| `pnpm bench`         | Run Vitest benchmarks                        |
| `pnpm worker`        | Start BullMQ workers                         |
| `pnpm prisma:generate` | Generate the Prisma client                 |

## Launch and deployment

Desktop browser sign-in requires the Electron auth integration, `/desktop/auth`,
and `/api/desktop/auth-config` in the deployed web app. After deploying, run
`pnpm test:desktop-deployment https://forkai.tech` to verify those routes without
signing in. The desktop app checks compatibility before opening a browser.

The public homepage is `/`. `/landing` redirects permanently to `/`, and the
retired `/prelaunch` page redirects permanently to `/chat`. Landing-page calls to
action open `/chat` for both guests and signed-in users. Existing waitlist data
remains available in the admin console.

Before releasing, run `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`,
`pnpm build`, and `pnpm test:launch`. The launch smoke check starts a temporary
production server and verifies the homepage, legacy redirects (including query
parameters), guest chat, auth pages, SEO endpoints, and security headers.
The [CI workflow](.github/workflows/ci.yml) runs the quality checks with
ephemeral PostgreSQL and Redis services.

The [production workflow](.github/workflows/deploy-production.yml) deploys the
tested main-branch commit to Vercel after CI succeeds. It requires the repository
secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`, plus the production
environment configured in Vercel. Set the production app URLs and auth secret
there. Database migrations run only when the repository variable
`RUN_PRODUCTION_MIGRATIONS` is `true` and `PRODUCTION_DATABASE_URL` is configured.
Prepare an existing database's migration history before enabling this option;
`prisma db push` above is only for local development.

Enable Web Analytics and Speed Insights in the Vercel project to receive the
root-layout telemetry. Google Analytics is optional through `NEXT_PUBLIC_GA_ID`;
leave it empty to omit the Google script. After deployment, check `/`, both legacy
redirects, desktop and mobile chat links, sign-in, and a chat response. Confirm the
analytics scripts load without security-policy errors and events reach the
enabled dashboards.

## Code references

- [Environment settings](.env.example)
- [Database schema](prisma/schema.prisma) and [migrations](prisma/migrations)
- [Application routes](app) and [shared services](lib)
- [Background workers](workers) and [tests](tests)

## Project Structure

```text
fork-ai/
├── app/          # Next.js app routes, layouts, pages, and route handlers
├── components/   # React UI and feature components
├── contexts/     # React context providers
├── emails/       # React Email templates
├── hooks/        # Client-side hooks
├── lib/          # Server/client utilities, services, and integrations
├── prisma/       # Prisma schema and migrations
├── public/       # Static assets
├── tests/        # Vitest unit and integration tests
└── workers/      # BullMQ worker entry points
```

## Core Features

- AI chat streaming through Mistral models
- Conversation, collection, and message tree management
- Branching chat graph visualization
- Public selective sharing with previews and imports
- Feedback capture on assistant messages
- Account export and account deletion flows
- better-auth email/password and Google auth
- Optional Stripe subscription integration
- Redis-backed rate limiting and BullMQ jobs

## Contributing

Use Conventional Commits, for example `feat(chat): add branch navigation` or
`fix(auth): handle expired sessions`. Before opening a PR, run the smallest
relevant test set plus `pnpm lint` when the change touches TypeScript or React code.
