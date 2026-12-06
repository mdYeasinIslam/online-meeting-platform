# Phase 7.3 — Safe production preparation

Date: 2026-12-01. Scope: the actual frontend and backend workspace. No deployment,
commit, push, credential rotation, database migration or authentication migration.

## Executive decision

Retain Passport, email/password authentication and the existing Mongo-backed Express
sessions. Retain the current meeting UI, authorization and local recognition system.
This phase improves the source/build baseline; it does not certify the owner-managed
Render configuration or authorize production distribution of participant templates.

The owner confirms that production variables have already been configured on Render.
No Render management connection was available in this task. Local `.env` values and
previously generated local builds are not evidence of Render's current settings.

## Baseline and preserved work

Both application repositories initially had no tracked modifications. The frontend's
untracked `vide-conference.zip` and backend's untracked `video-coference-server.zip`
were already present and were left alone. No ZIP was generated or returned.
SHA-256 baselines were recorded before edits for tracked files, environment files
and the frontend's private dataset artifacts. No application file under either
repository's `src/` or any environment file is changed by this phase.

Active server: `src/updated/serverCopy.ts` → `src/updated/AppCopy.ts`.
Active frontend authentication: `src/app/auth/page.tsx` → `EmailPasswordPageCopy`.
The meeting still uses the Phase 6.2/6.3 copied components and camera-only reflection.
`PHRASE-TRAINING-V3.md` and the Phase 7.1/7.2A findings were reviewed. Those audit
reports were conversational findings, not separate report files found in the repos.
Older `SESSION-HANDOFF.md` statements about routes, models and dependencies are
historical and do not supersede the current code or later phase reports.

Baseline executed here:

- Frontend node suite: 160 passed, one stale return-path assertion failed.
  An initial sandbox-limited invocation also failed child-process checks; the
  unrestricted isolated rerun established the meaningful 160/161 baseline.
- Backend suite: four passed, two test files failed to import nonexistent `createApp`.
- Frontend and backend TypeScript and production builds passed before changes.
- Backend lint passed. Frontend full lint had two existing `no-console` errors in
  `phrase-pilot/train.mts` and one hook dependency warning in `RoomIdSync.tsx`.
- npm advisory baseline: frontend 20 affected package entries (two critical),
  backend 18 (two critical). Package counts are not unique exploit counts or proof
  that every advisory condition is reachable in this application.

## Safe changes

### API build configuration

`next.config.ts` now rejects a production build without an explicit
`NEXT_PUBLIC_API_BASE_URL`, or with HTTP, loopback, credentials, query strings or
fragments. Errors do not echo supplied values. Next embeds public environment values
at build time; changing only a running frontend's environment does not replace an
already-built client API URL. The frontend hosting build must receive the configured public HTTPS API URL before
compilation, whether hosted on Render or another existing provider.

The production check exempts Next's `typegen` CLI, which loads the production config
phase without creating a deployable application. Development behavior and the API
client's existing fallback remain unchanged. No real environment file was edited.

### Image optimizer

The arbitrary HTTPS wildcard and localhost remote optimizer rule were replaced by
`images.unsplash.com` and `lh3.googleusercontent.com`, over HTTPS. The existing
Unsplash landing/demo URLs remain supported. Google standard profile-image host is
allowed, although the current public user DTO has no avatar field and the active UI
uses initials. Actual Next `<Image>` instances use local logo/404 assets; those are
unaffected. No arbitrary user-uploaded image URL feature was found.

Tests use Next's own host matcher for allowed and rejected URLs. This is an optimizer
allowlist, not a claim to restrict ordinary HTML `<img>` requests or Google OAuth.

### Test wiring

- Frontend foundation test now expects the existing safe `/` fallback, retaining all
  meeting-path and open-redirect rejection checks.
- Backend foundation, termination and browser-test server import the actual active
  `createAppCopy` factory, instead of a nonexistent legacy export.
- Foundation fixtures use the actual 20-person configured default; the explicit
  seven-person service capacity/reconnect test remains seven-person.
- Token tests first assert rejection before admission, then request host approval.
- Body spoofing is verified by decoded/signed token identity, name and lack of admin
  privileges. The current route ignores these body fields; it does not reject them.
