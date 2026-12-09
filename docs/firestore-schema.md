# BACK2YOU — Firestore & Storage Schema and Security Rules

This document defines the Cloud Firestore collections, fields, relationships, composite indexes, and Firebase Storage rules for BACK2YOU. All server timestamps use Firestore `serverTimestamp()`.

## 1. `users/{uid}`
Stores profile metadata for authenticated Firebase users (email/password and Google sign-in).
- `uid` (`string`): Firebase Auth UID (matches document ID).
- `displayName` (`string`): User's display name collected at registration or from Google profile.
- `email` (`string`): User's email address.
- `role` (`string`): Access role, initialized to `"user"`. Users cannot self-escalate to `"admin"`.
- `createdAt` (`timestamp`): Server timestamp at profile creation.
- `updatedAt` (`timestamp`): Server timestamp on profile updates.

**Security (`firestore.rules`):**
- `read`, `create` (`role == "user"`), and `update` (restricted to `displayName` and `updatedAt`) are allowed only for owner `uid`.
- `delete`: denied.

## 2. `items/{itemId}`
Stores public-facing lost and found item reports. Private ownership proof is stored separately in `items/{itemId}/private/verification` so public queries never leak sensitive evidence.
- `reporterUid` (`string`): UID of the user who created the report.
- `reporterAlias` (`string`, optional): Public-safe reporter label used in claim/thread summaries.
- `status` (`"lost" | "found" | "resolved"`): Current report status.
- `title` (`string`): Short item title.
- `category` (`string`): Category (e.g., `Electronics`, `Wallets`, `Documents`, `Accessories`, `Bags`, `Keys`, `Books`).
- `description` (`string`): Public-safe item description.
- `location` (`string`): Campus building or public zone.
- `locationDetail` (`string`, optional): Optional public-safe location note.
- `reportedAt` (`timestamp | string`): Approximate time lost/found.
- `imageUrl` (`string | null`): Firebase Storage download URL (if uploaded).
- `hasPrivateHint` (`boolean`, optional): Public indicator that a private verification hint exists without exposing the hint.
- `aiAttributes` (`object | null`, optional): Structured attributes extracted by backend Gemini service.
- `createdAt` (`timestamp`)
- `updatedAt` (`timestamp`)

**Security (`firestore.rules`):**
- `read`: public (`true`).
- `create`: signed-in user with `reporterUid == request.auth.uid`.
- `update`, `delete`: signed-in user with `resource.data.reporterUid == request.auth.uid` (`reporterUid` immutable on update).

### `items/{itemId}/private/{docId}` (e.g., `private/verification`)
Restricted subcollection holding private verification hints or serial numbers.
- `hint` (`string`): Private verification clue provided by the reporter.
- `updatedAt` (`timestamp`)

**Security (`firestore.rules`):**
- `read`, `write`: ONLY if signed in and parent `items/{itemId}` has `reporterUid == request.auth.uid` (and backend Admin SDK).

## 3. `matches/{matchId}`
Candidate links between a lost item and a found item (managed by backend Admin SDK).
- `lostItemId` (`string`): Reference ID in `items`.
- `foundItemId` (`string`): Reference ID in `items`.
- `lostReporterUid` (`string`): UID of lost item reporter.
- `foundReporterUid` (`string`): UID of found item reporter.
- `matchReason` (`string`): Explanation of attribute/location/time similarity.
- `status` (`"suggested" | "dismissed" | "claimed"`): Candidate lifecycle.
- `createdAt` (`timestamp`)

**Security (`firestore.rules`):**
- `read`: signed-in `lostReporterUid` or `foundReporterUid`.
- `write`: denied to clients (`false`).

## 4. `claims/{claimId}`
Ownership claims linking a claimant and an item report.
- `itemId` (`string`): Target item ID in `items`.
- `itemTitle` (`string`): Snapshot of the item title.
- `claimantUid` (`string`): UID of the user claiming ownership.
- `claimantName` (`string`): Display name of the claimant.
- `ownerOrFinderUid` (`string`): UID of the item's original reporter/holder.
- `ownerOrFinderName` (`string`): Display name/alias of the item's reporter/holder.
- `status` (`"pending" | "verified" | "rejected" | "returned"`): Claim verification status.
- `recoveryStep` (`number`): Step index (`1`–`4`) for recovery progress tracking.
- `verificationResponse` (`string`): Private verification answer provided by claimant.
- `conversationId` (`string | null`): Linked thread in `conversations`, initialized to `null` at creation and linked once.
- `createdAt` (`timestamp`)
- `updatedAt` (`timestamp`)

