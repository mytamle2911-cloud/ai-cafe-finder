# cà phuê

**A café discovery and reservation MVP, under active development.**

> This is a portfolio/demo project, not a production service. Café listings,
> partner accounts, approvals, and reservation states may include public
> business details or development/UAT data. They do not establish real café
> partnerships, endorsements, or a production deployment.

## Product overview

Finding a café that suits a particular visit can require checking multiple
listings for location, amenities, seating, and whether a suitable table is
available. cà phuê explores bringing those details together so customers can
compare cafés and request a table from one place.

The project includes separate customer, café-partner, and administrator
workflows. It is an MVP for demonstrating product and engineering work; it is
not intended to process real bookings.

## Core features

- Discover cafés by name, address, area, price, amenities, and table
  requirements.
- Group branches under a brand, show branch-specific photos, and switch
  branches without losing the relevant discovery context.
- Check table availability and distinguish unavailable data from a confirmed
  no-match result.
- Optionally interpret natural-language search through an authenticated API
  route and return structured filters.
- Submit and review reservation requests, including cancellation where allowed
  by the reservation state.
- Let café partners apply for access, manage table details and availability,
  and handle reservation requests.
- Let administrators review partner applications and approve or reject them.

## Screenshot

![Customer café discovery page](./public/screenshots/discovery-overview.webp)

Local development preview captured at an 835 CSS-pixel viewport. Catalogue and
availability content is development/UAT data, not a live booking guarantee.

## Workflows

### Customer

1. Browse the café catalogue and refine results using location, amenities,
   price, and table preferences.
2. Open a café or branch, check available tables, and submit a reservation
   request when signed in.
3. Review reservation status or cancel an eligible request from the
   reservations page.

### Partner

1. Create an account and submit a partner application for an existing café or
   provide details for a new café.
2. After an administrator approves access, manage permitted café tables and
   availability in the partner workspace.
3. Review and update reservations for cafés the account is approved to manage.

### Admin

1. Sign in with an account that has an administrator record.
2. Review partner applications and approve or reject them, with a reason when
   rejecting.

These are implemented product flows, not claims that real businesses currently
use the service.

## Technology and architecture

- **Web:** Next.js App Router, React, TypeScript, and Tailwind CSS.
- **Data and identity:** Supabase Auth and PostgreSQL, accessed through the
  Supabase JavaScript client.
- **Search:** An optional server-side OpenAI Responses API integration for
  natural-language intent parsing. Structured output is validated before it is
  used to query café data.

The home page loads the public café catalogue from Supabase and renders the
customer discovery experience. Interactive customer, partner, and admin
screens use authenticated Supabase sessions. The `/api/search` route validates
the request, verifies the user session, optionally calls the AI provider, and
then uses the resulting filters to search the catalogue and table inventory.
Reservation and table-management operations use the existing database
functions and access policies.

## Database and security

The ordered schema migrations are in `database/migrations/001_*.sql` through
`database/migrations/009_*.sql`. The archived `.original` files are historical
copies and are not part of the migration sequence. SQL under `database/seeds/`
is separate from schema setup and may write data; review each seed before use.

The schema uses Supabase Auth user IDs, PostgreSQL Row Level Security (RLS),
and database-side checks for customer ownership, approved partner access, and
administrator access. Public catalogue reads use the public/anonymous role.
Database functions that perform privileged operations must be reviewed
alongside their grants and authorization checks; these controls are not a
substitute for a production security assessment.

Never put a Supabase service-role key in the browser or commit credentials.
The application uses a public Supabase URL and publishable/anon key, which
still need to be protected from accidental misuse through correct RLS policies.
`.env*` files are excluded by `.gitignore`.

### Partner SQL account input

`database/seeds/003_assign_every_half_partner_branches.sql` and the three
`database/preflight/009_*.sql` scripts use a safe zero-UUID placeholder in
`SET LOCAL app.partner_user_id`. Before running one, replace the placeholder
in a **local, uncommitted copy** with your own Supabase Auth user UUID and run
the entire file in one execution. The scripts stop if the placeholder is
unchanged.

The seed is a write operation: it creates partner relationships and copies the
configured user's name, phone, and position from an existing approved source
relationship. Use only your own authorized account in a disposable/development
project after reviewing the SQL. Do not run it against a live project as part
of setup. The preflight, recovery, and verification files are read-only apart
from their transaction-local setting.

## Local setup

### Prerequisites

- Node.js compatible with the installed Next.js version.
- A Supabase project for local/development data.
- An OpenAI API key and model name only if you want to test natural-language
  search. That integration may incur provider charges.

### Install and configure

```bash
npm ci
```

Create `.env.local` in the project root (it is ignored by Git) and set:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY

# Optional; both are required to enable natural-language AI search.
OPENAI_API_KEY=
OPENAI_MODEL=
```

Use your own development-project values. Do not add a service-role key or a
real credential to this repository. Do not run the seed scripts against a
production/live database.

Apply the non-archived migrations in numerical order to a disposable Supabase
project. Review and apply seed files only when their data and effects are
intended. The application requires café data and the corresponding schema to
be present before its database-backed workflows can be exercised.

Start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Validation

Run the available repository checks:

```bash
npm run lint
npm run build
npx tsc --noEmit --incremental false
```

There is currently no automated test script or checked-in test suite. Manual
acceptance remains important, especially authenticated reservation and
cancellation, partner table/reservation management, admin review, and
availability behavior against the intended development database.

## Development status and remaining checks

This MVP is under development. Customer discovery and responsive-card
regressions have received targeted validation, but that does not constitute
full end-to-end acceptance or production readiness. Outstanding work includes:

- Final manual acceptance for customer, partner, and admin workflows.
- Live AI-provider validation, performed only when an authorized key and
  budget are available.
- Review and cleanup of development/UAT database records before any future
  production consideration.
- A broader production-readiness and security review.

No production deployment or real café partnership is claimed.