- Cross-origin GET testing checks the absent CORS allow-origin header plus denied
  authentication. Mutation Origin/CSRF rejection remains explicitly tested.
- Shutdown races use an approved participant; public metadata is not expected to
  disclose host-specific retry privileges.
- New real-browser coverage exercises the existing registration, AuthProvider refresh,
  logout, login and meeting return with the same persisted user identity.

No application authentication, admission or token endpoint was changed to satisfy
these tests. No assertions were skipped to hide active behavior.

## Dependencies and security scope

Frontend Next.js: **16.1.3 → 16.4.6**, within major 16. The installed version was
covered by newer advisories extending past the 16.1 patch line. The update also
refreshes its affected runtime dependencies. React/React DOM remain 19.2.3;
LiveKit client/components, MediaPipe and TensorFlow.js versions remain unchanged.
Axios resolves 1.13.2 → 1.21.1 inside its existing range. Remaining advisory-affected
transitive packages were updated through npm within compatible parent constraints.

The optional matching ESLint preset update was rolled back after it introduced new
lint failures in untouched meeting/recognition code. `eslint-config-next` remains
16.1.3. Its already-existing React Hooks plugin is pinned to baseline 7.0.1 with a
scoped npm override, preventing a transitive update from enabling additional rules.
No lint rules were disabled and no application code was rewritten for the toolchain.
The original full-lint findings remain a separate cleanup item.

Backend package.json ranges are unchanged. Targeted lockfile resolutions include:

| Dependency | Before | After |
|---|---|---|
| mongoose | 9.10.1 | 9.13.1 |
| zod | 4.6.5 | 4.6.7 |
| body-parser | 2.2.2 | 2.4.0 |
| proxy-addr | 2.0.7 | 2.0.8 |
| path-to-regexp | 8.3.0 | 8.4.2 |
| qs | 6.14.1 | 6.17.1 |
| typescript-eslint | 8.70.0 | 8.74.0 |

Passport remains 0.7.0, Google strategy 2.0.0, Express 5.2.1, express-session 1.19.0,
and connect-mongo 6.0.0. No replacement auth dependency or new technology was added.
Transitive changes and integrity hashes are reviewable in the two lockfiles.

Primary advisory examples:

