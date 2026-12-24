# BD-Pharm (UNILAG)

**Where UNILAG Pharmacy Links.**

BD-Pharm is a private academic and social network for verified University of Lagos (UNILAG) Faculty of Pharmacy students (200L–500L). It provides a trusted space for students to connect across levels, discuss academic matters, discover and share useful materials, ask questions, and receive relevant official updates from PANS and authorized representatives.

**Primary users:** Verified 200L, 300L, 400L, and 500L Pharmacy students; PANS executives and level representatives; platform administrators and moderators.

**Access boundary:** The private community is strictly for eligible, verified UNILAG Faculty of Pharmacy students. Unverified visitors cannot browse private posts, member profiles, or Materials Vault content.

## Product Vision

BD-Pharm is a private, trusted academic and social network where verified Pharmacy students at the University of Lagos can connect across levels, discuss academic matters, discover useful materials, ask questions, share experience, and receive relevant official updates.

### Core Product Pillars

- **Community:** Focused student network with profiles, posts, replies, likes, follows, and discovery.
- **Academic knowledge:** Searchable Materials Vault for notes, past questions, lab resources, summaries, and other permitted learning materials.
- **Trust and governance:** Student verification, role-based access, moderation, reporting, and accountable official communication.
- **Continuity:** Useful academic knowledge remains discoverable as students progress through levels and sessions.
- **Engagement:** Quizzes, challenges, points, badges, and leaderboards that reward useful participation.

## Main Product Areas

- Private student community
- Social feed and content discovery
- Discussions (posts and replies)
- Materials Vault
- Official PANS communication
- Quizzes, challenges, and gamification
- Administration and moderation

## Proposed Technology

MERN stack (MongoDB, Express.js, React, Node.js).

## Project Status

Foundation groundwork, student authentication, verification, academic structure management, user profiles & directory, social feed discussion engine, threaded peer comments, social engagement, peer connections, Materials Vault document management, global search & discovery, notifications engine, official PANS communication, administration dashboard, and content reporting & moderation have all been built, tested, and verified.

## How to Use This Repository

1. Read `BLUEPRINT.md` — the complete engineering roadmap (full text preserved from the source document).
2. Read `AGENTS.md` and `.agents/` for mandatory instructions for coding agents.
3. Read `docs/PRD_GUIDE.md` for the product requirements guidance.
4. Follow the dependency map and recommended build order in the Blueprint.
5. Create GitHub issues using the template in the Blueprint before implementing any feature.
6. Update this README's feature checklist after each completed piece of work.

## Setup & Installation

BD-Pharm is built with a modular MERN architecture organized into workspaces:
- `backend`: Express.js REST API with Mongoose, Helmet, and Jest tests.
- `frontend`: React 18 with Vite, Lucide icons, responsive compact UI, and Vitest tests.
- `shared`: Domain validation rules (UNILAG email, matric, level checks, departments, course codes) and constants.

### Prerequisites
- Node.js >= 18.0.0
- npm >= 9.0.0
- MongoDB instance (MongoDB Cloud / Atlas connection supported)

