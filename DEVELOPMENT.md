# Development Planning Documentation

---

## Project Structure

```
src/
├── app/                            # Next.js App Router
│   ├── page.tsx                    # Home / landing page (route: /)
│   ├── layout.tsx                  # Root layout — HTML shell, font, metadata
│   ├── globals.css                 # Tailwind v4 import + global styles
│   │
│   ├── patient/
│   │   └── page.tsx                # Patient Registration Form (route: /patient)
│   │                               # All form state, validation, session lifecycle
│   │
│   ├── staff/
│   │   └── page.tsx                # Staff Dashboard (route: /staff)
│   │                               # Session list, stat cards, real-time listener
│   │
│   └── api/
│       └── sessions/
│           ├── route.ts            # Collection endpoint
│           │                       # GET  → list all (with auto-expiry)
│           │                       # POST → create new session
│           └── [id]/
│               └── route.ts        # Item endpoint
│                                   # GET    → fetch single session
│                                   # PATCH  → update formData / status
│                                   # DELETE → remove session
│
├── lib/
│   └── store.ts                    # SessionStore class (singleton via globalThis)
│                                   # Survives Next.js hot-reload in development
│
└── types/
    └── index.ts                    # Shared types: PatientSession, PatientFormData,
                                    # PatientStatus — imported by both pages and API
```

### Key Design Choices

- **App Router only** — No Pages Router. Each page is a Server Component shell wrapping a `"use client"` component where interactivity is needed.
- **In-memory store on `globalThis`** — Chosen to keep the project self-contained (no database required). Attaching to `globalThis` prevents data loss on hot-reload because Node.js module cache is busted on each file save, but `globalThis` persists for the lifetime of the process.
- **Types in a shared `types/` directory** — Both frontend pages and API routes import from `@/types`, ensuring the shape of a `PatientSession` is never duplicated or mismatched.

---

## Design

### Responsive Breakpoints

| Breakpoint | Patient Form | Staff Dashboard |
|------------|-------------|-----------------|
| Mobile (`< sm`) | Single-column fields, full-width button | Single-column session cards |
| Tablet (`sm`) | Two-column field grid within sections | Single-column cards, 2-column stat grid |
| Desktop (`lg+`) | Same as tablet | Two-column session card grid, 4-column stat grid |

### UI/UX Decisions

**Color & Status System**

Three status states each have a distinct color token used consistently in badges and stat cards:

| Status | Color | Meaning |
|--------|-------|---------|
| `inactive` | Amber | Session opened but patient has not started typing |
| `filling` | Blue | Patient is actively interacting with the form |
| `submitted` | Green | Form successfully submitted |

This palette was chosen to be immediately scannable — warm/amber for "needs attention", cool/blue for "in progress", green for "done".

**Progressive Disclosure of Errors**

Validation errors appear only after a field is blurred (`touched` state), except on submit which marks all fields touched at once. This avoids showing red error states before the patient has had a chance to type anything, which is a common frustration point in medical forms.

**Debounced Sync (300 ms)**

Syncing on every keystroke would flood the server and the staff dashboard. A 300 ms debounce means that fast typists produce at most one update per word, while still feeling live to the staff observer.

**Lazy `filling` Status**

The patient's status starts as `inactive` and only transitions to `filling` on the first focus event. This prevents a "false active" signal to staff when a patient has the form open but has not begun filling it out.

**Card-Based Session Layout**

Each patient session is a self-contained card with name, status badge, last-activity timestamp, completion progress bar, and all 13 field values. Staff can scan multiple patients at a glance without drilling into sub-pages.

---

## Component Architecture

### `src/app/patient/page.tsx`

**Purpose:** The patient-facing registration form. Manages all form state locally and syncs to the server.

| Concern | Implementation |
|---------|---------------|
| Form state | `useState<PatientFormData>` — single flat object for all 13 fields |
| Validation | Pure `validate(data)` function returning a `Partial<Record<keyof PatientFormData, string>>` |
| Touched tracking | Separate `touched` state map — errors render only for touched fields |
| Session ID | Dual storage: `useState` for renders, `useRef` (sessionIdRef) for closures/event handlers |
| Debounced sync | `useCallback`-wrapped `syncToServer` using a `debounceRef` timer |
| BroadcastChannel | `channelRef` — opened on mount, closed on unmount |
| Tab-close cleanup | `beforeunload` listener with `keepalive: true` fetch |
| SPA-nav cleanup | Third `useEffect` return — creates a fresh throwaway `BroadcastChannel` to broadcast the `delete` event after `channelRef` is already closed |
| StrictMode safety | `AbortController` passed to all `fetch` calls in `init()` — first mount's abort cancels the POST, second mount's POST completes normally |
| Submit guard | `submittedRef` — prevents the cleanup effects from deleting a successfully submitted session |
| First-focus activation | `activatedRef` — ensures `handleFocus` only PATCHes `status: "filling"` once per session |

**Effect registration order (important for cleanup):**
1. Effect 1 — session init + BroadcastChannel open → cleanup: abort controller + close channel
2. Effect 2 — `beforeunload` listener → cleanup: remove listener
3. Effect 3 — SPA unmount cleanup → runs after Effect 1 cleanup, so uses a fresh channel

