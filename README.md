# Lets-Talk — client

Next.js UI, browser-side Bangla sign recognition, and communication with the separate Express API. Express owns application APIs, database models, sessions, OAuth callbacks and LiveKit secrets. Next has guarded local-only recognition artifact/vendor routes. Supabase is no longer used.

## Local setup

Use Node.js 22.16 or later and npm. In this folder:

```bash
npm ci
npm run dev
```

For local testing, set `NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api` in your existing `.env.local`; the current code fallback is a hosted API, so do not rely on it for local persistence tests. Start the server from `../online-meeting-platform-server` as described in its README. The browser app runs at `http://localhost:3000`. Use **localhost consistently**, rather than mixing localhost and 127.0.0.1, for cookies and exact CORS origins.

The only client application setting is:

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api
```

Add it to your existing `.env.local` if needed. `.env.example` contains placeholders. Existing real env files were preserved; obsolete Supabase settings are unused. Public Next.js variables are embedded during build: set the production API URL before `npm run build`. Server secrets must never be put here.

## What is implemented

- `/auth`: registration, email/password login, and optional Google sign-in through Express.
- `/dashboard`: authenticated meeting creation and paginated hosted-meeting list.
- `/meeting/[roomId]`: public invite metadata, host-approved authenticated/guest admission, explicit pre-join choices and LiveKit audio/video with the persisted meeting capacity (currently default 20), live participant tiles, persisted host badges, mute/camera controls, invite copy, and clean leave/rejoin.
- `/sign-demo`: independent opt-in webcam demo for the existing static alphabet classifier.
- Safe invitation return paths survive switching between login/register and server-managed Google OAuth.
- Shared API client sends cookies and fetches a session CSRF token before mutations. Session credentials are never kept in localStorage.
- The active meeting restores separate typed-message/sign-caption histories from Express/MongoDB, deduplicates canonical events, and bounds the browser conversation view to 500 events. The independent legacy caption feed retains its 200-entry bound. Caption timestamps are Unix epoch milliseconds.

Route guards provide navigation only. The Express API separately authenticates and authorizes sensitive operations.

## ML preservation and integration boundary

`public/model/model.json`, shard weights, and `labels.json` are unchanged. The original component is archived at `docs/legacy/LiveHandTracking.tsx.txt`; the old module paths re-export the new implementation for compatibility.

`src/@modules/sign-recognition` contains:

- `types.ts`: replaceable engine contract, left/right hand frames and optional pose.
- `normalization.ts`: preserved wrist-centering and maximum-absolute-value scaling.
- `static-engine.ts`: the existing 63-feature, first-hand, 36-class TensorFlow.js MLP.
- `stabilizer.ts`: configurable confidence threshold, sliding-window majority, duplicate suppression, cooldown, no-hand reset and unknown handling.
- `components/StaticSignDemo.tsx`: camera start/stop, errors, tracking canvas, corrected confidence percentages and accepted text display.

**This is isolated static alphabet recognition, not continuous word or sentence recognition.** MediaPipe requires network access to its pinned CDN resources and camera permission. No video frames are sent to Express for inference.

The future temporal engine may keep a feature buffer, use pose/both hands, detect sign boundaries and assemble glosses/sentences internally. It should emit accepted text through the same boundary. When integrating recognition with LiveKit, reuse the local video track instead of opening a second camera stream.

## Day-2 conferencing and integration boundary

Joining fetches fresh room-scoped credentials from Express and creates one LiveKit Room for that join attempt. The SDK owns WebRTC and reconnection. Official React hooks/components render participants and media. Devices are requested only after Join; either device may fail independently. Unmount, navigation and Leave disconnect the room and stop tracks. Each participant needs a different authenticated account: joining the same account twice replaces its earlier LiveKit connection.

Use HTTPS or localhost for browser camera/microphone access. For tests on another device, a localhost invite points to that device itself; use a reachable HTTPS frontend and the corresponding configured API/CORS origin.

Day-3 connects the existing sign engine to the same local camera. Enable **Start sign recognition**, hold a supported static alphabet steady, inspect the local recognized draft, then use **Send caption** to share it. Backspace removes a whole token; Clear edits locally. Recognition is opt-in. Camera off pauses it; camera/connection recovery resumes it while enabled. Stop does not turn off the meeting camera.

Confirmed captions use versioned, validated LiveKit reliable data. Attribution comes from the authenticated sender, with bounded history, deduplication and rate limits. The active meeting persists accepted text through Express before publishing its LiveKit notification, and approved participants can restore active-meeting history. Speech recognition and unrestricted sign translation are not implemented. The baseline weight loader now strictly assigns the preserved Keras weights rather than ignoring their name-prefix mismatch.

See [Day-3 research notes](docs/DAY-3-RESEARCH.md) for actual model details, protocol limits, privacy, stabilization and future temporal integration. See [Day-3 delivery report](docs/DAY-3-DELIVERY.md) for verification and the manual two-browser test.

## Verification commands

```bash
npm run typecheck
npm run lint
npm test
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api npm run build
npm run test:e2e
```

The browser command runs the existing and dashboard-join groups in separate temporary fixture processes, keeping their combined registrations within the unchanged authentication rate limit. The browser test requires the server's dev dependencies and free ports 3000/5000. It starts a temporary MongoDB database and test Express process; the default suite never uses the real server `.env`. It uses `/usr/bin/google-chrome` if present, otherwise install Playwright Chromium with `npx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.

MongoDB tests use `/usr/bin/mongod` if present, otherwise mongodb-memory-server downloads a test binary. Override with `MONGOMS_SYSTEM_BINARY` if needed. `npm test` uses Node's experimental TypeScript stripping on Node 22.16.

For production output locally:

```bash
npm run build
npm start
```