### Environment Configuration
Copy `.env.example` to `.env` in the root directory:
```bash
cp .env.example .env
```
Key configuration values:
- `PORT`: Backend server port (default: 5000)
- `CLIENT_URL`: Client frontend URL for CORS (default: http://localhost:3000)
- `MONGODB_URI`: MongoDB connection string (e.g., MongoDB Atlas `mongodb+srv://...`)
- `JWT_SECRET`: Secret token phrase for authentication

### Installation
Install dependencies across all workspaces:
```bash
npm install
```

### Running the Application
To run both backend and frontend concurrently in development mode:
```bash
npm run dev
```
Or run each service individually:
- Backend: `npm run dev --workspace=backend` (Runs on `http://localhost:5000`)
- Frontend: `npm run dev --workspace=frontend` (Runs on `http://localhost:3000`)

### Running Tests
Execute test suites across all workspaces:
```bash
npm test
```
- Backend tests: `npm run test:backend`
- Frontend tests: `npm run test:frontend`
- Shared module tests: `npm test --workspace=shared`

### Health Check
Verify API status by querying:
`GET /api/health`

### Authentication Endpoints (EPIC-002)
- `POST /api/auth/register` — Register student account (requires valid UNILAG email, 9-digit matric number, level 200L–500L, and 8+ char password)
- `POST /api/auth/login` — Sign in with UNILAG email/matric number and password
- `GET /api/auth/me` — Retrieve active authenticated session (requires `Bearer` token)
- `POST /api/auth/change-password` — Change password for authenticated session

### Student Verification Endpoints (EPIC-003)
- `POST /api/verification/submit` — Submit document for student verification (Faculty ID Card, UNILAG Student ID, Course Form, Docket)
- `GET /api/verification/status` — Get active verification status and submission history for authenticated student
- `GET /api/verification/requests` — List verification requests (Admin, Moderator, and PANS Exec roles)
- `PATCH /api/verification/requests/:id/review` — Review verification request with approve or reject action and feedback reason (Admin & Moderator roles)

### Academic Structure Endpoints (EPIC-004)
- `GET /api/academic/departments` — List all 5 Faculty departments (Clinical Pharmacy, Pharm Chem, Pharmaceutics, Pharmacognosy, Pharmacology)
- `GET /api/academic/sessions` — List academic sessions with active status
- `GET /api/academic/sessions/current` — Get active session and current semester
- `POST /api/academic/sessions` — Create academic session (Admin only)
- `PATCH /api/academic/sessions/:id/set-current` — Activate session as current (Admin only)
- `GET /api/academic/courses` — Search and filter courses by level (200L–500L), department (CPH, PCH, PCT, PCG, PCL), semester, and keywords
- `POST /api/academic/courses` — Register a new course into the curriculum (Admin only)
- `PATCH /api/academic/courses/:id` — Update course details (Admin only)
- `DELETE /api/academic/courses/:id` — Delete a course (Admin only)

### User Profiles and Identity Endpoints (EPIC-005)
- `GET /api/profile/me` — Retrieve active student profile (including department, bio, academic level, research interests, social links, and activity stats)
- `PATCH /api/profile/me` — Update student profile details (bio max 300 chars, department affiliation, interests array, and contact links)
- `GET /api/profile/:id` — Retrieve public profile card of any verified student
- `GET /api/profile/directory/students` — Faculty Student Directory searchable by name, matric number, level (200L–500L), and department (CPH, PCH, PCT, PCG, PCL)

### Social Feed and Post Management Endpoints (EPIC-006 & EPIC-007)
- `GET /api/posts` — Retrieve paginated social feed with filtering by target level (200L–500L), department (CPH, PCH, PCT, PCG, PCL), category, course code, hashtag, keyword search, and sorting (latest/popular)
- `POST /api/posts` — Create a new academic or social discussion post (verified students only; supports title, content, category, level, department, course code, and hashtags)
- `GET /api/posts/:id` — Retrieve single post details by ID and increments view count
- `PATCH /api/posts/:id` — Edit an existing post (author or admin only)
- `DELETE /api/posts/:id` — Delete a post (author or admin/moderator only)
- `POST /api/posts/:id/pin` — Toggle pinned announcement status (Admin, Moderator, and PANS Executive only)

### Comments and Discussions Endpoints (EPIC-008)
- `GET /api/posts/:postId/comments` — Retrieve threaded discussion comments for a post in chronological order with populated author profile badges
- `POST /api/posts/:postId/comments` — Add a discussion comment or reply (verified students only; awards +2 reputation points and increments post replies counter)
- `PATCH /api/posts/:postId/comments/:commentId` — Edit comment content (author or admin only)
- `DELETE /api/posts/:postId/comments/:commentId` — Soft-delete a comment (author, admin, or moderator only; decrements post replies counter)

### Social Engagement Endpoints (EPIC-009)
- `POST /api/posts/:id/like` — Toggle like/unlike on a post (verified students only; atomic count update and +1 author reputation point)
- `POST /api/posts/:postId/comments/:commentId/like` — Toggle like/unlike on a comment (verified students only)
- `POST /api/posts/:id/relink` — Toggle re-link on a post (verified students only; atomic reLinksCount update)
- `POST /api/posts/:id/bookmark` — Toggle bookmarking a post for personal reference
- `GET /api/bookmarks` — Retrieve student's saved bookmarked posts

### Social Following and Peer Connections Endpoints (EPIC-010)
- `POST /api/profile/:id/follow` — Toggle follow/unfollow a peer student (verified students only; atomic followingCount/followersCount updates and +1 reputation point awarded to follower)
- `GET /api/profile/:id/followers` — Retrieve followers of a student, populated with safe profile attributes
- `GET /api/profile/:id/following` — Retrieve peers followed by a student
- `GET /api/profile/:id/follow-status` — Retrieve follow relationship status (`isFollowing: Boolean`) relative to authenticated student
- `GET /api/profile/directory/students` — Faculty Student Directory decorated with `isFollowing: Boolean` for each peer relative to authenticated student

### Materials Vault & Document Storage Endpoints (EPIC-011 & EPIC-012)
- `POST /api/materials` — Upload academic material to vault (verified pharmacy students only; validates courseCode, department, level, semester, and type; awards +10 reputation points)
- `GET /api/materials` — Search and filter academic materials by department, level, semester, course code, material type, academic session, and keywords with pagination
- `GET /api/materials/:id` — Retrieve material details by ID and atomically increments viewsCount
- `GET/POST /api/materials/:id/download` — Record material download atomically and award +2 reputation points to uploader
- `PATCH /api/materials/:id` — Update material metadata (uploader or admin only)
- `DELETE /api/materials/:id` — Soft-delete material (uploader or admin/moderator only; decrements uploader materials count)

### Global Search & Discovery Endpoints (EPIC-013)
- `GET /api/search` — Unified discovery engine querying across discussions, vault materials, and student directory with keyword matching, debouncing, type filtering (`all`, `posts`, `materials`, `students`), and level/department filters

### Notifications Engine Endpoints (EPIC-014)
- `GET /api/notifications` — Paginated in-app notification inbox with sender profile and contextual entity links
- `GET /api/notifications/unread-count` — Rapid polling endpoint for real-time header badge counter
- `PATCH /api/notifications/:id/read` — Mark individual notification as read
- `POST /api/notifications/mark-all-read` — Bulk mark all unread notifications as read

### Official PANS Communication Endpoints (EPIC-015)
- `GET /api/announcements` — List official communiqués with pinned priority sorting, category filtering, and level targeting
- `POST /api/announcements` — Publish official announcement (restricted to `pans_exec`, `level_rep`, and `admin`; dispatches automated student broadcast notifications)
- `GET /api/announcements/:id` — View announcement details with atomic view counter increment
- `POST /api/announcements/:id/pin` — Toggle pin status on announcements (`pans_exec`, `admin`)
- `DELETE /api/announcements/:id` — Soft-delete announcement (author or admin)

### Administration & Verification Queue Endpoints (EPIC-016)
- `GET /api/admin/metrics` — Aggregate platform census (students, verified %, pending requests, discussions, materials, downloads, reports)
- `GET /api/admin/verifications` — Student verification queue filtered by status and level (`admin`, `moderator`)
- `POST /api/admin/verifications/:id/approve` — Approve student verification, unlock full community access, and award +10 bonus points
- `POST /api/admin/verifications/:id/reject` — Reject verification with required feedback reason
- `GET /api/admin/users` — Platform user management directory with search and role filters
- `PATCH /api/admin/users/:id/role` — Assign student / staff roles (`student`, `level_rep`, `pans_exec`, `moderator`, `admin`)
- `PATCH /api/admin/users/:id/suspend` — Toggle account suspension

### Moderation & Content Reporting Endpoints (EPIC-017)
- `POST /api/reports` — Submit content violation report across posts, comments, materials, or users (verified students only; anti-duplicate guard)
- `GET /api/reports` — Moderation review queue (`admin`, `moderator`)
- `PATCH /api/reports/:id/resolve` — Resolve or dismiss report with enforcement actions (`content_removed` with atomic author stat decrement, `user_suspended`)

## Master Feature Checklist

All features start as **Not Started**. Status must be updated honestly as work progresses (Not Started → In Progress → Implemented → Tested → Verified in Production). A feature is never marked Implemented based on placeholders or mock data.

### Critical Priority

- [x] **EPIC-001** — Project Foundation and Architecture (Tested)
- [x] **EPIC-002** — Authentication and Account Security (Tested)
- [x] **EPIC-003** — Student Verification System (Tested)
- [x] **EPIC-004** — Academic Structure and Session Management (Tested)
- [x] **EPIC-006** — Social Feed and Content Discovery (Tested)
- [x] **EPIC-007** — Post Creation and Management (Tested)
- [x] **EPIC-008** — Comments and Discussions (Tested)
- [x] **EPIC-011** — Materials Vault (Tested)
- [x] **EPIC-012** — File Storage and Document Processing (Tested)
- [x] **EPIC-016** — Administration Dashboard (Tested)
- [x] **EPIC-017** — Moderation and Reporting (Tested)
- [x] **EPIC-024** — Production Infrastructure and Quality Assurance (Implemented & Tested locally; Docker/CI/Render/Vercel configs added — deployment credentials pending)

### High Priority

- [x] **EPIC-005** — User Profiles and Identity (Tested)
- [x] **EPIC-009** — Likes, Re-Links and Bookmarks (Tested)
- [x] **EPIC-010** — Following and Social Connections (Tested)
- [x] **EPIC-013** — Global Search and Discovery (Tested)
- [x] **EPIC-014** — Notifications (Tested)
- [x] **EPIC-015** — Official PANS Communication (Tested)
- [x] **EPIC-022** — Analytics and Reporting (Tested)

### Medium Priority

- [x] **EPIC-018** — Points, Badges and Gamification (Tested)
- [x] **EPIC-019** — Daily Dose Quiz System (Tested)
- [x] **EPIC-020** — Side Quests and Challenges (Tested)
- [x] **EPIC-021** — Leaderboards (Tested)
- [x] **EPIC-023** — Help, Support and Feedback (Tested)

See `BLUEPRINT.md` for full objectives, features, acceptance criteria, and dependencies for every epic.

## Explicit Product Boundaries

- For UNILAG Faculty of Pharmacy students (200L–500L) only.
- No direct messages. Discussions are public via posts and replies.
- No paid materials or marketplace.
- Private community not browseable by unverified users.
- Do not imply official UNILAG/Faculty endorsement unless actually granted.
- Official information must be clearly attributed.
- No anonymous questions in original scope.

## Documentation

- [BLUEPRINT.md](BLUEPRINT.md) — Complete Product Development Blueprint (full source text preserved).
- [AGENTS.md](AGENTS.md) — Mandatory instructions for coding agents.
- [docs/PRD_GUIDE.md](docs/PRD_GUIDE.md) — Product Requirements Document guide.
- [docs/PREREQUISITES.md](docs/PREREQUISITES.md) — Prerequisites and setup expectations.
- [.agents/](.agents/) — Additional agent rules and context.

---

*This groundwork was prepared so that any coding agent can begin building BD-Pharm from a clear, complete, and consistent foundation.*