### `src/app/staff/page.tsx`

**Purpose:** The staff-facing monitoring dashboard. Read-only — never writes to the server.

| Component | Purpose |
|-----------|---------|
| `StaffPage` | Root component — fetches sessions on mount, listens to BroadcastChannel, holds all state |
| `SessionCard` | Renders one patient session: name, status badge, progress bar, field grid |
| `StatCard` | One of four summary counters (total, filling, inactive, submitted) |
| `StatusBadge` | Colored pill with icon — reused in `SessionCard` header |
| `useTimeAgo(ts)` | Custom hook — returns a human-readable relative time string, refreshes every 10 s via `setInterval` |
| `timeAgo(ts)` | Pure helper function — converts a Unix timestamp to "just now / Xs ago / Xm ago / Xh ago" |

**State shape:**
```typescript
const [sessions, setSessions] = useState<PatientSession[]>([]);
const [isLive, setIsLive]     = useState(false);
```

`isLive` drives the "Live" / "Connecting…" indicator in the header. It is set `true` once the initial fetch resolves and on every `update` message received.

### `src/lib/store.ts` — `SessionStore`

| Method | Behaviour |
|--------|-----------|
| `create(id)` | Initialises a session with `status: "filling"` and `lastActivityAt: now` |
| `get(id)` | Raw map lookup, returns `undefined` if not found |
| `getAll()` | Iterates all sessions, applies inactivity/expiry rules, returns sorted array |
| `update(id, patch)` | Merges `formData`, optionally sets `status`, always bumps `lastActivityAt` |
| `delete(id)` | Removes from map; used by `DELETE /api/sessions/:id` |

**Auto-expiry rules (applied inside `getAll`):**

```
filling  → inactive   after 30 s of no PATCH
inactive → deleted    after 3 min
submitted → deleted   after 10 min
```

---

## Real-Time Synchronization Flow

The system uses the **BroadcastChannel API** — a browser-native pub/sub bus that works across same-origin tabs and windows with no server involvement.

### Channel Name

All participants use the channel name `"agnos-patient"`.

### Message Types

```typescript
// Sent by patient page on: session open, first focus, each debounced PATCH, submit
{ type: "update"; sessionId: string; formData: Partial<PatientFormData>; status: PatientStatus }

// Sent by patient page on: tab close cleanup (SPA navigation)
{ type: "delete"; sessionId: string }
```

### Flow Diagram

```
Patient Tab                          Server (in-memory)         Staff Tab
──────────────────────────────────────────────────────────────────────────

1. Mount
   POST /api/sessions ──────────────► create session
   ◄── { id, status: "filling" } ────
   BC.postMessage(update, inactive) ──────────────────────────► setSessions([new])
                                                                 badge: Inactive

2. First field focus
   PATCH /api/sessions/:id ─────────► status = "filling"
   BC.postMessage(update, filling) ───────────────────────────► setSessions(update)
                                                                 badge: Filling

3. Typing (debounced 300 ms)
   PATCH /api/sessions/:id ─────────► formData merged
   BC.postMessage(update, filling) ───────────────────────────► setSessions(update)
                                                                 progress bar moves

4. Submit
   PATCH /api/sessions/:id ─────────► status = "submitted"
   BC.postMessage(update, submitted) ─────────────────────────► setSessions(update)
                                                                 badge: Submitted

5a. Tab / window closed
    fetch DELETE keepalive ──────────► session removed
    (no BC message — tab is closing)

5b. SPA navigation (Next.js Link)
    fetch DELETE ────────────────────► session removed
    new BC → postMessage(delete) → close ──────────────────────► setSessions(filter)
```

### Why BroadcastChannel Instead of Polling or WebSocket

| Approach | Why not used |
|----------|-------------|
| **Polling (setInterval)** | Wastes network on unchanged data; creates unnecessary server load; adds up to `interval` ms latency |
| **WebSocket / SSE** | Requires a persistent server connection; overkill for same-browser communication; not available in Next.js API routes without a custom server |
| **BroadcastChannel** | Zero server involvement; sub-millisecond delivery; built into all modern browsers; perfect for same-origin multi-tab scenarios |

### Edge Cases Handled

| Scenario | Solution |
|----------|----------|
| Staff opens dashboard before any patient | Initial `GET /api/sessions` returns `[]`; BroadcastChannel picks up the next patient open |
| Patient refreshes the tab | `sessionStorage` preserves the ID; GET verifies it still exists on the server before reuse |
| Server restarts (hot-reload) | Stored session ID is verified via GET; if 404, a new session is created |
| React StrictMode double-mount | `AbortController` cancels the first POST; only the second mount's POST completes |
| BroadcastChannel closed before SPA cleanup | SPA unmount effect instantiates a throwaway channel, posts the `delete` message, then immediately closes it |
| Submitted session should not be deleted on navigate | `submittedRef.current = true` is set before `setSubmitted(true)`; both cleanup effects check this flag |
