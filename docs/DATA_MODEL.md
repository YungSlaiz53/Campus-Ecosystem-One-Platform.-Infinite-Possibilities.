# Data Model

Core domain models are defined in `src/types.ts` and `packages/campus-ai-core/src/types.ts`, and persisted in both `CampusStore` (`server/store.ts`) and IndexedDB v6 (`src/services/db.ts`).

---

## Core Entities

### `University`
Represents an institutional tenant:
- Identity: `id`, `name`, `abbreviation`, `logo`, `emailDomain`
- Geography & Locale: `country`, `region`, `city`, `address`, `timezone`, `currency`
- Academics: `faculties[]`, `departments[]`, `courses[]`, `announcementSources[]`, `academicCalendarSummary`
- Map Defaults: `mapConfig: { centerLat, centerLng, defaultZoom, campusBoundsLabel }`

### `UserProfile` (Server stores `StoredUserRecord` with `passwordHash`; never returned to clients)
- Tenant & Role: `universityId`, `role` (`student` | `lecturer` | `admin` | `maintenance`), `status` (`active` | `suspended` | `pending_approval`)
- Academic Progress (initialized to zero): `cgpa`, `targetCgpa`, `completedCredits`, `completedSemesters`, `completedCoursesCount`, `totalCreditUnits`, `totalGradePoints`, `cgpaHistory[]`, `academicProgress[]`
- Activity & Gamification: `points`, `streakDays`, `lastActivityDate`, `experience`, `level`, `rank`, `quizzesCompleted`, `quizAccuracy`, `totalUploads`, `complaintsFiled`, `careerDocsGenerated`, `unlockedBadges[]`
- Privacy & Notifications:
  - `privacySettings`: `externalAiConsent`, `localOnlyMode`, `allowLocationRequests`, `locationPrecision` (`precise` | `approximate`), `showEmailPublicly`, `showAcademicProgressPublicly`
  - `notificationPrefs`: toggles for `friendRequests`, `locationSharing`, `announcements`, `events`, `helpDesk`, `academicReminders`

### `CampusLocation`
Represents an admin-managed campus place:
- `id`, `universityId`, `name`, `code`, `category` (`Lecture` | `Hostel` | `Food` | `Admin` | `Recreation` | `Library` | `Department` | `Laboratory` | `Clinic` | `Gate`)
- Coordinates: `latitude`, `longitude`, `coordinates: [lat, lng]`, `coordinateAccuracy` (`verified-coordinates` | `campus-centroid` | `unverified`)
- Metadata: `address`, `building`, `floorOrRoom`, `accessibility`, `contactInfo`, `isLandmark`, `verifiedAt`, `openingHours`, `departments[]`, `facilities[]`, `occupancyStatus`

### Two-Way Locate a Friend Models
- `FriendConnection`: Mutual handshake (`requesterId`, `recipientId`, `status`: `pending` | `accepted` | `rejected` | `blocked`, `universityId`).
- `LocationSharingSession`: Timed session (`participantIds`, `initiatorId`, `durationOption`: `15m` | `30m` | `1h` | `until_stopped`, `expiresAt`, `status`: `pending` | `active` | `ended` | `expired`).
- `SharedLocation`: Ephemeral spot shared inside an active session (`building`, `specificArea`, `floorOrRoom`, `nearbyLandmark`, `directions`, optional precision-rounded `latitude`/`longitude`, optional `photoDataUrl`, `expiresAt`). Purged automatically when session stops or expires.
- `LocationDescription`: Standalone timed structured location description with optional GPS coordinates and `expiresAt`.

### `KnowledgeDocument` & `DocumentChunk`
University knowledge record with provenance and indexed RAG chunks:
- `id`, `universityId`, `institution`, `title`, `category`, `fileType`, `content`, `summary`, `keyTerms[]`, `contentHash`, `pageCount`, `chunkCount`
- Provenance: `source`, `publishedAt`, `lastVerifiedAt`, `academicSession`, `reviewStatus` (`Verified` | `Needs Review` | `Outdated`), `version`
- `DocumentChunk` (`knowledgeChunks` IndexedDB store): `id`, `documentId`, `universityId`, `chunkIndex`, `pageNumber`, `section`, `content`, `tokenCount`, `fingerprint`, optional `embedding[]`

### Community & Support Models
- `Announcement`: `isOfficial` flag & restricted categories (`Official`, `Exam`, `Verified Alert`) enforced server-side for `admin` only; optional `isDemoSeed`.
- `ComplaintTicket`: Campus Pulse issue ticket with optional/compulsory `imageEvidence`, workflow `status`, `upvotes`, and optional `isDemoSeed`.
- `CampusEvent`, `MarketplaceListing` (`isDemoSeed`), `HelpDeskRequest`, `NotificationItem`, `SyncQueueItem`.
