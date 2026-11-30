import { request, clearStoredToken } from './apiClient';
import type { AdminSession } from '../types';

const preferenceKey = 'tyrelink_admin_session_v2';
export const ADMIN_EVENT_AUTH = 'tyrelink:admin-auth-changed';
let session: AdminSession | null = null;
let verification: Promise<boolean> | undefined;
let revision = 0;

export function getAdminSession() {
  return session;
}

function publish(value: AdminSession | null) {
  session = value;
  window.dispatchEvent(new Event(ADMIN_EVENT_AUTH));
}

export function saveAdminSession(value: AdminSession) {
  revision++;
  try { localStorage.setItem(preferenceKey, JSON.stringify(value)); } catch {}
  publish(value);
}

export function clearAdminSession() {
  revision++;
  verification = undefined;
  clearStoredToken();
  try { localStorage.removeItem(preferenceKey); } catch {}
  publish(null);
}

export function subscribeAdmin(callback: (value: AdminSession | null) => void) {
  const changed = () => callback(session);
  window.addEventListener(ADMIN_EVENT_AUTH, changed);
  return () => window.removeEventListener(ADMIN_EVENT_AUTH, changed);
}

export function restoreAdminSession(force = false): Promise<boolean> {
  if (verification) return verification;
  let prefs: Partial<AdminSession> | null = null;
  try { prefs = JSON.parse(localStorage.getItem(preferenceKey) || 'null'); } catch {}
  if (!prefs && !force) return Promise.resolve(false);
  const started = revision;
  verification = request<{ authenticated: boolean }>('/v1/admin/verify', { cache: 'no-store' })
    .then(result => {
      if (started !== revision) return Boolean(session);
      if (!result.authenticated) { clearAdminSession(); return false; }
      saveAdminSession({
        username: typeof prefs?.username === 'string' ? prefs.username : 'admin',
        editMode: prefs?.editMode === true,
        loginTime: Number(prefs?.loginTime) || Date.now(),
      });
      return true;
    })
    .catch(() => {
      if (started === revision) clearAdminSession();
      return false;
    });
  const job = verification;
  void job.finally(() => { if (verification === job) verification = undefined; });
  return job;
}

export async function loginAdmin(password: string) {
  clearStoredToken();
  try {
    const res = await request<{ success: boolean; role: string }>('/v1/admin/login', {
      method: 'POST', body: JSON.stringify({ password }),
    });
    return { success: res.success === true, role: res.role, error: '' };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Sign-in unavailable. Please try again.' };
  }
}

export async function logoutAdmin() {
  await request('/v1/admin/logout', { method: 'POST' });
  clearAdminSession();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === preferenceKey && !event.newValue) {
      revision++;
      publish(null);
    }
  });
  window.addEventListener('tyrelink:session-expired', clearAdminSession);
}
