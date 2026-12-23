# SoCal Supabase development

The `supabase/` directory contains the active backend source. The Express server in `server/` is deprecated. Use Node.js 22 or newer and Docker Desktop with the WSL 2 backend on Windows.

## Local setup

From the repository root:

```powershell
npm ci
npx supabase --version
npx supabase config validate
```

Create a Google OAuth web application for local development in Google Cloud. Enable Google Calendar API, configure its consent screen and add the test Google accounts. Add `http://localhost:54321/auth/v1/callback` to its authorized redirect URIs. Use the same local OAuth client ID and secret for Supabase Auth and the Edge Functions.

Copy `supabase/.env.example` to the ignored `supabase/.env` and fill in the local credentials. Also copy it to `supabase/functions/.env`, so the Edge Runtime can exchange Google refresh tokens. Set `GOOGLE_PLACES_API_KEY` in the function environment using a server key for an existing Google project with Places API (Legacy) enabled. Keep both server secrets out of the Expo environment.

```powershell
npx supabase start
npx supabase status
npx supabase functions serve
```

The API is at `http://localhost:54321`, Studio at `http://localhost:54323`, and Edge Functions at `http://localhost:54321/functions/v1/<name>`. The local stack reloads function changes automatically.

The five existing callable functions were downloaded from the hosted project. `places-autocomplete`, `places-details`, and `delete-account` replace the remaining Express callers. The deployed `google` slug only exports a helper and has no HTTP handler. Its code is shared through `_shared/google.ts`; it is disabled in local function configuration.

Deploy the three new functions to hosted Supabase before releasing a client that invokes them. Confirm `GOOGLE_PLACES_API_KEY` is configured remotely. Account deletion derives the identity from the verified caller JWT and deletes that Auth user, which cascades to active profile, preference and credential rows. Google Calendar itself is unaffected.

Create `client/.env.local` with the local URL and the local publishable or anon key from `npx supabase status`:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=http://localhost:54321
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Expo's existing hosted `.env` can remain in place. `.env.local` overrides it for your local development environment. Restart Metro after changing the environment. In `client/`, run `npm ci` and `npm run web -- --localhost --port 8081`, then open `http://localhost:8081/`. The auth config also allows the local preview on port 8001 and exported `/SoCal/` routes. The provider callback is `http://localhost:54321/auth/v1/callback`.

Run `npx supabase stop` when you finish developing to release container memory. The database and downloaded images are retained for the next start.

## Hosted project and deployment

Authenticate with `npx supabase login`, select the correct project with `npx supabase projects list`, then link it with `npx supabase link --project-ref <project-ref>`. CLI state is ignored by Git. To inspect deployed functions use `npx supabase functions list` and `npx supabase functions download --use-api`. Review downloaded files before replacing local changes.

Use `npx supabase migration list --remote` to inspect hosted migration history. Use a schema-only dump (`npx supabase db dump --remote --schema public --file <path>`) to inspect the baseline without exporting rows. Review custom auth triggers and policies separately. `db pull --remote` can update the hosted migration history; review the proposed baseline and its target first. Local `npx supabase db reset` rebuilds the local database from checked-in migrations and synthetic seeds.

After review and verification, deploy a selected Edge Function with `npx supabase functions deploy <name> --remote=<project-ref>`. Keep the previous deployed source for rollback. Keep remote secrets managed by Supabase and use `npx supabase secrets list` to inspect names. Production database migrations and Auth configuration changes need their own review because they affect active users.

## Authentication and verification

Supabase Auth sessions are independent across devices. Google Calendar credentials are currently shared per Supabase user. Normal app logout uses `scope: 'local'`. To test the reported issue:

1. Sign into the same test Google account in two independent browser profiles.
2. Confirm each profile loads its preferences, calendar list and events.
3. Refresh both Supabase sessions, reload both pages and request calendar data again.
4. Log out in the first profile. Refresh the second and confirm it remains signed in and can fetch calendar data.
5. Repeat using two tabs of one browser profile to catch storage and refresh coordination problems.

Use a disposable Google Calendar to verify share, unshare, and unsubscribe. Check that unauthorized function calls fail and credentials cannot be read directly by client users. Use synthetic local data, and never log access or refresh tokens.

Run the client regression tests with `node --test tests/startup.test.cjs` from `client/`.

Run the local Supabase integration tests from the repository root after starting the stack. These tests create synthetic accounts and exercise session refresh, local logout, RLS and invalid function requests without needing Google credentials. They are also run in CI with placeholder OAuth settings.

```powershell
$localStatus = npx supabase status --output-format json | ConvertFrom-Json
$env:SOCAL_LOCAL_SUPABASE_KEY = $localStatus.PUBLISHABLE_KEY
$env:SOCAL_LOCAL_SUPABASE_ADMIN_KEY = $localStatus.SECRET_KEY
node --test supabase/tests/local-auth.test.mjs
```

To also make two real Google Places requests, configure `GOOGLE_PLACES_API_KEY` locally, set `$env:SOCAL_TEST_LIVE_PLACES = '1'`, and run the test command again. The default CI run uses mocked Places responses and does not need a Google API key. Account deletion tests use synthetic accounts only.

The initial SQL migration is the schema-only snapshot from the hosted project, whose migration history was empty. A second migration contains the cross-schema Auth trigger. The production schema already contains these objects; record the baseline versions as applied only after reviewing parity and before attempting the first remote migration push. Never run `db reset --remote` on the production project.

### Initial migration verification

- The remote inventory contained five callable Edge Functions and the helper-only `google` slug. All had JWT verification enabled. The missing unshare source was recovered through the CLI. Both the legacy and JSON key forms worked in local integration checks, so the imported handlers retain their existing key contracts.
- The local migrations rebuilt the public schema and the hosted user-creation trigger. The production migration history was left untouched.
- Two independent local browser origins (`localhost:8081` and `127.0.0.1:8081`) successfully signed in with the same Google account, loaded calendars and events after reload, and retained the second session after the first logged out. Automated tests also refreshed both independent Supabase sessions and confirmed local logout invalidated only the first refresh token.
- The reported sign-in-triggered logout could not be reproduced in the local configuration. Hosted Auth session limits should be checked separately if the behavior persists. The shared Google credential is still stored per user, and repeated logins did not break calendar access in the tested account.
- The live share, unshare and unsubscribe mutations require a disposable calendar and a second authorized test account. The automated suite covers their authentication and request validation paths.
