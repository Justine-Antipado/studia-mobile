# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository layout

Monorepo for **Studia**, an AI-assisted learning platform for Occidental Mindoro State University –
Mamburao Campus, with three roles: student, instructor, and a single fixed admin. Each sub-project
has its own `package.json`; there is no root workspace, so run commands from inside the sub-project
directory.

| Directory | What it is | Stack |
|---|---|---|
| `studia-mobile/` | Student + instructor app | Expo SDK 58, Expo Router, React Native 0.88, TypeScript (strict) |
| `studia-admin/` | Admin web dashboard | Vite + React 19, React Router 7, plain JSX |
| `backend/` | Planned PHP REST API | **Skeleton only**: folders contain placeholder READMEs, `index.php` is empty, SQL migrations are documentation and are not executed |
| `docs/` | `api-contract.md` (what the backend must build), `ROUTE-MAP.md`, `UI-BRIEF.md`, `database.md`, `architecture.md` | |

There are no tests in any sub-project yet, and no test runner is configured.

## Commands

### studia-mobile
```bash
npx expo start              # dev server (npm start)
npx expo lint               # ESLint (eslint-config-expo)
npx tsc --noEmit            # typecheck
npx expo install <package>  # ALWAYS use instead of npm install for deps — picks SDK-compatible versions
npx expo-doctor             # diagnose dependency/config problems
```
Run lint and typecheck before declaring a mobile task done. Both are currently clean.

### studia-admin
```bash
npm run dev      # Vite dev server
npm run build    # production build
npm run lint     # oxlint
```

### Environment
- Mobile: `EXPO_PUBLIC_API_URL` (`studia-mobile/.env.example`)
- Admin: `VITE_API_URL` (`studia-admin/.env.example`)
- Backend: `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS` (`backend/.env.example`)

## Key point: mobile talks to the real Supabase backend (no mock layer)

The mobile mock layer (`core/data/mock`, `mock-auth-service`, `EXPO_PUBLIC_DATA_SOURCE`) was removed.
Every repository in `features/<feature>/data/*-repository.ts` is an interface plus its `*-remote.ts`
Supabase implementation. `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` and
`EXPO_PUBLIC_API_URL` must be set (`.env.local` for dev, `eas.json` for builds).

- **Mobile auth**: `features/auth/data/auth-service.ts` delegates to `remote-auth-service.ts`
  (Supabase Auth + `studia-api`). Accounts live in the database; there are no seed logins.
- **Mobile session**: `src/core/data/storage/session-store.ts` is a tiny `useSyncExternalStore`
  store (`setUser`, `useUser`). Ending a session goes through `core/logic/sign-out.ts`, which also
  purges the caches.
- **AI features** run in `studia-api` (`api/ai/chat|quiz|summarize`; the provider key stays on the
  server). The AI tab has a class dropdown. With a class selected the server checks the caller teaches
  or is enrolled in it, then answers from that class's lessons only (`src/lib/class-lessons.ts`,
  `lesson-context.ts`) — keep that mode narrow and never mix classes. With no class it is a general
  study chat with no lesson access. A PDF or image can be attached (uploaded to
  `submissions/<uid>/ai/`, checked in `chat-attachment.ts`). The AI quiz (`api/ai/quiz`) needs a
  `classId` the caller teaches and writes questions only from that class's lessons (same loader);
  the app sends optional `materialIds` (lessons the instructor picked, still filtered by `class_id`)
  instead of a free-text topic; the legacy `topic` field can only narrow, never widen. The AI screen
  is the same `QuizForm` as Create Quiz (`source="ai"` + a `generator` panel): it can post to several
  classes (`classIds`, the caller must teach every one) and the lessons come only from those classes.
- **Admin** (`studia-admin`) is on the real database too, no mock. `src/core/data/api.js` is the only
  module UI code may call. Sign-in goes through `remoteAuth.js` (Supabase Auth + `studia-api`); every
  other page calls the `admin_*` SECURITY DEFINER functions of migration 025 through `remoteAdmin.js`
  with the admin's own session (each function checks `private.is_admin()` and audit-logs writes).
  Campus announcements are `remoteCampus.js`. Maintenance/AI/legal/email settings are the `settings`
  table. Campus announcements fan out to `notifications`, which the `send-push` Edge Function
  (deployed, wired via Vault secrets `push_function_url` + `push_webhook_secret`) forwards to phones.
  There is no register route and no hard-coded admin login.
- **Legal text** (admin Settings → Legal) reaches the phone through the public `app_status()` function
  (migration 027), read by `core/logic/app-status.ts` (launch, foreground, every 5 min) and shown by
  `explore-screen.tsx` and `account-info-screens.tsx`.
  **Maintenance mode and the required-update rule were removed** (migration 040): the admin's
  Settings → System tab, `core/logic/maintenance.ts`, `use-gate.ts` and `gate-views.tsx` (`AppGate`,
  `RouteFeatureGate`, `FeatureGate`) are all gone. It was client-side only, so a modified client could
  ignore it. `app_status()` still returns inert `maintenance` and `update` objects so app builds from
  before the removal read "nothing is blocked" instead of crashing; drop them once those are retired.
  `settings.system` survives for `storage_quota_mb` (the admin storage alert) and has no UI.