See [Day-1 delivery report](docs/DAY-1-DELIVERY.md) for the audit, exact changed files, verified results, dependency advisories and Day-2 work.

For the opt-in real LiveKit suite, build with the isolated local API URL (this does not edit your real environment files):

```bash
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api npm run build
DAY2_LIVEKIT=1 npm run test:e2e
```

This reads only the LiveKit configuration from the server environment, still uses an isolated MongoDB database, creates temporary LiveKit rooms, and deletes those rooms during shutdown. Chrome uses synthetic camera/microphone devices. It does not verify physical-device quality or human-audible speech. Keep ports 3000/5000 free; the test runner starts both applications.

See [Day-2 delivery report](docs/DAY-2-DELIVERY.md) for the historical conferencing milestone. The Day-3 reports above describe the current caption implementation and manual test procedure.

## Day-3.5 dashboard join

Use **Join meeting** beside the dashboard creation form to paste an invite URL, `/meeting/UUID` path, or raw meeting UUID. The existing authenticated Express API validates the meeting before opening its normal pre-join screen. Links always open within the current app, even when pasted from another hostname. Camera, microphone and LiveKit connect only after the existing pre-join action. See the [Day-3.5 delivery report](docs/DAY-3.5-DELIVERY.md) for changed files, error handling, tests and manual verification.

## Day-4 temporal dataset collection

Sign in and open **Data collection** (`/research/data-collection`). The supplied 12-word vocabulary is provisional and inactive: load a genuinely reviewed manifest before recording. Consent and pseudonymous participant/session IDs are required. The tool records timestamped hand landmarks into a bounded memory queue, with countdown, quality review, accept/discard, counts, and JSON import/export. It stores neither audio nor raw video and uploads no research data. Export before leaving the page.

See [recording/consent protocol](docs/DAY-4-PROTOCOL.md), [raw schema and Day-5 feature proposal](docs/DAY-4-SCHEMA.md), and [Day-4 delivery report](docs/DAY-4-DELIVERY.md). Private dataset files belong under the ignored `dataset/raw/` and `dataset/exports/` directories; no temporal training or inference is added.

```bash
npm run dataset -- vocabulary
npm run dataset -- validate --input dataset/raw --vocabulary dataset/manifests/vocabulary.local.json
npm run dataset -- stats --input dataset/raw --vocabulary dataset/manifests/vocabulary.local.json --seed thesis-day5-1
npm run dataset -- split --input dataset/raw --vocabulary dataset/manifests/vocabulary.local.json --seed thesis-day5-1 --ratios 0.7,0.15,0.15 --output dataset/splits/split.json
```

The reviewed `.local.json` file must be prepared by the researcher; it is not supplied as approved. Without real samples, use the default manifest to report an empty dataset. Split refuses fewer than three participants and keeps all sessions from each participant together.

To test while your development API is already using port 5000, the isolated fixture supports a different port (production configuration is unchanged):

```bash
NEXT_PUBLIC_API_BASE_URL=http://localhost:5001/api npm run build
E2E_API_PORT=5001 DAY4_CAMERA=1 npm run test:e2e
# Include the existing actual LiveKit conferencing/caption regression suite:
E2E_API_PORT=5001 DAY2_LIVEKIT=1 npm run test:e2e
# Restore production output to the configured API after tests:
npm run build
```

`DAY4_CAMERA=1` enables Chrome's synthetic camera for actual MediaPipe collection tests without requiring LiveKit. Synthetic test fixtures are not real signs or research observations. Test groups use separate temporary database/server fixtures to respect the existing authentication rate limit.


## Phase 6.2 local meeting workflow

Start the existing Express backend normally, then use **`npm run dev`** here and open
`http://localhost:3000/dashboard`. Normal development startup now enables the private,
localhost-bound six-phrase mode. Click the existing hand button and wait for Listening;
no JSON file selection is required. Receivers do not load the model. The private model
must already exist at `dataset/exports/phrase-v4/experiment-v1/application-model.private.json`
and pass the pinned integrity/version checks. Missing/invalid models show an error
with Retry; they never silently select the alphabet engine.

Set `PHRASE_LOCAL_MODEL_LOADING=0` to opt out, then restart and refresh. Default private
mode refuses non-loopback binding; opt out before intentional LAN development.
`npm run build` / `npm start` **cannot serve the private model**, even if development
flags are present. Client distribution still needs participant consent and separate
approval. Do not copy templates to `public` or deploy this private artifact.

Returning approved participants still press Join, with their media choices. Signed-in
admission is tied to the authenticated user. Guests recover using the existing signed
HttpOnly server session, or their cryptographically verified private tab proof. Clearing
both loses proof of the guest identity. A different browser session needs host approval.
Turning the camera off, replacing it or reconnecting stops Sign Language Mode; enabling
the camera does not restart recognition. Local pre-join/meeting previews are unmirrored;
recognition input and training hand-slot ordering are unchanged.

Conversation history remains accessible only during the active meeting. The backend
stores text events with server attribution/order and idempotent IDs. LiveKit hints trigger
immediate history sync; a five-second incremental poll recovers missed hints. The view
starts with 100 events, offers earlier pages up to its 500-event bound, and separates
Message from Sign Message. Failed saves keep the typed draft and expose an error; a
failed live notification after a successful save is recovered from history. See the
server README for authorization, retention, indexes and revocation details.

Verification: `npm test`, `npm run typecheck`, targeted `npx eslint <changed files>`,
`npm run build`, and opt-in `npm run test:meeting-phrases` (temporary database/accounts
and the configured LiveKit service). Full findings and remaining recognition limitations
are in `PHRASE-TRAINING-V3.md`, Phase 6.2. The static alphabet and original five-class
phrase demo remain available.