- [Next.js image optimizer SVG rejection bypass](https://github.com/vercel/next.js/security/advisories/GHSA-7qx7-33qx-rqx2)
- [proxy-addr IPv4-mapped IPv6 trust issue](https://github.com/jshttp/proxy-addr/security/advisories/GHSA-jqcg-44mw-7w3h)
- [body-parser compressed-body denial of service](https://github.com/expressjs/body-parser/security/advisories/GHSA-27r3-jxmh-p828)

Final npm advisory checks: **zero known advisories in both installed dependency trees**, including development dependencies. A clean npm audit is time-specific and does
not prove absence of all security vulnerabilities or validate deployment settings.

## Authentication and deployment compatibility

Passport strategy, subject-based account lookup, verified email checks, refusal to
automatically link colliding emails, password hashing, user schema, session
regeneration, cookies, CSRF/Origin middleware, AuthProvider and server authorization
are byte-for-byte unchanged. Existing MongoDB user IDs and Google IDs were not read,
migrated or rewritten. No NextAuth, GIS or application access-JWT system was added.
LiveKit's independent room-token JWT mechanism is preserved.

The built active backend was started in production mode with temporary MongoDB and
explicit dummy configuration, outside the application directory so dotenv could not
load the owner's `.env`. Verified health, enabled Google provider, state-bearing
Google redirect and configured callback URI derivation, Secure/HttpOnly/SameSite=None
cookie issuance behind an HTTPS proxy header, allowed CORS, and rejected foreign
Origin mutation. No Google credentials were exchanged and no real OAuth sign-in was
performed. This proves the source configuration path, not Render's actual values.

Required existing configuration names:

- Frontend build: `NEXT_PUBLIC_API_BASE_URL`.
- Backend: `NODE_ENV`, `PORT`, `MONGODB_URI`, `SESSION_SECRET`, `FRONTEND_URL`,
  `API_PUBLIC_URL`, `COOKIE_SAME_SITE`, `TRUST_PROXY_HOPS`.
- Google: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- Media: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`.

Google callback remains `${API_PUBLIC_URL}/api/auth/google/callback`. Production
origins must be HTTPS, LiveKit WSS; MongoDB credentials/connectivity remain backend-only.
For cross-site frontend/API hosting, verify the current cookie arrangement with real
browsers; SameSite=None/Secure does not override browser third-party-cookie blocking.

## Intentionally unchanged / owner verification

1. **Proxy trust:** active server still hardcodes one trusted hop even though config
   parses `TRUST_PROXY_HOPS`. Do not guess Render's topology. Owner must verify the
   actual proxy chain, direct-access paths, forwarded protocol/client IP behavior and
   desired hop count before a separate narrowly tested correction. Cookie issuance
   was checked for the existing one-hop behavior; topology was not established.
2. **CORS:** configured frontend plus the existing localhost/LAN entries remain.
   Owner must confirm whether production needs those extra origins. They should be
   removed from production if unnecessary, in a separately verified change. Mutation
   Origin checks still require the configured frontend. Do not treat CORS as general
   server authentication or assume every untrusted GET returns HTTP 403.
3. **Historical credential:** one historical `.env` revision contains a credential-
   shaped MongoDB URI. The current `.env` is untracked; no credential was printed.
   Changing Render variables does not prove the historical database credential was
   revoked. Owner checklist: determine whether it remains active; if so rotate/revoke
   through the provider, update all authorized services, review access logs and DB
   network permissions, review copies/forks/archives, and coordinate any later history
   cleanup. No history rewrite, rotation or live DB action occurred in this phase.
4. **Full frontend lint:** the two pre-existing console errors in the legacy training
   script and the existing hook warning are not fixed by altering recognition or
   unrelated meeting source. Changed-file lint is checked separately.
5. **Google login navigation race / client guard:** the earlier observed competing
   OAuth/router navigation and frontend guard behavior remain unchanged under strict
   auth preservation. Server-side checks remain authoritative. A real OAuth smoke test
   is required before deployment; no authentication rewrite is justified here.

## Verification executed in this phase

| Check | Actual result |
|---|---|
| Frontend full node suite | **163/163 passed**, zero skipped; includes static model, phrase preprocessing/parity, private model integrity, loading/privacy, research and lifecycle tests |
| Latest API/image configuration cases | Passed, including trailing-dot localhost and nonstandard image-port rejection |
| Backend full suite after dependency updates | **20/20 passed**, zero skipped, temporary MongoDB only |
| Frontend TypeScript | Passed after preserving `next typegen` compatibility |
| Backend TypeScript / lint / build | All passed |
| Changed frontend files ESLint | Passed |
| Full frontend ESLint | Same baseline **two errors / one warning**; no new findings retained |
| Frontend production build | Passed with explicit controlled `https://api.example.test/api`; this is a local test artifact, not a deployable production configuration |
| Actual build with loopback API URL | Correctly failed with the new configuration error |
| Built backend startup | Passed in isolated production-mode smoke test with dummy OAuth configuration |
| Browser email/session test | **1 passed**, 13.9 seconds including service startup |
| Browser camera orientation | **1 passed**, 23 stage checks, 46.7 seconds including startup |
| Existing meeting-phrase browser suite | Initial combined run: **2 passed / 1 failed**; automatic loading/retry/repeated captions and actual MediaPipe startup passed |
| Guest/history focused rerun | **1 passed**, 1.1 minutes, stable configuration |
| Production pages and privacy probes | Passed; details below |
| Git whitespace checks | Passed in both application repositories |

The initial guest browser failure occurred after an image-config edit caused the
active test dev server to restart. The affected test was rerun with no concurrent
configuration edits and passed. The failed attempt is retained in the report; this
is not described as a single clean three-test run. Synthetic local and remote
orientation passed before that edit, which only added explicit image ports and
trailing-dot loopback rejection.

Browser orientation covered pre-join, both participants, camera off/on, responsive
grids, fullscreen, sign-mode startup, refresh and leave/rejoin, while verifying raw
source pixels remained unchanged. Guest tests covered automatic local model loading,
actual captions from deterministic recording replay, camera cancellation, stored
Message/Sign Message history, refresh/rejoin and independent guest admission.

Two synthetic no-hand MediaPipe startup observations measured model loading at about
702 ms, and first detector results at about 3.36 seconds cold / 2.29 seconds warm.
These are two local observations, not a production benchmark, hand detection latency
or physical sign-completion latency. The model timing is cached during warm startup.

Browser camera checks are synthetic, including local and remote LiveKit rendering,
not physical webcam/signing validation. Caption replay is regression evidence using
existing private recordings, not a fresh independent held-out signer evaluation or
new recognition accuracy result. No model training or new research metrics occurred.
Audio/video provider connectivity in synthetic tests is not a physical microphone,
network-interruption or production-capacity certification.

## Recognition integrity and privacy

The current geometry + DTW model remains `phrase-v4-geometry-dtw-full109-v1`, with
109 templates and the existing geometry representation. This is separate from the
preserved static alphabet and five-class neural phrase model contracts. No shape,
preprocessing, handedness, thresholds, MediaPipe input, camera track, outgoing media,
models, datasets or experiment results were changed.

Normal `npm run dev` continues to enable the private model only on protected loopback.
Production access must remain blocked even with enabling flags. No participant-derived
model was copied to public assets, bundled deliberately, published or deployed.
The built production server returned **200** for `/phrase-demo`,
`/research/data-collection` and `/sign-demo`; private model body/manifest, private
vendor asset and direct private-file URLs returned **404**, even with local enabling
flags supplied to `next start`. The local logo optimizer returned **200** and an
unapproved remote image returned **400**. All **18** route and root trace manifests had zero
private dataset/private-file entries. A representative private recording identifier
and distinctive feature row were absent from public/static files. This sampled scan
is not a claim to detect every possible research-data leak.

Static production JavaScript contained the controlled HTTPS test API URL and did
not contain the localhost development API URL. No Render configuration was queried.
Rebuild through the owner's frontend hosting configuration before any approved
release; do not deploy this local placeholder-URL verification artifact.

Final SHA-256 comparison preserved **302 frontend source/research/public/dataset
files** and **27 backend source files**, with zero protected changes. All four
baseline environment/example files are unchanged. All temporary verification services
were stopped. Private model templates and earlier experiment reports are unchanged.

The system remains limited-vocabulary phrase recognition, not unrestricted Bangla
Sign Language sentence translation. Prior limited unknown coverage, exploratory/replay
limitations and independent-signer evaluation limitations remain valid.

## Exact file scope

Frontend:

- new `AGENTS.md` (automatically generated by the updated Next development server; its installed-docs instructions were read)
- `next.config.ts`
- `package.json`, `package-lock.json`
- `tests/foundation.test.mjs`
- new `tests/production-configuration.test.mjs`
- new `e2e/auth-session.spec.ts`
- new `playwright.auth.config.ts`
- new `PHASE-7.3-PRODUCTION-PREPARATION.md`
- appended `PHRASE-TRAINING-V3.md`

Backend:

- `package-lock.json`
- `tests/foundation.test.ts`
- `tests/termination.test.ts`
- `tests/e2e-server.ts`

## Rollback and next phase

Rollback only this phase's listed configuration, dependency, test and documentation
changes. Preserve any subsequent owner edits. Review selected baseline file copies
in `/tmp/phase73-rollback/` while this environment remains available, or use the
pre-task repository revisions recorded in its manifest. Remove only this phase's
new files if rolling back them. Restore each old lockfile together with its matching
package.json and run `npm ci` in the corresponding repository. Rolling back Next
also reintroduces its known advisories; use only as an emergency development fallback.
Do not reset/clean repositories, delete existing ZIPs, restore environment files,
change user data or rewrite history. No DB migration rollback is necessary.

Next phase: owner-led HTTPS staging/Render verification with the configured build URL,
real Google OAuth, existing/new email accounts, session persistence/logout, host and
guest approval/rejoin, LiveKit and both histories. Confirm proxy/CORS/cookie behavior
and historical-credential revocation. Address existing full-lint issues separately.
Production sign-model distribution requires separate consent review and explicit
approval; it must not be enabled simply to make deployment tests pass.

**Release recommendation:** not a full production GO. Source preparation can be
reviewed; production configuration and OAuth verification remain external, and the
private phrase model's production distribution is intentionally still blocked.