- **Live updates** (migration 048): triggers bump per-user rows in `data_signals`; the phone
  (`core/logic/live-updates.ts` → `queryCache.revalidateAll()`) and the admin (`Layout` →
  `core/state/liveChanges.js` → every `useAsync`) refetch in place. **A new table that a screen shows
  needs a branch in `private.trg_signal()` and a trigger**, and a read must never write something
  that signals its own reader (refresh loop).

`docs/api-contract.md` maps every repository method to the endpoint the backend has to build, and
lists what the server must enforce itself (it must never trust client-side validation). When
changing auth behavior or data shapes, keep `docs/api-contract.md` and the migrations consistent.

## Mobile architecture (`studia-mobile/src`)

- `app/` — Expo Router routes only. Route files are one-line re-exports
  (`export { default } from "@/features/student/screens/home-screen"`); put real screen code in
  `features/`, never in `app/`.
  - Root `_layout.tsx`: loads Poppins fonts, holds the splash screen, mounts the app-wide
    `ErrorBoundary` and `ToastProvider`, and defines a header-less `Stack`.
  - Flow: `index` (welcome) → `explore` (role choice) → `auth?role=…` → `student/*` or
    `instructor/*`.
  - **Each role group is an outer `Stack` whose first screen is a `(tabs)` group**
    (`app/<role>/_layout.tsx` + `app/<role>/(tabs)/_layout.tsx`). Sub pages are Stack screens
    pushed over the tab bar, registered in that layout's `SUBPAGE_ROUTES` or `MODAL_ROUTES`.
    `(tabs)` adds no URL segment, so `/student/home` and `/student/course-detail` are both
    unchanged. See `docs/ROUTE-MAP.md` for the full map and why it is not one Tabs navigator.
- `features/<name>/` — feature modules (`auth`, `onboarding`, `student`, `instructor`,
  `shared-screens`), each with `screens/ components/ data/ logic/ hooks/ types/` and an `index.ts`.
- `core/` — cross-feature infrastructure: `types/` (`role.ts`, `content.ts`), `data/` (`cache/`,
  `repository/` generic `useQuery`/`useMutation`, `errors/` `AppError`, `storage/`), `config/transitions.ts`, `logic/` (route-param validation, role guard, error sink,
  sign-out).
- `shared/` — role-agnostic UI kit (`components/ui`, imported from its barrel), `constants/`
  (`studia-colors.ts` as `C`/`TONES`/`OVERLAY`, `tokens.ts` for spacing/radius/type/shadow/touch
  targets), `hooks/`, `utils/`.
- Path aliases: `@/*` → `src/*`, `@/assets/*` → `assets/*`.

### Conventions that are easy to break

- Colors, spacing, radius, type and shadow come from `shared/constants`; never hard-code a hex or a
  magic number in a screen.
- `AppImage` is the only remote-image renderer, `Icon` the only icon entry point, `AppList` the only
  list. Do not import `expo-image`, RN `Image`, `@expo/vector-icons` or `FlatList` in a screen.
- Lists pass a `useCallback`-wrapped `renderRow` to `AppList`; inline functions or style objects in
  a list defeat the memoized rows.
- Every screen renders inside `Screen`, which supplies the header, the offline banner, keyboard
  safety, the safe-area bottom inset and an `ErrorBoundary`.
- Route params are validated in `core/logic/route-params.ts` before use. Never trust a param.
- Writes go through `useMutation`, which refuses to run while offline and never auto-retries; reads
  go through `useQuery`, which retries only retryable errors.

## Admin architecture (`studia-admin/src`)

Same feature-based layout: `features/{auth,dashboard,users,settings}/` with `pages/`, `components/`,
etc. `App.jsx` wraps all routes except `/login` in `ProtectedRoute` (backed by
`features/auth/context/AuthContext.jsx`) plus the shared `Layout`. Shared UI primitives live in
`shared/components/ui.jsx`; theme tokens in `src/theme.js`.

## Backend conventions (planned)

`backend/src/Core/{Database,Http,Middleware,Security,Support}` for infrastructure and
`backend/src/Modules/{Auth,Student,Instructor,Admin}/{Controllers,Services,Repositories,Models,Validators}`
per domain. Target DB is MySQL (see `001_create_users.sql`). `docs/api-contract.md` is the
specification; its "Server requirements" and "File uploads" sections list the controls that cannot
live on the client (password hashing with argon2id/bcrypt, hashed OTPs, server-side Google ID token
verification, no account enumeration, per-request ownership checks, content-type sniffing on
uploads).

## Expo-specific rules (from `studia-mobile/AGENTS.md`)

- Expo changes a lot between SDK releases, so don't rely on memory for APIs. Check the `expo` major
  version in `package.json` and consult `https://docs.expo.dev/versions/v<major>.0.0/` or
  `https://docs.expo.dev/llms.txt`.
- `ios/` and `android/` are generated (Continuous Native Generation). Never create or edit them by
  hand; configure native behavior through `app.json` and config plugins.
- Libraries with native code need a development build (`npx expo run:ios|android` or
  `eas build --profile development`), not Expo Go.
- Prefer official Expo modules over third-party libraries. Use EAS (`npx eas-cli@latest …`) for
  builds, submission, and OTA updates.
