"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "../data/supabase-catalog";

type Access = "checking" | "admin" | "reader" | "unavailable";
const AuthContext = createContext<{ session: Session | null | undefined; access: Access } | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  const [permission, setPermission] = useState<{ userId: string; access: Exclude<Access, "checking"> }>();
  const userId = session?.user.id;

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(current);
      if (!current) setPermission(undefined);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !userId) return;
    const controller = new AbortController();
    void supabase.rpc("can_edit_catalog").abortSignal(controller.signal).then(({ data, error }) => {
      if (!controller.signal.aborted) {
        setPermission({ userId, access: error ? "unavailable" : data === true ? "admin" : "reader" });
      }
    });
    return () => controller.abort();
  }, [userId]);

  const access = permission && permission.userId === userId ? permission.access : "checking";
  return <AuthContext.Provider value={{ session: supabase ? session : null, access }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider is required");
  return auth;
}
