This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Partner management release notes

The partner workspace uses the schema and RPCs defined in
`database/migrations/008_partner_table_management.sql`. Apply that migration
after migrations 001–007 before deploying code that depends on standardized
table attributes and bulk table/availability operations. The migration for this
sprint has been applied to the current Supabase project.

Before production deployment, address or explicitly accept these limitations:

- Reservation Management UI end-to-end UAT is deferred until the Customer
  Reservation UI is implemented.
- Legacy table metadata compatibility has not been tested against existing
  legacy records.
- Multi-branch registration duplicate prevention is not yet guaranteed by a
  database uniqueness constraint.
- Identify and clean up tables created during manual UAT before production
  deployment.

## Customer Experience Sprint preparation

The café data model supports optional `brand_slug` grouping and ordered,
branch-specific `image_urls`; legacy `image_url` remains available as the
primary-image field. A `NULL` brand slug means the café remains independent.
The upcoming discovery experience must:

- Show one discovery card per brand and default to the nearest matching branch
  when valid user coordinates are available; otherwise use a deterministic
  fallback branch.
- Expand multi-branch cards to show branch options. Selecting another branch
  updates its images, address, rating, distance, and branch-specific
  availability.
- Provide each branch's own swipeable image carousel, navigation arrows, and
  pagination indicators. Reset the carousel when switching branches.
- Navigate single-branch cafés directly to their detail page.
- Never display unknown availability as zero available tables.

Migration and dataset preparation are kept separate from frontend work:
the ordered scripts are `database/migrations/009_cafe_brand_and_images.sql`,
`database/seeds/002_every_half_branches.sql`, and
`database/seeds/003_assign_every_half_partner_branches.sql`. The migration and
seeds have been applied to the live database. Review the initial checks in
`database/preflight/009_cafe_brand_and_images.sql`; after the SQL Editor
execution issue, use `database/preflight/009_recovery_check.sql` to inspect
current state and `database/preflight/009_final_verification.sql` for final
read-only assertions.

Execution history: the first consolidated SQL attempt failed with
`42P01: relation "_every_half_cafe_snapshot" does not exist` during its final
assertions. The recovery check then confirmed that the intended migration,
branch records, image metadata, and partner assignments were applied, and the
separate final read-only verification passed. The replacement atomic `DO`
script prepared during troubleshooting was **not** executed and is not retained
as an execution path. The initial database preflight passed all 13 checks.
Partner Dashboard regression UAT subsequently passed all six reported
scenarios, including management of all three approved branches by the existing
Every Half account.

The branch names and coordinates in the seed use the supplied
[Phạm Ngọc Thạch Google Maps listing](https://share.google/mJLzr2n4XAxH5mve9)
and [Thảo Điền Google Maps listing](https://share.google/3T6yuHxn7wnPlujxk).
The addresses and daily hours (07:00–21:30) were supplied from the
[official Every Half locations page](https://www.everyhalf.vn/location), and
the [official site](https://everyhalf.vn) confirms the brand. `opening_hours`
uses a JSON object keyed by lowercase English weekday names, with 24-hour
`HH:MM-HH:MM` values. Ratings, review counts, Google Place IDs, amenities, and
availability remain unset. The seven source photos have WebP file signatures
despite `.jpg` names; MIME-correct `.webp` copies are used by the seed, and the
original files are left untouched.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
