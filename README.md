# cà phuê

cà phuê is a Vietnamese-language portfolio MVP for finding cafés and trying a
simulated table reservation. The hosted demo catalog has **13 brands, 25 café
branches, and 198 simulated tables**.

Café names and addresses describe real places. Published coordinates come from
the documented catalog sources. Table inventories, availability, and reservations
are simulated. Demo partner accounts and approvals represent neither café owners
nor business partnerships. The discovery and booking screens disclose the
simulation before customers submit a request.

## Workflows

- **Customer** — Browse real café listings, group and switch branches, filter by
  preferences, and sort nearby results by the displayed branch’s distance.
  Sign in to request a simulated reservation, track its status, or cancel when
  allowed.
- **Partner** — Sign in with a demo account, switch among approved branches,
  update table availability, and confirm, check in, or complete simulated
  reservations.
- **Administrator** — Review partner applications. Approved access is scoped to
  each assigned branch.
- **AI search** — An authenticated customer can describe a visit in natural
  language. The optional AI integration interprets the request as structured
  filters. The application checks café and table data separately.

## Architecture

Next.js App Router, React, TypeScript, and Tailwind CSS render the web app.
Supabase Auth and PostgreSQL handle identity and data. Row Level Security and
database functions enforce reservation ownership and approved partner access.
The server-side `/api/search` route verifies the customer session and uses the
OpenAI Responses API when configured.

## Local setup

1. Use Node.js 22 LTS and run `npm ci`.
2. Create a disposable Supabase development project. Review and apply
   `database/migrations/001_*.sql` through `009_*.sql` in numerical order.
   For UI testing, add synthetic café and table records you control. This
   repository ships the schema, while the hosted demo catalog and partner
   provisioning are managed separately.
3. In the project root, create an ignored `.env.local` file with the following
   variable names.

   | Variable | Use |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Development Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project publishable or anon key |
   | `OPENAI_API_KEY` | Optional server-only credential for AI search |
   | `OPENAI_MODEL` | Optional model name. Set both OpenAI variables to enable AI search. |

4. Run `npm run dev` and open <http://localhost:3000>. Standard discovery
   works without OpenAI configuration. Keep service-role credentials and demo
   account passwords outside the app and repository. Live AI requests may incur
   provider charges.

## Validation

```sh
node --experimental-strip-types --test scripts/*.test.mjs
npm run lint
npx --no-install tsc --noEmit --incremental false
npm run build
git diff --check
git diff --cached --check
```

## Data and image attribution

- Coordinate data © OpenStreetMap contributors,
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  See [OpenStreetMap copyright and attribution](https://www.openstreetmap.org/copyright).
- Coordinate data from Overture Maps Foundation Places, contributed by Meta.
  See [Overture attribution](https://docs.overturemaps.org/attribution/) and the
  included [CDLA-Permissive-2.0 license](licenses/CDLA-Permissive-2.0.txt).
- The approved café gallery contains 39 optimized WebP images under
  `public/cafes/demo/`. Branches without an approved image use the existing
  photo fallback. Raw images and prototype location data stay local.

## Vercel deployment checklist

1. Import the reviewed release tree as a Next.js project. Set the project root
   to the directory containing `package.json`, use Node.js 22, and keep the
   install and build commands at `npm ci` and `npm run build`.
2. Set the two public Supabase variables for the intended environment. Add
   the two server-only OpenAI variables only if live AI searches are authorized.
   Keep private data and credentials out of Preview as well as Production.
3. Set the Supabase Auth Site URL and allow only the intended app and approved
   preview redirect URLs. Verify public catalog access and authenticated access
   with the existing policies.
4. Review the deployment file list and build output. On an authorized preview,
   check discovery, photos, the demo notice, and role boundaries before
   promoting the release. Database seeding, account provisioning, and test
   cleanup are separate operations.
