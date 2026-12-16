import type { User } from '../types';

export const POS_AUTH_SESSION_KEY = 'doghut_pos_auth_session_v1';
export const POS_AUTH_LOCAL_KEY = 'doghut_pos_auth_remember_v1';

export interface PosLoginResult {
  ok: boolean;
  user?: User;
  error?: string;
}

/**
 * Verifies a POS operator login either against a selected user or by matching a unique 4-digit PIN.
 */
export function verifyStaffPinLogin(
  users: User[],
  selectedUserId: string | null | undefined,
  pinInput: string
): PosLoginResult {
  const cleanPin = pinInput.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return { ok: false, error: 'Please enter a valid 4-digit staff PIN.' };
  }

  if (selectedUserId) {
    const target = users.find((u) => u.id === selectedUserId);
    if (!target) {
      return { ok: false, error: 'Selected operator account not found.' };
    }
    if (target.pin !== cleanPin) {
      return { ok: false, error: `Incorrect PIN for ${target.name}.` };
    }
    return { ok: true, user: target };
  }

  const matched = users.find((u) => u.pin === cleanPin);
  if (!matched) {
    return { ok: false, error: 'No staff operator matches that PIN.' };
  }
  return { ok: true, user: matched };
}

export function getStoredPosAuthUserId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return (
      window.sessionStorage.getItem(POS_AUTH_SESSION_KEY) ||
      window.localStorage.getItem(POS_AUTH_LOCAL_KEY) ||
      null
    );
  } catch {
    return null;
  }
}

export function savePosAuthUserId(userId: string, rememberTerminal = true): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(POS_AUTH_SESSION_KEY, userId);
    if (rememberTerminal) {
      window.localStorage.setItem(POS_AUTH_LOCAL_KEY, userId);
    } else {
      window.localStorage.removeItem(POS_AUTH_LOCAL_KEY);
    }
  } catch {}
}

export function clearPosAuthUserId(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(POS_AUTH_SESSION_KEY);
    window.localStorage.removeItem(POS_AUTH_LOCAL_KEY);
  } catch {}
}
