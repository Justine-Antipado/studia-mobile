# Studia: Final Audit Report (pre-build / pre-defense)

**Date:** 2026-11-30 · **Commit audited:** `13e46b8` (local `main` = `origin/main`)
**Scope:** database (Supabase), mobile app (Expo), admin portal, studia-api (Vercel), send-push Edge Function
**Rule for this audit:** no code was changed. Everything below is a finding plus a suggested fix.

---

## 1. Summary

The system is **connected end to end and mostly healthy**. Every part builds and typechecks, all
migrations are applied to production, and every database function and table that the mobile app,
admin and API call actually exists. The AI design is sound: the key stays on the server, class scope
is checked on every message, attachments are validated, and there is a quota.

There are **8 things to fix or set up before you build the APK**. Four are code bugs and four are
build/config gaps that only show up in a real APK, never in Expo Go:

| # | Problem | Why it matters at defense/launch |
|---|---|---|
| P0-1 | Push notifications are commented out, and Android has no Firebase (FCM) config | Push will not work in the APK at all |// mamaya na to sa expo go pa ako nag tetest
| P0-2 | Opening the app offline or on a weak signal **signs the user out** | Users get logged out on bad campus Wi-Fi or mobile data |
| P0-3 | AI Quiz: after a successful Save/Publish, a "Discard this quiz?" dialog appears | Looks broken in front of the panel | // pano aayusin ito
| P0-4 | Quiz auto-submit at time-up can fire repeatedly | Toast spam, or a second submit/error after the student finishes |
| P0-5 | Google Sign-In has never run outside Expo Go (needs the EAS SHA-1) | "Google sign-in failed" in the APK | // diba na gana sa expo kasi muna ako nag tetest
| P0-6 | `app.json`: name shows as "studia-mobile", notification icon will be a white square, no adaptive icon | First impression on the phone | // fix
| P0-7 | AI Quiz can run past Vercel's 60 s limit | Generation fails with "Something went wrong" | // fix it
| P0-8 | Sign-in, OTP and email go through shared limits (one Vercel IP, one Gmail account) | Many people signing up at the same time get blocked | fix it

---

## 2. What was checked and passed ✅

| Check | Result |
|---|---|
| Mobile `npx tsc --noEmit` | ✅ 0 errors |
| Mobile `npx expo lint` | ✅ 0 errors, 1 warning (`registerPushToken` unused: see P0-1) |
| Admin `npm run lint` (oxlint) | ✅ clean |
| Admin `npm run build` | ✅ builds (main bundle 483 kB / 141 kB gzip) |
| API `tsc --noEmit` | ✅ clean |
| API unit tests (`npm test`) | ✅ 20/20 pass (AI fallback, attachments, lesson context, auth policy) |
| Supabase migrations | ✅ all **52/52 applied** on production (`studia-dev`) |
| Mobile → DB wiring | ✅ all 22 RPCs it calls exist in the migrations |
| Admin → DB wiring | ✅ all 26 RPCs it calls exist |
| API → DB wiring | ✅ all 7 RPCs and every table exist |
| Live API `GET /api/health` | ✅ 200 in 0.67 s |
| Live AI endpoints | ✅ respond. `/api/ai/quiz` requires `classId`, so the **latest quiz code is deployed** |
| Vercel deployments | ✅ studia-api production deploys are "Ready" (latest a few minutes before this audit) |
| Vercel env vars (studia-api) | ✅ `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AI_API_KEY`, `ALLOWED_ORIGINS` present |
| Admin site | ✅ `studia-admin.vercel.app` returns 200, SPA deep links work, CSP allows Supabase + API |
| Edge Function `send-push` | ✅ deployed, ACTIVE (v2) |
| Secrets in git | ✅ none tracked (`.env*`, keystores, OAuth JSON are ignored) |
| Git | ✅ local `main` is in sync with `origin/main`, so the admin auto-deploy matches HEAD |

**Good design already in place (worth mentioning at the defense):**
- The AI key never ships in the app; all AI goes through `studia-api`.
- Class chat re-checks membership on **every** message and answers only from that class's lessons.
  The chat history is read from the database, not from the client, so it cannot be forged.
- Attachments: path must be in the caller's own folder, the file type is detected from the bytes,
  10 MB cap, old files are pruned.
