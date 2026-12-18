import * as SecureStore from 'expo-secure-store';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { ApiError, type ProfileUpdate, api, setAuthToken } from './api';
import type { CodeSent, Need, User } from './types';

const TOKEN_KEY = 'romoa.token';

/** An admin who typed the right password and now has to type the code we emailed. Kept in memory only. */
export interface AdminStep {
  token: string;
  email: string;
  name: string;
  resendAfter: number;
}

interface AuthState {
  ready: boolean;
  user: User | null;
  adminStep: AdminStep | null;
  /** The signed-in user's needs, or the needs picked before signing in. */
  needs: Need[];
  /** Resolves to 'admin_code' when an admin still has to type the emailed code (open /admin-check). */
  signIn: (email: string, password: string) => Promise<'ok' | 'admin_code'>;
  adminVerify: (code: string) => Promise<void>;
  adminResend: () => Promise<CodeSent>;
  cancelAdmin: () => void;
  signUp: (body: { email: string; password: string; full_name: string; account: 'traveller' | 'business' }) => Promise<void>;
  signOut: () => Promise<void>;
  setNeeds: (needs: Need[]) => Promise<void>;
  /** Save onboarding answers or profile fields. */
  updateProfile: (body: ProfileUpdate) => Promise<User>;
  verifyEmail: (code: string) => Promise<User>;
  resendCode: () => Promise<CodeSent>;
  changeEmail: (email: string) => Promise<User>;
  /** Forgot password, step 2: the emailed code and a new password. Signs you in. */
  resetPassword: (email: string, code: string, password: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [guestNeeds, setGuestNeeds] = useState<Need[]>([]);
  const [adminStep, setAdminStep] = useState<AdminStep | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        if (token) {
          setAuthToken(token);
          const me = await api.me();
          if (alive) setUser(me);
        }
      } catch (e) {
        // A rejected token means signing in again; a network error keeps the token for next time.
        if (e instanceof ApiError && e.status === 401) {
          setAuthToken(null);
          await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
        }
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const adopt = useCallback(
    async (token: string, signedIn: User) => {
      setAuthToken(token);
      await SecureStore.setItemAsync(TOKEN_KEY, token);
      // Needs picked before signing in carry over if the account has none yet.
      if (signedIn.needs.length === 0 && guestNeeds.length > 0) {
        try {
          signedIn = await api.updateMe({ needs: guestNeeds });
        } catch {
          // Not critical: the user can set them again in Profile.
        }
      }
      setUser(signedIn);
    },
    [guestNeeds],
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const out = await api.login(email, password);
      if (out.needs_code) {
        setAdminStep({ token: out.access_token, email: out.user.email, name: out.user.full_name, resendAfter: out.resend_after_seconds ?? 45 });
        return 'admin_code' as const;
      }
      await adopt(out.access_token, out.user);
      return 'ok' as const;
    },
    [adopt],
  );

  const adminVerify = useCallback(
    async (code: string) => {
      if (!adminStep) throw new ApiError(401, 'step_expired', 'That took too long. Please log in again.');
      const out = await api.adminVerify(adminStep.token, code);
      setAuthToken(out.access_token);
      await SecureStore.setItemAsync(TOKEN_KEY, out.access_token);
      setAdminStep(null);
      setUser(out.user);
    },
    [adminStep],
  );

  const adminResend = useCallback(async () => {
    if (!adminStep) throw new ApiError(401, 'step_expired', 'That took too long. Please log in again.');
    return api.adminResend(adminStep.token);
  }, [adminStep]);

  const cancelAdmin = useCallback(() => setAdminStep(null), []);

  const signUp = useCallback(
    async (body: { email: string; password: string; full_name: string; account: 'traveller' | 'business' }) => {
      const out = await api.register(body);
      await adopt(out.access_token, out.user);
    },
    [adopt],
  );

  const signOut = useCallback(async () => {
    setAuthToken(null);
    setUser(null);
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
  }, []);

  const setNeeds = useCallback(
    async (needs: Need[]) => {
      if (!user) {
        setGuestNeeds(needs);
        return;
      }
      const previous = user;
      setUser({ ...user, needs }); // update the screen at once
      try {
        setUser(await api.updateMe({ needs }));
      } catch (e) {
        setUser(previous);
        throw e;
      }
    },
    [user],
  );

  const updateProfile = useCallback(async (body: ProfileUpdate) => {
    const next = await api.updateMe(body);
    setUser(next);
    return next;
  }, []);

  const verifyEmail = useCallback(async (code: string) => {
    const next = await api.verifyEmail(code);
    setUser(next);
    return next;
  }, []);

  const resendCode = useCallback(() => api.resendCode(), []);

  const changeEmail = useCallback(async (email: string) => {
    const next = await api.changeEmail(email);
    setUser(next);
    return next;
  }, []);

  const resetPassword = useCallback(
    async (email: string, code: string, password: string) => {
      const out = await api.resetPassword(email, code, password);
      await adopt(out.access_token, out.user);
    },
    [adopt],
  );

  const value = useMemo<AuthState>(
    () => ({
      ready,
      user,
      adminStep,
      needs: user ? user.needs : guestNeeds,
      signIn,
      adminVerify,
      adminResend,
      cancelAdmin,
      signUp,
      signOut,
      setNeeds,
      updateProfile,
      verifyEmail,
      resendCode,
      changeEmail,
      resetPassword,
    }),
    [ready, user, adminStep, guestNeeds, signIn, adminVerify, adminResend, cancelAdmin, signUp, signOut, setNeeds, updateProfile, verifyEmail, resendCode, changeEmail, resetPassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
