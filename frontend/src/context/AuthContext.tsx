"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { advanceSessionGeneration, ApiError, authLogin, authLogout, getMe, subscribeToSessionExpiry } from "../api/api";
import { clearTableViews } from "../components/club/tableView";
import { clearPendingPayments } from "../components/fees/paymentRecovery";
import { getAccountContext } from "../api/club";
import { mapErrorToMessage } from "../api/errorMapper";
import type { LoginRequest, UserResponse } from "../api/types";
import type { AuthContextValue, AuthState } from "./AuthContextTypes";

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const signedOut: AuthState = { user: null, context: null, loading: false, initialized: true, sessionError: null };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null, context: null, loading: true, initialized: false, sessionError: null,
  });
  const sequence = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);

  const loadUser = useCallback(async (ticket: number, authenticatedUser?: UserResponse) => {
    let user = authenticatedUser ?? null;
    try {
      user ??= await getMe();
      if (ticket !== sequence.current) return;
      const context = await getAccountContext();
      if (ticket === sequence.current) {
        setState({ user, context, loading: false, initialized: true, sessionError: null });
      }
    } catch (error: unknown) {
      if (ticket !== sequence.current) return;
      if (error instanceof ApiError && error.status === 401) {
        setState(signedOut);
      } else {
        setState((previous) => ({
          ...previous, user, context: null, loading: false, initialized: true, sessionError: mapErrorToMessage(error),
        }));
      }
    }
  }, []);

  useEffect(() => {
    const ticket = ++sequence.current;
    void loadUser(ticket);
    return () => { sequence.current += 1; };
  }, [loadUser]);

  useEffect(() => {
    if (state.initialized && !state.user && !state.sessionError) {
      clearPendingPayments();
      clearTableViews();
    }
  }, [state.initialized, state.user, state.sessionError]);

  const refreshUser = useCallback(async () => {
    advanceSessionGeneration();
    const ticket = ++sequence.current;
    setState((previous) => ({ ...previous, loading: true, sessionError: null }));
    await loadUser(ticket);
  }, [loadUser]);

  useEffect(() => {
    const unsubscribe = subscribeToSessionExpiry(() => {
      sequence.current += 1;
      setState(signedOut);
    });
    const broadcast = typeof window.BroadcastChannel === "function" ? new BroadcastChannel("club-session") : null;
    channel.current = broadcast;
    if (broadcast) broadcast.onmessage = () => { void refreshUser(); };
    const restore = (event: PageTransitionEvent) => { if (event.persisted) void refreshUser(); };
    const visible = () => { if (document.visibilityState === "visible") void refreshUser(); };
    window.addEventListener("pageshow", restore);
    if (!broadcast) document.addEventListener("visibilitychange", visible);
    return () => {
      unsubscribe();
      channel.current = null;
      broadcast?.close();
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refreshUser]);

  const login = useCallback(async (request: LoginRequest) => {
    advanceSessionGeneration();
    const ticket = ++sequence.current;
    setState((previous) => ({ ...previous, loading: true }));
    try {
      const user = await authLogin(request);
      channel.current?.postMessage(null);
      // Login již uspěl; selhání následného kontextu hlásí ověření session, ne chybné heslo.
      await loadUser(ticket, user);
    } catch (error: unknown) {
      if (ticket === sequence.current) setState((previous) => ({ ...previous, loading: false }));
      throw error;
    }
  }, [loadUser]);

  const logout = useCallback(async () => {
    advanceSessionGeneration();
    const ticket = ++sequence.current;
    try {
      await authLogout();
      channel.current?.postMessage(null);
      if (ticket === sequence.current) {
        setState(signedOut);
      }
    } catch (error: unknown) {
      // Výpadek nezaručuje invalidaci serverové session; uživatele lokálně nevydáváme za odhlášeného.
      if (ticket === sequence.current) setState((previous) => ({ ...previous, loading: false }));
      throw error;
    }
  }, []);

  return <AuthContext.Provider value={{ ...state, login, logout, refreshUser }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth musí být použit uvnitř AuthProvider");
  return context;
}
