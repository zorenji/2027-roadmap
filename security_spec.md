# Horizon 2027 — Firestore Security Specification

## 1. Data Invariants
1. Every document in `users`, `goals`, `habits`, `habitLogs`, `milestones`, `journalEntries`, and `metricLogs` is strictly owned by a single authenticated, email-verified user (`request.auth.uid`).
2. `users/{userId}` contains PII (`email`). It may NEVER be listed or read by any user other than `userId`.
3. `ownerId` (or `uid` on `users`) and `createdAt` are immutable after creation.
4. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
5. Every `habitLogs` document MUST reference an existing parent document in `habits/{habitId}` whose `ownerId` equals `request.auth.uid`.
6. No shadow fields are permitted: creates enforce `keys().hasAll(...) && keys().hasOnly(...)`; updates enforce `affectedKeys().hasOnly(...)` inside named action branches.
7. Every string has an explicit `.size()` bound matching `firebase-blueprint.json`; every ID matches `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
8. `journalEntries.highlights` is strictly bounded to at most 5 strings (element 0 type-checked as string `<= 160` chars).
9. List queries explicitly enforce `resource.data.ownerId == request.auth.uid` on the rule side; no blanket `isSignedIn()` reads exist.

## 2. The "Dirty Dozen" Malicious Payloads
1. **Shadow Field Injection on Goal Create**: `{ ownerId: uid, title: "Read", ..., isAdmin: true }` -> DENIED (`hasOnly`).
2. **Identity Spoofing on Goal Create**: `{ ownerId: "other-user-uid", title: "Fake", ... }` -> DENIED (`ownerId == request.auth.uid`).
3. **Unverified Email Write**: Valid goal payload with `email_verified: false` -> DENIED (`isVerified()`).
4. **PII Blanket Read**: Authenticated User B attempting `get /users/userA` or `list /users` -> DENIED.
5. **Orphan HabitLog Create**: `{ ownerId: uid, habitId: "nonexistent-id", date: "2027-01-01", completed: true, ... }` -> DENIED (`exists` + `get` owner check).
6. **Cross-Tenant HabitLog Hijack**: User B logging against User A's existing `habitId` -> DENIED (`get(...).data.ownerId == request.auth.uid`).
7. **Timestamp Forgery**: Creating or updating a document with client timestamp `"2020-01-01T00:00:00Z"` instead of `request.time` -> DENIED.
8. **Immutable Field Tampering**: Updating a goal's `ownerId` or `createdAt` -> DENIED (`affectedKeys().hasOnly` + immutability guard).
9. **Resource Poisoning via Oversized ID**: Writing to `/goals/` + 200-char string -> DENIED (`isValidId`).
10. **Value Poisoning on Update**: Updating a goal's `currentValue` to `"not-a-number"` or `notes` to a 5000-char string -> DENIED (`isValidGoal`).
11. **Unbounded Array Injection**: Writing `journalEntries.highlights` with 12 strings -> DENIED (`size() <= 5`).
12. **Blanket List Query**: Running un-scoped `getDocs(collection(db, "goals"))` without `where("ownerId", "==", uid)` -> DENIED (`resource.data.ownerId == request.auth.uid`).

## 3. Relationship Map
- `users/{userId}` — Root owner document (self-owned).
- `goals/{goalId}` — Root user-owned document (`ownerId`).
- `habits/{habitId}` — Root user-owned document (`ownerId`).
- `habitLogs/{logId}` — Linked child of `habits/{habitId}` (`get()` verifies owner on create).
- `milestones/{milestoneId}` — Root user-owned document (`ownerId`).
- `journalEntries/{entryId}` — Root user-owned document (`ownerId`).
- `metricLogs/{metricLogId}` — Root user-owned document (`ownerId`).
