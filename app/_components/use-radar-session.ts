"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiData } from "@/lib/client";
import { sessionSchema } from "@/lib/api-contracts";
import type { Account } from "@/lib/domain";
import { deviceSignOutMarker, subscribeToDeviceSignOut } from "@/lib/pwa/device-session";
import { offlineDb } from "@/lib/pwa/storage";

export function useRadarSession(onOwnerChange: () => void) {
  const [account, setAccount] = useState<Account | null>();
  const [sessionIssue, setSessionIssue] = useState(false);
  const [usingCachedSession, setUsingCachedSession] = useState(false);
  const accountId = useRef<string | undefined>(undefined);
  const pending = useRef<AbortController | undefined>(undefined);

  const showAccount = useCallback(
    (user: Account | null) => {
      if (accountId.current !== user?.id) {
        accountId.current = user?.id;
        onOwnerChange();
      }
      setAccount(user);
    },
    [onOwnerChange],
  );

  const clearSession = useCallback(() => {
    pending.current?.abort();
    setSessionIssue(false);
    setUsingCachedSession(false);
    showAccount(null);
  }, [showAccount]);

  useEffect(() => {
    const unsubscribe = subscribeToDeviceSignOut(clearSession);
    return () => {
      pending.current?.abort();
      unsubscribe();
    };
  }, [clearSession]);

  const loadSession = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const database = offlineDb();
    const { signal } = controller;
    const signOutMarker = deviceSignOutMarker();
    const isCurrent = () => !signal.aborted && deviceSignOutMarker() === signOutMarker;
    try {
      const user = await apiData("session", sessionSchema, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      }).catch((error: unknown) => {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
        throw error;
      });
      if (!isCurrent()) return undefined;
      await database
        .transaction("rw", database.accounts, async () => {
          if (!isCurrent()) return;
          if (user) await database.accounts.put({ key: "account", account: user, signOutMarker });
          else await database.accounts.delete("account");
        })
        .catch(() => {});
      if (!isCurrent()) return undefined;
      setSessionIssue(false);
      setUsingCachedSession(false);
      showAccount(user);
      return user;
    } catch (error) {
      if (!isCurrent()) return undefined;
      // An HTTP error still comes from the server. Only fall back on a failed connection or timeout.
      const saved = error instanceof ApiError ? undefined : await database.accounts.get("account").catch(() => undefined);
      if (!isCurrent()) return undefined;
      const cachedUser = saved && (saved.signOutMarker ?? null) === signOutMarker ? saved.account : null;
      setUsingCachedSession(Boolean(cachedUser));
      if (!cachedUser && (navigator.onLine || error instanceof ApiError)) {
        setSessionIssue(true);
        return undefined;
      }
      setSessionIssue(false);
      showAccount(cachedUser);
      return null;
    }
  }, [showAccount]);

  return { account, accountId, sessionIssue, usingCachedSession, loadSession, clearSession };
}
