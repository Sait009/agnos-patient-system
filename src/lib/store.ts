import { PatientSession, PatientStatus } from '@/types';

const INACTIVITY_MS = 30_000;
const INACTIVE_EXPIRY_MS = 3 * 60_000;   // remove abandoned sessions after 3 min
const SUBMITTED_EXPIRY_MS = 10 * 60_000; // remove submitted sessions after 10 min

class SessionStore {
  private sessions = new Map<string, PatientSession>();

  create(id: string): PatientSession {
    const session: PatientSession = {
      id,
      formData: {},
      status: 'filling',
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
    };
    this.sessions.set(id, session);
    return session;
  }

  get(id: string): PatientSession | undefined {
    return this.sessions.get(id);
  }

  getAll(): PatientSession[] {
    const now = Date.now();
    this.sessions.forEach((s, id) => {
      if (s.status === 'filling' && now - s.lastActivityAt > INACTIVITY_MS) {
        s.status = 'inactive';
      }
      if (s.status === 'inactive' && now - s.lastActivityAt > INACTIVE_EXPIRY_MS) {
        this.sessions.delete(id);
      }
      if (s.status === 'submitted' && now - s.lastActivityAt > SUBMITTED_EXPIRY_MS) {
        this.sessions.delete(id);
      }
    });
    return Array.from(this.sessions.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  update(id: string, patch: { formData?: Partial<PatientSession['formData']>; status?: PatientStatus }): PatientSession | null {
    const session = this.sessions.get(id);
    if (!session) return null;
    if (patch.formData) session.formData = { ...session.formData, ...patch.formData };
    if (patch.status) session.status = patch.status;
    session.lastActivityAt = Date.now();
    return session;
  }

  delete(id: string): void {
    this.sessions.delete(id);
  }
}

const g = globalThis as typeof globalThis & { _store?: SessionStore };
if (!g._store) g._store = new SessionStore();
export const store = g._store;