**Security (`firestore.rules`):**
- `read`: signed-in `claimantUid` or `ownerOrFinderUid`.
- `create`: signed-in user with `claimantUid == request.auth.uid`, `claimantUid != ownerOrFinderUid`, and `status == "pending"`.
- `update`:
  - `ownerOrFinderUid` may update `status`, `recoveryStep`, and `updatedAt`; OR
  - `claimantUid` may ONLY set `conversationId` (and optionally `updatedAt`) from `null` to a valid conversation in which they are a participant during claim creation.
- `delete`: denied.

## 5. `conversations/{conversationId}` & `conversations/{conversationId}/messages/{messageId}`
Claim-linked private messaging. Conversations are strictly scoped to the two listed `participantUids`.
- **Conversation document (`conversations/{conversationId}`):**
  - `claimId` (`string`): Linked claim ID in `claims`.
  - `itemId` (`string`): Linked item ID in `items`.
  - `itemTitle` (`string`): Linked item title.
  - `participantUids` (`string[]`): Array of exactly 2 distinct participant UIDs (`[claimantUid, ownerOrFinderUid]`).
  - `participantNames` (`Record<string, string>`): Map of participant UID to display name.
  - `status` (`string`): Thread status (e.g., `"Pending verification"`).
  - `lastMessageText` (`string`)
  - `lastMessageAt` (`timestamp`)
  - `createdAt` (`timestamp`)
- **Message subcollection (`conversations/{conversationId}/messages/{messageId}`):**
  - `senderUid` (`string`): Must match `request.auth.uid`.
  - `senderName` (`string`): Sender display name.
  - `text` (`string`): Non-empty message content, max `2000` characters.
  - `createdAt` (`timestamp`): Server timestamp.

**Security (`firestore.rules`):**
- Conversation `read`: signed-in user in `resource.data.participantUids`.
- Conversation `create`: signed-in user in `request.resource.data.participantUids` with `participantUids.size() == 2` and 2 distinct UIDs.
- Conversation `update`: signed-in user in `resource.data.participantUids`, `participantUids` unchanged, restricted to `lastMessageText`, `lastMessageAt`, and `status`.
- Conversation `delete`: denied.
- Messages `read`, `create`: signed-in user in parent conversation's `participantUids`; on `create`, `senderUid == request.auth.uid` and non-empty `text <= 2000` chars.
- Messages `update`, `delete`: denied.

## 6. `notifications/{notificationId}`
User-scoped notifications.
- `recipientUid` (`string`): Target user UID.
- `type` (`"match" | "claim" | "message"`): Notification category.
- `title` (`string`)
- `body` (`string`)
- `relatedId` (`string`): Item, claim, or conversation ID.
- `read` (`boolean`): Default `false`.
- `createdAt` (`timestamp`)

**Security (`firestore.rules`):**
- `read`, `update` (only `read`), `delete`: signed-in `recipientUid == request.auth.uid`.
- `create`: signed-in user (`isSignedIn()`), allowing claim submissions to notify the item owner.

## 7. Firebase Storage (`storage.rules`)
- Path: `items/{uid}/{allPaths=**}`
  - `read`: public (`true`).
  - `create`, `update`: authenticated user with `request.auth.uid == uid`, file size `< 5 MB`, and `contentType` matching `image/.*`.
  - `delete`: authenticated user with `request.auth.uid == uid`.
- All other paths: denied (`false`).

## 8. Composite Indexes (`firestore.indexes.json`)
- `items`:
  - `status` ASC, `createdAt` DESC
  - `category` ASC, `createdAt` DESC
  - `location` ASC, `createdAt` DESC
  - `status` ASC, `category` ASC, `createdAt` DESC
  - `reporterUid` ASC, `createdAt` DESC
  - `reporterUid` ASC, `status` ASC, `createdAt` DESC
- `claims`:
  - `claimantUid` ASC, `createdAt` DESC
  - `ownerOrFinderUid` ASC, `createdAt` DESC
  - `itemId` ASC, `createdAt` DESC
- `notifications`:
  - `recipientUid` ASC, `createdAt` DESC
  - `recipientUid` ASC, `read` ASC, `createdAt` DESC
- `conversations`:
  - `participantUids` CONTAINS (`arrayConfig`), `lastMessageAt` DESC
