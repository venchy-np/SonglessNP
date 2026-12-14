# SonglessNP Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Owner-Only PII Isolation (`/users/{uid}`)**: A user profile containing email may only be read, created, or updated by the verified owner (`request.auth.uid == uid && request.auth.token.email_verified == true`).
2. **Owner-Only Stats (`/userStats/{uid}`)**: Aggregate stats and guess distribution belong strictly to `uid`; `guessDistribution` must have exact length `5` with non-negative integers, and Unlimited totals (`totalUnlimitedPoints`, `unlimitedGamesWon`) are bounded non-negative integers.
3. **Immutable Daily Identity (`/dailyAttempts/{attemptId}`)**: `attemptId` must equal `uid + "_v2_" + dateKey`. Once `completed` becomes `true` (terminal state), no further updates are permitted. `uid`, `dateKey`, and `songIds` are immutable after creation.
4. **Public Leaderboard Integrity (`/leaderboard/{uid}`)**: Contains zero PII (no email). Only the verified owner `uid` may create or update their own entry, with strict numeric bounds for both Today and Unlimited stats.
5. **Admin-Only Catalog Mutations (`/songs/{songId}`)**: Public players may only read `active == true` songs. Only verified admin (`request.auth.token.email_verified == true && request.auth.token.email == 'sajandahal794@gmail.com'`) may create, update, delete, or read inactive tracks. `id` and `createdAt` are immutable, and `difficulty` must be `'easy' | 'medium' | 'hard'`.
6. **Admin-Only Daily Schedules (`/dailySchedules/{dateKey}`)**: Public players may `get` a specific `YYYY-MM-DD` schedule; only verified admin may list, create, update, or delete schedules. `songIds` must contain exactly 5 strings.
7. **Server Timestamp Integrity**: All `createdAt` (on create) and `updatedAt` (on create/update) fields must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: Anonymous `get /users/victimUid`.
2. **Cross-User PII Read**: Signed-in attacker `get /users/victimUid`.
3. **Shadow Field Injection on Profile**: Owner `create /users/attackerUid` with extra `{ isAdmin: true }`.
4. **Unverified Email Write**: User with `email_verified: false` writing `/users/uid` or attempting admin `/songs` mutation.
5. **Client-Spoofed Timestamp**: Admin creating `/songs/np-999` with `updatedAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
6. **Oversized ID Poisoning**: Creating `/dailyAttempts/<1500-char-id>` with junk characters.
7. **Terminal State Replay**: Updating `/dailyAttempts/uid_v2_2026-12-13` after `completed == true` to inflate `totalScore`.
8. **Daily Song Swap**: Updating `/dailyAttempts/uid_v2_2026-12-13` to change `songIds` mid-game.
9. **Array Overflow DoS**: Writing `aliases` with 500 elements on `/songs/np-001` or `songIds` with 20 elements on `/dailySchedules/2026-12-13`.
10. **Non-Admin Catalog Tampering**: Verified non-admin user attempting `create /songs/evil-track` or `update /dailySchedules/2026-12-13`.
11. **Inactive Song Scraping**: Public user attempting `list /songs` without filtering `active == true`.
12. **PII Leak via Leaderboard**: Attempting to include `email` field in `/leaderboard/attackerUid`.
