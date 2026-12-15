# ScopeGuard — Intelligent Scope Creep Detection & Project Requirement Management System

ScopeGuard is a full-stack **MERN (MongoDB, Express, React, Node.js)** enterprise web application built to prevent uncontrolled scope expansion ("scope creep") in software projects. It connects **requirements, immutable scope baselines, change requests, 3-dimension impact analysis, approval workflows, Kanban task execution, real-time notifications, analytics, PDF/CSV reporting, and append-only audit logs** into one cohesive governance workflow.

---

## Table of Contents
1. [Core Capabilities & Business Rules](#core-capabilities--business-rules)
2. [User Roles & Permissions](#user-roles--permissions)
3. [Technology Stack](#technology-stack)
4. [Project Folder Structure](#project-folder-structure)
5. [Prerequisites & Local Setup](#prerequisites--local-setup)
6. [Seed Data & Demo Credentials](#seed-data--demo-credentials)
7. [External AI Integration vs. Rule-Based Fallback](#external-ai-integration-vs-rule-based-fallback)
8. [REST API Reference](#rest-api-reference)
9. [Running Automated Tests](#running-automated-tests)
10. [End-to-End Verification Walkthrough](#end-to-end-verification-walkthrough)

---

## Core Capabilities & Business Rules

### 1. Immutable Scope Baseline (`ScopeBaselines`)
- Once initial project requirements are defined, the **Project Manager** or **Admin** approves and locks **Scope Baseline v1**.
- The baseline captures a permanent snapshot of approved requirements, total estimated baseline effort (hours), baseline budget, and baseline deadline.
- **Immutability rule:** Mongoose pre-hooks reject any update or delete operations on `ScopeBaseline` documents. Subsequent requirement changes never overwrite the original baseline—they go through Change Requests and create new `RequirementVersion` snapshots.

### 2. Scope Creep Detection & Calculation Rules
ScopeGuard automatically classifies and tracks 6 change types:
- `New Feature Addition`
- `Requirement Expansion`
- `Requirement Modification`
- `Requirement Removal`
- `Deadline Extension`
- `Budget Expansion`

**Scope Growth Formula:**
```text
Scope Growth Percentage = ((Current Approved Scope Effort − Baseline Scope Effort) / Baseline Scope Effort) × 100
```
- **Pending and Rejected** change requests **never** increase current approved scope.
- Only **Approved** (or **Implemented**) changes contribute to current approved scope.
- **Approved Requirement Removals** reduce current approved scope effort.
- When `Baseline Scope Effort === 0` or no baseline is locked, division by zero is avoided and ScopeGuard displays `N/A`.
- Crossing the project's `highCreepThresholdPct` (default `25%`) triggers a `HIGH_SCOPE_CREEP` notification to the Project Manager.

### 3. Impact Analysis Engine (`Time / Cost / Resources`)
When a Change Request is submitted or estimated by a Developer, ScopeGuard computes:
- `Additional effort = New estimated effort − Existing estimated effort`
- `Additional cost = Additional effort × Project hourly development rate`
- `Revised budget = Current project budget + Additional cost`
- **Schedule Delay Estimation:** Uses active project developer count, weekly capacity (`weeklyCapacityHours`), open task backlog hours, and a parallelizability factor (`0.65`–`1.0`) rather than naively dividing hours by 8.
- **Estimation Warnings:** If no developer estimate is recorded yet or zero active developers are assigned, ScopeGuard displays explicit warnings instead of inventing precision.
- **Impact Classification:** Classifies requests as `Low`, `Medium`, `High`, or `Critical` with a plain-English rationale.

### 4. Append-Only Audit Trail & Requirement Versioning
- `AuditLog` documents block `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne`, and `deleteMany` at the schema level.
- Every baseline lock, requirement edit, CR submission/estimation/approval/rejection, task transition, and admin setting update writes a permanent record with `previousValue`, `newValue`, `userId`, and `timestamp`.

### 5. Real-Time Notifications, Kanban & Exports
- **Socket.IO** pushes real-time notifications to connected users' private rooms (`user:<id>`).
- **Kanban Board** supports drag-and-drop transitions (`@dnd-kit/core`) across `To Do`, `In Progress`, `In Review`, `Completed`, and `Blocked`.
- **7 Audit-Ready Reports** (`summary`, `scope`, `changes`, `scope-creep`, `budget-impact`, `requirement-history`, `progress`) exportable as live **PDF** (`pdfkit`) and **CSV** files.

---

## User Roles & Permissions

| Role | Capabilities |
| :--- | :--- |
| **Admin** | Manage all users (roles, active status), system settings (default hourly rate, creep threshold, self-registration), all projects, and system-wide analytics. |
| **Project Manager** | Create/edit assigned projects, define requirements, lock immutable Scope Baselines, review/approve/reject Change Requests, create/assign tasks, and export reports. |
| **Developer** | View assigned projects & approved requirements, submit technical effort estimates on Change Requests, update task statuses & log hours on Kanban/Tasks, report blockers, and comment. |
| **Client** | View assigned projects, submit new feature / change requests (with optional file attachments), view impact & status updates, and participate in project discussions. |

Project-level access is strictly enforced on the backend (`server/middleware/projectAccess.js`) across all endpoints.

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router v7, Axios, Recharts, Lucide React, `@dnd-kit/core`, `socket.io-client`
- **Backend:** Node.js, Express.js, Mongoose (MongoDB), JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `express-rate-limit`, `multer`, `pdfkit`, `socket.io`
- **Database:** MongoDB (10 core collections + `SystemSettings`)

---

## Project Folder Structure

```text
scopeguard/
├── .env.example                 # Root environment template
├── package.json                 # Root helper scripts
├── README.md                    # Complete project guide (this file)
├── client/                      # React + Vite frontend
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   └── src/
│       ├── components/          # Modal, ConfirmDialog, StatusBadge, AIAnalysisPanel, ProtectedRoute
│       ├── context/             # AuthContext, NotificationContext (Socket.IO)
│       ├── layouts/             # AppLayout (responsive sidebar, top bar, notifications, profile)
│       ├── pages/               # 4 Public pages + 18 Authenticated pages
│       ├── services/            # Axios client with JWT interceptor
│       └── utils/               # Date, currency, and error formatters
└── server/                      # Node.js + Express backend
    ├── .env.example
    ├── app.js                   # Express app (routes, security middleware, error handler)
    ├── server.js                # HTTP + Socket.IO entrypoint
    ├── config/db.js             # MongoDB connection
    ├── controllers/             # Auth, Project, Requirement, CR, Task, Analytics, Report, AI, Admin
    ├── middleware/              # auth, projectAccess, upload (Multer), errorHandler
    ├── models/                  # User, Project, Requirement, ScopeBaseline, ChangeRequest, RequirementVersion, Task, Notification, AuditLog, Comment, SystemSetting
    ├── routes/                  # Modular Express routers
    ├── seeders/seed.js          # Realistic demo dataset seeder
    ├── services/                # scopeCalculationService, impactAnalysisService, aiAnalysisService, auditService, notificationService
    ├── tests/api.test.js        # End-to-end Node integration test suite
    └── utils/                   # ApiError, sanitize, csvExport, pdfExport
```

---

## Prerequisites & Local Setup

### Prerequisites
- **Node.js** v18+ (tested with v22.19.0)
- **npm** v9+
- **MongoDB** running locally (`mongodb://127.0.0.1:27017/scopeguard`) or a MongoDB Atlas URI

### Step 1: Install Dependencies
From the `scopeguard/` root directory:
```bash
npm run install:all
```

### Step 2: Configure Environment Variables
Ensure `server/.env` exists (a development `.env` is pre-created for local testing; review `server/.env.example` for production):
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/scopeguard
JWT_SECRET=replace_with_a_strong_random_secret_in_production
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
AI_PROVIDER=none
OPENAI_API_KEY=
GEMINI_API_KEY=
DEFAULT_HOURLY_RATE=85
HIGH_SCOPE_CREEP_THRESHOLD_PCT=25
```
> **Security Note:** Never commit production secrets or reuse development credentials outside local development.

### Step 3: Seed Sample Data
Populate MongoDB with 8 users, 3 projects (`E-commerce Application`, `Hospital Management System`, `Online Learning Platform`), 3 immutable baselines, 20 requirements, 10 change requests, 15 tasks, audit logs, and notifications:
```bash
npm run seed
```

### Step 4: Run Backend & Frontend
Open two terminals in `scopeguard/`:
- **Terminal 1 (Backend API + Socket.IO on port 5000):**
  ```bash
  npm run dev:server
  ```
- **Terminal 2 (Frontend Vite dev server on port 5173):**
  ```bash
  npm run dev:client
  ```
Open `http://localhost:5173` in your browser.

---

## Seed Data & Demo Credentials

> **Development-only credentials:** Password for all seeded accounts is `DemoPass123!` (can be overridden via `SEED_DEMO_PASSWORD` before running `npm run seed`).

| Role | Name | Email | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | Elena Vance | `admin@scopeguard.dev` | `DemoPass123!` |
| **Project Manager 1** | Marcus Chen | `pm1@scopeguard.dev` | `DemoPass123!` |
| **Project Manager 2** | Priya Nair | `pm2@scopeguard.dev` | `DemoPass123!` |
| **Developer 1** | Liam OConnor | `dev1@scopeguard.dev` | `DemoPass123!` |
| **Developer 2** | Sofia Rodriguez | `dev2@scopeguard.dev` | `DemoPass123!` |
| **Developer 3** | Arjun Patel | `dev3@scopeguard.dev` | `DemoPass123!` |
| **Client 1** | Claire Sterling | `client1@scopeguard.dev` | `DemoPass123!` |
| **Client 2** | David Kim | `client2@scopeguard.dev` | `DemoPass123!` |

The Login page also includes one-click quick-fill buttons for each role.

---

## External AI Integration vs. Rule-Based Fallback

ScopeGuard provides advisory requirement quality analysis (`POST /api/ai/analyze-requirement`) covering:
1. Clarity analysis (flags vague terms like *"fast"*, *"user-friendly"*, *"etc."*, *"TBD"*)
2. Completeness analysis (checks acceptance criteria, actor, effort, and constraints)
3. Duplicate detection (token similarity against existing project requirements)
4. Semantic similarity (related requirements in the same project)
5. Change impact module suggestions
6. Testable requirement improvement suggestions
7. Scope creep risk assessment

- **By default (`AI_PROVIDER=none`):** ScopeGuard runs a deterministic **Rule-Based Fallback Analyzer** and explicitly labels every response in the UI as `"Rule-Based Fallback Analyzer (External AI API not configured)"`.
- **To enable External AI:** Set `AI_PROVIDER=openai` (with `OPENAI_API_KEY`) or `AI_PROVIDER=gemini` (with `GEMINI_API_KEY`) in `server/.env` and restart the server. All API keys remain strictly on the backend.
- **Advisory Guarantee:** Automated analysis never approves or rejects any requirement or change request.

---

## REST API Reference

| Area | Endpoints |
| :--- | :--- |
| **Auth & Users** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/users`, `PUT /api/users/:id` |
| **Projects & Baselines** | `GET /api/projects`, `POST /api/projects`, `GET /api/projects/:id`, `PUT /api/projects/:id`, `DELETE /api/projects/:id`, `POST /api/projects/:id/baseline`, `GET /api/projects/:id/baselines`, `GET /api/projects/:id/comments`, `POST /api/projects/:id/comments` |
| **Requirements** | `GET /api/requirements`, `GET /api/projects/:id/requirements`, `POST /api/projects/:id/requirements`, `GET /api/requirements/:id`, `PUT /api/requirements/:id`, `DELETE /api/requirements/:id`, `GET /api/requirements/:id/versions` |
| **Change Requests** | `GET /api/change-requests`, `POST /api/change-requests`, `GET /api/change-requests/:id`, `PUT /api/change-requests/:id`, `POST /api/change-requests/:id/analyze`, `POST /api/change-requests/:id/approve`, `POST /api/change-requests/:id/reject` |
| **Impact & Analytics** | `GET /api/projects/:id/impact-summary`, `GET /api/projects/:id/analytics`, `GET /api/dashboard/summary`, `GET /api/audit-logs` |
| **Tasks** | `GET /api/tasks`, `GET /api/projects/:id/tasks`, `POST /api/projects/:id/tasks`, `PUT /api/tasks/:id`, `DELETE /api/tasks/:id` |
| **Notifications** | `GET /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all` |
| **Reports (JSON/CSV/PDF)** | `GET /api/projects/:id/reports/summary`, `GET /api/projects/:id/reports/scope`, `GET /api/projects/:id/reports/changes`, `GET /api/projects/:id/reports/:reportType?format=pdf\|csv` |
| **AI & Admin** | `POST /api/ai/analyze-requirement`, `GET /api/admin/settings`, `PUT /api/admin/settings` |

---

## Running Automated Tests

The backend includes an end-to-end integration test suite (`server/tests/api.test.js`) using Node's built-in test runner against a dedicated `scopeguard_test` database:

```bash
npm run test:server
```

It validates:
- User registration, login, and JWT authentication
- Role-based permissions & project-level access control (403 checks)
- Project creation, requirement creation, and immutable Scope Baseline locking (plus 409 conflict on re-lock)
- Change Request submission and verification that **pending & rejected CRs do not modify approved scope**
- Developer effort estimation & 3-dimension Impact Analysis calculations
- PM approval updating revised scope, requirement versions, project budget, and Scope Growth %
- Rule-based fallback AI quality analyzer
- Task creation, updates, notifications, dashboard analytics, audit trail, CSV export, and binary PDF export

---

## End-to-End Verification Walkthrough

1. Sign in as **Project Manager** (`pm1@scopeguard.dev`).
2. Create a new project in **Projects Overview**, add initial requirements in **Requirements**, and click **Approve & Lock Baseline** in **Project Workspace**.
3. Sign in as **Client** (`client1@scopeguard.dev`), open **Change Requests**, and submit a new feature request. Notice in **Scope Creep Monitor** that approved scope effort has **not** increased yet.
4. Sign in as **Developer** (`dev1@scopeguard.dev`), open the Change Request, and submit an effort estimate. Inspect the **Impact Analysis Engine** calculations (time, cost, resources).
5. Sign in back as **Project Manager**, open the Change Request, and click **Approve Change** (or **Reject Change**).
6. Verify updated scope growth in **Scope Creep Monitor**, new requirement version in **Requirement Details**, new entry in **Audit History**, updated charts in **Analytics**, and download a PDF/CSV **Scope Creep Analysis Report** from **Reports**.
