# Agnos Patient Registration System

A real-time patient registration and staff monitoring system built as a Front-end Developer candidate assignment for Agnos Health.

---

## Overview

The system consists of two views:

| View | Route | Description |
|------|-------|-------------|
| **Patient Form** | `/patient` | Patients fill in their personal information |
| **Staff Dashboard** | `/staff` | Staff monitor all active patient sessions in real-time |

Both views communicate instantly via the **BroadcastChannel API** — no polling, no WebSocket server required.

---

## Tech Stack

- **Next.js 16.2.6** — App Router, Server Components, API Routes
- **TypeScript** — End-to-end type safety
- **Tailwind CSS v4** — Utility-first styling (`@import "tailwindcss"` syntax)
- **BroadcastChannel API** — Same-browser real-time communication
- **uuid** — Session ID generation

---

## Setup Instructions

### Prerequisites

- Node.js 18+
- npm / yarn / pnpm

### Install & Run

```bash
# Install dependencies
npm install

# Start development server (Turbopack)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Recommended Testing Setup

Open **two browser tabs side by side**:
- Tab 1 → `http://localhost:3000/patient`
- Tab 2 → `http://localhost:3000/staff`

Watch the Staff Dashboard update in real-time as you type in the Patient Form.

---

## Features

### Core Features

- **Patient Registration Form** with 13 fields across 3 sections:
  - Personal Information (name, date of birth, gender, language, nationality, religion)
  - Contact Information (phone, email, address)
  - Emergency Contact (name, relationship)
- **Client-side validation** with inline error messages on blur/submit
- **Staff Dashboard** showing all active sessions with status badges, progress bars, and field data

### Bonus Features

#### 1. Lazy Status Activation
When a patient opens the form, their status appears as **Inactive** on the Staff Dashboard. Status changes to **Filling** only when the patient clicks/focuses on any form field for the first time. This more accurately reflects true intent to fill.

#### 2. Event-Driven Real-Time Sync (No Polling)
Updates flow from Patient → Staff exclusively via `BroadcastChannel`. The Staff Dashboard makes a single API call on mount to load existing sessions, then all subsequent changes (new session, field updates, submit, close) are pushed as events — no interval timers, no repeated fetches.

#### 3. Session Lifecycle Management

| Event | Behavior |
|-------|----------|
| Patient opens form | Session created, broadcast to staff as `inactive` |
| Patient focuses first field | Status → `filling`, broadcast to staff |
| Patient types (debounced 300 ms) | Form data synced to server + broadcast |
| Patient submits | Status → `submitted`, session preserved for 10 minutes |
| Patient closes tab | Session deleted via `keepalive` fetch |
| Patient navigates away (SPA) | Session deleted + broadcast `delete` event |
| No activity for 30 seconds | Status → `inactive` (detected on server `getAll`) |
| Inactive for 3 minutes | Session auto-removed from server |

#### 4. Session Persistence Across Refreshes
Session ID stored in `sessionStorage`. On page reload, the client verifies the session still exists on the server (GET) before reusing it — preventing stale IDs from causing 404 errors after server hot-reload.

#### 5. React StrictMode Safety
Session creation uses `AbortController`. In development, React StrictMode mounts components twice; the `abort()` in the first cleanup cancels the in-flight `POST /api/sessions`, so only one session is ever created per page visit.

#### 6. Live "Last Activity" Timestamps
Staff Dashboard shows relative timestamps ("just now", "30s ago", "2m ago") that refresh every 10 seconds without re-fetching from the server.

#### 7. Form Completion Progress Bar
Each session card shows a progress bar (0–100%) based on how many of the 13 fields have been filled, updating live as the patient types.

---

## Project Structure

```
src/
├── app/
│   ├── page.tsx                    # Home / landing page
│   ├── layout.tsx                  # Root layout
│   ├── globals.css                 # Global styles + Tailwind import
│   ├── patient/
│   │   └── page.tsx                # Patient Registration Form
│   ├── staff/
│   │   └── page.tsx                # Staff Dashboard
│   └── api/
│       └── sessions/
│           ├── route.ts            # GET /api/sessions, POST /api/sessions
│           └── [id]/
│               └── route.ts        # GET, PATCH, DELETE /api/sessions/:id
├── lib/
│   └── store.ts                    # In-memory session store (singleton)
└── types/
    └── index.ts                    # Shared TypeScript types
```

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/sessions` | List all sessions (auto-expires stale ones) |
| `POST` | `/api/sessions` | Create a new session |
| `GET` | `/api/sessions/:id` | Get a single session |
| `PATCH` | `/api/sessions/:id` | Update `formData` and/or `status` |
| `DELETE` | `/api/sessions/:id` | Remove a session |