- Per-user hourly AI quota is reserved *before* calling the provider, so parallel requests cannot
  bypass it.
- A quiz submitted after the time limit is **accepted and flagged** (`over_time`), not lost. There is
  a 2-minute grace period.
- `checkAccount` in live updates correctly ignores network errors (unlike P0-2 below).
- Writes are refused while offline with a clear message (`useMutation`), and double taps are deduplicated.

---

## 3. P0: fix before building the APK

### P0-1. Push notifications are disabled, and Android push is not configured
- **Where:** [push-notifications.ts:113-141](studia-mobile/src/core/logic/push-notifications.ts#L113-L141)
- The whole registration `useEffect` is commented out ("UNCOMMENT THIS WHOLE BLOCK" for the APK).
  That is why lint reports `registerPushToken` as unused. With the block commented out, **no phone
  ever registers a push token**, so `send-push` has nobody to send to.
- Uncommenting it is safe for Expo Go: `enabled` already includes `!IS_EXPO_GO` (line 108), so the
  effect returns early there.
- **Second blocker:** there is no `google-services.json` and no `android.googleServicesFile` in
  `app.json`. On a standalone Android build, `getExpoPushTokenAsync` needs Firebase Cloud Messaging.
  You need to:
  1. Create a Firebase project and add the Android app `com.group4.studiamobile`.
  2. Put `google-services.json` in `studia-mobile/` and set `"android": { "googleServicesFile": "./google-services.json" }`.
  3. Upload the FCM V1 service-account key to EAS (`npx eas-cli@latest credentials`, Android, Push Notifications).
- **Test:** install the APK, sign in, allow notifications, post a class announcement from another
  account, and confirm the push arrives with the app closed.

### P0-2. Offline or weak-signal launch signs the user out
- **Where:** [remote-auth-service.ts:264-274](studia-mobile/src/features/auth/data/remote-auth-service.ts#L264-L274)
- On launch the app reads the stored session, then fetches the `users` row. If that fetch fails
  (no signal, slow network, Supabase hiccup), `row` is `null` and the code runs
  `signOut({ scope: "local" })`. **The user loses their session just because the network was down.**
- The same mistake was already fixed in `live-updates.ts` (`checkAccount`: "a failed read is not
  proof the account was deactivated"), but this code path still has it.
- **Fix idea:** sign out only when the query **succeeds** and the row says inactive, deleted or
  admin. On a query `error`, keep the session (for example, build the user from the session metadata
  or a cached profile, and re-check later).
- **Test:** sign in, turn on airplane mode, force-close the app and reopen it. You should still be
  signed in, with the offline banner.

### P0-3. AI Quiz shows "Discard this quiz?" right after saving
- **Where:** [ai-quiz-screen.tsx:85](studia-mobile/src/features/instructor/screens/ai-quiz-screen.tsx#L85)
- `save()` calls `goBack()`. That call is guarded by `useUnsavedGuard`, and `dirty` is still `true`
  because the questions are still in state. So after the "Quiz published" toast, the discard dialog
  opens instead of leaving the screen.
- **Fix:** call `forceBack()` (already returned by `useUnsavedGuard`) after a successful save,
  as `class-settings-screen.tsx` does.

### P0-4. Quiz auto-submit at time-up can repeat
- **Where:** [quiz-take-screen.tsx:100-123](studia-mobile/src/features/student/screens/quiz-take-screen.tsx#L100-L123)
- `submit` is a `useMemo` that depends on `submitAttempt`, a new object on every render (`useMutation`
  returns `{ run, loading, error }` fresh each time). The timer effect depends on `submit` and calls it
  whenever `secondsLeft <= 0 && ready`. As a result:
  - **Offline at time-up:** each failed submit sets `error`, which re-renders, which creates a new
    `submit`, which re-runs the effect and submits again. That is a render loop with repeated red toasts.
  - **Online:** after a successful submit, `setLoading(false)` re-renders before or during
    `router.replace`. The in-flight guard has already cleared, so a second `submit_quiz` call can go
    out and show an error toast on the result screen.
- **Fix idea:** keep a `submittedRef` (or an "auto-submitted" state) so the time-up path submits
  once. Depend on `submitAttempt.run` (stable) instead of the whole object.
- **Test:** make a 1-minute quiz, wait for it to expire (once online, once in airplane mode).

### P0-5. Google Sign-In has only been "tested" in Expo Go, where it cannot run
- `@react-native-google-signin` needs a native build. In the APK, Android checks the **SHA-1 of the
  signing key**. If the EAS keystore's SHA-1 is not registered on an *Android* OAuth client in Google
  Cloud (package `com.group4.studiamobile`), sign-in fails with `DEVELOPER_ERROR`, which the app shows
  as "Google sign-in failed. Please try again."
- **Do:** run `npx eas-cli@latest credentials` (Android), copy the SHA-1, and add it in Google Cloud
  Console as an Android OAuth client. The **web** client ID stays the one in `eas.json`. If you later
  publish on Play Store, also add the Play App Signing SHA-1.

### P0-6. `app.json` polish that is visible on the phone
- [app.json](studia-mobile/app.json):
  - `"name": "studia-mobile"` is the label under the icon. It should probably be **"Studia"**.
  - The `expo-notifications` icon is the full-colour logo. Android draws notification icons as a
    silhouette, so it will show as a **white square**. Use a white-on-transparent PNG (around 96×96).
  - There is no `android.adaptiveIcon`, so the 1180×1180 logo gets shrunk or cropped inside the
    launcher mask. Add `adaptiveIcon.foregroundImage` + `backgroundColor`.
  - There is no `expo-splash-screen` plugin config, so the splash is a default/blank screen. Set an
    image and a background colour.
  - `buildArchs: ["arm64-v8a"]` means **32-bit phones (older or budget Android) cannot install the
    APK**. If a panelist's or student's phone is old, add `"armeabi-v7a"` (the APK gets bigger).

### P0-7. AI Quiz (and slow class chat) can exceed Vercel's 60 s limit
- **Where:** [quiz.ts:81](studia-api/src/ai/quiz.ts#L81), [ai-fallback.ts:18-19](studia-api/src/lib/ai-fallback.ts#L18-L19),
  [class-lessons.ts:14](studia-api/src/lib/class-lessons.ts#L14)
- Time budget of one quiz request:
  - up to **12 s** reading lesson files (more if one big PDF is still downloading when the deadline passes)
  - up to **45 s** for the first AI attempt
  - **another 45 s** budget for the retry when the first answer is unusable
- That can total more than **100 s**, but the function is killed at **60 s**. Vercel then returns a
  non-JSON 504, which the app can only show as **"Something went wrong. Please try again."**
  ([auth-api.ts:97](studia-mobile/src/features/auth/data/auth-api.ts#L97)). The reserved `ai_requests`
  row also stays unsettled.
- 30 questions means up to 10,500 output tokens, which is the case most likely to hit this.
- **Fix idea:** give the whole request one shared deadline (pass the remaining time into `complete`
  as `budgetMs`), or drop the second attempt when less than ~20 s remain. In the app, map a non-JSON
  5xx to "The AI took too long. Try fewer questions."
- **For the defense:** generate **5–10 questions**, not 30.

### P0-8. Shared limits on sign-in, OTP and email
- Every Supabase Auth call (`signInWithPassword`, `signUp`, `verifyOtp`, `signInWithOtp`) is made by
  **studia-api on Vercel**, so Supabase sees **Vercel's IP for everybody**, not the student's.
  Supabase's per-IP limits (in `supabase/config.toml`: `sign_in_sign_ups = 30` per 5 min,
  `token_verifications = 30` per 5 min, `email_sent = 30` per hour) then apply to the **whole campus
  together**.
  - Example: 40 students registering in the same class session can hit the limits within minutes.
  - A GoTrue 429 on login is not mapped (only `invalid_credentials`, `email_not_confirmed` and
    `user_banned` are, [login.ts:59-80](studia-api/api/auth/login.ts#L59-L80)), so users see a
    generic error.
- All email (OTP codes **and** notification emails from `send-push`) goes through **one Gmail account**
  (around 500/day). Campus announcements are already excluded from email, which is good, but class
  notifications to many students can still eat the quota. Once it is used up, **OTP codes stop
  arriving**, including the admin's sign-in code.
- **Do:** in the Supabase Dashboard (Authentication → Rate Limits), raise the sign-in, verification and
  email limits for launch. Map 429 to `RATE_LIMITED` in the API. Keep `ADMIN_OTP=off` ready as the
  documented escape hatch if Gmail stops sending. Consider turning off notification emails (push +
  in-app is enough), or move to a transactional provider (Resend/Brevo).

---

## 4. P1: high risk during defense or launch (mostly configuration and operations)

1. **One AI key, no backup.** `AI_BACKUP_API_KEY` is not set on Vercel. If Gemini's free tier hits
   its daily limit or is overloaded, every AI feature says "busy / free limit reached". Add a Groq key
   as backup (the code already supports it, [ai-fallback.ts](studia-api/src/lib/ai-fallback.ts)).
   The default model list (`gemini-3.5-flash-lite`, …) is hard-coded. Open **Admin → AI Health** the
   day before and confirm requests succeed.
2. **The first class-chat question after idle can say "not in the lessons".** Lesson PDFs are
   downloaded and parsed on each cold start (the cache is per warm instance). Files not read within
   12 s count as empty **for that answer**. **For the defense:** ask one warm-up question in each demo
   class a few minutes before presenting. Use lessons with readable PDF/DOCX/PPTX text, not scans.
3. **Misleading AI error messages.** When the 65 s client timeout aborts a slow AI call, the app says
   "Can't reach the server. Check your connection" ([auth-api.ts:90](studia-mobile/src/features/auth/data/auth-api.ts#L90)),
   even though the network is fine.
4. **Supabase free plan:** the project **pauses after 7 days without activity**, and storage is 1 GB
   (materials can be up to 50 MB each). Open the app or admin at least every few days before the
   defense, and check storage in the dashboard / Admin storage alert.
5. **No production error reporting.** `reportError` does nothing when `!__DEV__`
   ([report-error.ts:15](studia-mobile/src/core/logic/report-error.ts#L15)). After launch, crashes
   and failures are invisible. Consider Sentry (`@sentry/react-native` has an Expo config plugin)
   before a wide release.
6. **Quiz answers live only in memory.** If Android kills the app (phone call, camera, low RAM), the
   answers are lost, while a timed quiz's clock keeps running on the server. The on-screen countdown
   also pauses while the app is in the background and does not re-sync on return, so it can show more
   time than the server allows. Consider saving answers to local storage per attempt and re-syncing
   `secondsLeft` on `AppState → active`.
7. **Build profile.** `production` builds an **AAB** (Play Store only, cannot be installed by tapping).
   For a sideloaded APK use `preview`, and add `"android": { "buildType": "apk" }` to be explicit.
8. **Outdated Expo packages** (`npx expo-doctor`: 1 check failed). `expo` 58.0.25 → ~58.1.0,
   `expo-web-browser` → ~58.1.0, and 9 patch updates (expo-notifications, expo-router, expo-image, …).
   Run `npx expo install --check` and re-test **before** building, so the APK has the fixed native code.
9. **Instructor accounts need admin approval** (`pending_approval`). For the defense, approve demo
   instructor accounts ahead of time, or be ready to approve one live in the admin.

---

## 5. P2: minor issues and cleanup

- **AI chat, failed send:** the input is cleared before sending, so after a network failure the user
  must retype the message. A retry also leaves the failed attempt in the thread
  ([ai-chat-store.ts](studia-mobile/src/features/shared-screens/logic/ai-chat-store.ts)).
- **AI Quiz publishes with defaults:** the default due date, no time limit, 1 point per question,
  title "AI Quiz: <topic>". The screen cannot change these, so the instructor has to open Edit Quiz
  afterwards. Consider "Save draft" then "Edit" as the main path, or show the schedule fields.
- **AI Quiz may return fewer questions than asked** (duplicates or invalid items are dropped) without
  saying so. Show "Generated 8 of 10".
- **`secureStorage.setItem`** deletes the count key *before* `removeChunks()`, which reads that count,
  so old chunks are never deleted (orphaned Keystore entries). Harmless for login, but untidy
  ([secure-storage.ts:41-43](studia-mobile/src/core/data/supabase/secure-storage.ts#L41-L43)).
- **Stale docs:** `CLAUDE.md` still describes `backend/` and `docs/` (api-contract, ROUTE-MAP, …), but
  commit `13e46b8` deleted `docs/`, including `DEPLOY-RUNBOOK.md`, and `backend/` is gone. If the panel
  asks for documentation, restore what you need with `git show a9b387e:docs/DEPLOY-RUNBOOK.md`
  (and so on), and update `CLAUDE.md`.
- `studia-mobile/.env.local` still has `EXPO_PUBLIC_DATA_SOURCE`, which nothing reads any more (the
  mock layer was removed).
- `shared-types/database.types.ts` lags the migrations (the code uses `untyped()` / `db()` on purpose).
  Regenerate it after the last migration so typos in new RPC names are caught at compile time.

---

## 6. Feature status

| Feature | Status | Notes |
|---|---|---|
| Register / login (password) | ✅ wired | Watch the rate limits (P0-8) |
| Email OTP (verify, reset, profile change) | ✅ wired | Depends on the Gmail quota (P0-8) |
| Google Sign-In | ⚠️ untested in a build | Needs the SHA-1 (P0-5) |
| Session restore | ❌ bug | Offline launch signs out (P0-2) |
| Classes, join, stream, announcements | ✅ wired | All RPCs exist, live updates via `data_signals` |
| Materials / lesson viewer / AI summary | ✅ wired | |
| Assignments (submit, grade, turn in) | ✅ wired | |
| Quizzes (take, timer, auto-grade, manual grade) | ⚠️ | Auto-submit loop (P0-4), answers not persisted (P1-6) |
| Planner / To-do | ✅ wired | |
| **AI chat, general** | ✅ works | Single provider (P1-1) |
| **AI chat, class mode** | ✅ works | Cold-start "not in lessons" risk (P1-2) |
| **AI chat, attach PDF/image** | ✅ works | Server validates path, type and size |
| **AI chat history** (reopen, delete) | ✅ wired | Migration 051 applied |
| **AI quiz generator** | ⚠️ | Discard dialog after save (P0-3), 60 s timeout (P0-7) |
| In-app notification toasts (Realtime) | ✅ works | Also works in Expo Go |
| Phone push notifications | ❌ off | Commented out + no FCM (P0-1) |
| Admin portal (users, classes, content, reports, security, AI health, settings/legal, campus announcements) | ✅ builds, deployed | |
| Admin → phone (legal text, campus announcements, deactivate user → forced sign-out) | ✅ wired | |

---

## 7. Pre-build checklist (in order)

1. [ ] Fix P0-2, P0-3 and P0-4 (code).
2. [ ] Uncomment the push block (P0-1). Add Firebase `google-services.json` + FCM V1 key in EAS.
3. [ ] Fix `app.json`: name, notification icon, adaptive icon, splash, (optionally) `armeabi-v7a`.
4. [ ] `npx expo install --check`, then `npx expo-doctor` → 20/20.
5. [ ] `npx tsc --noEmit` and `npx expo lint` → clean (the push warning disappears after step 2).
6. [ ] If any API code changed: run `npm test` in `studia-api`, then `vercel --prod` from the repo root.
7. [ ] Supabase Dashboard: raise the Auth rate limits. Confirm SMTP is set and sends.
8. [ ] (Recommended) Add `AI_BACKUP_API_KEY` on Vercel.
9. [ ] `npx eas-cli@latest build -p android --profile preview` (APK).
10. [ ] Register the EAS keystore SHA-1 in Google Cloud (Android OAuth client).
11. [ ] On a real phone, test: sign up with OTP, Google login, reopen while offline, join a class,
    take a timed quiz until time-up, AI chat (general, class, attach PDF), AI quiz generate → publish,
    push with the app closed, admin deactivate → phone signs out.

## 8. Defense-day checklist

- [ ] The day before: open Admin → AI Health; send one chat and one 5-question AI quiz.
- [ ] Supabase project not paused; storage not near the limit.
- [ ] Demo accounts ready (an approved instructor, an enrolled student) so you don't depend on
      OTP email live.
- [ ] 10 minutes before: one warm-up AI question per demo class (cold start, P1-2).
- [ ] Generate small quizzes (5–10 questions) in the demo.
- [ ] Have a mobile hotspot as a backup network. Don't start the demo while offline (P0-2, until fixed).
- [ ] Know the escape hatch: if admin OTP email doesn't arrive, set `ADMIN_OTP=off` on Vercel and
      redeploy (about 1 minute).

---

*Not verified by this audit (needs a real device or dashboard access): the quality of AI answers,
actual push and email delivery, the Supabase plan and the live rate-limit values, and Google
Sign-In in a signed build.*


use back up ai