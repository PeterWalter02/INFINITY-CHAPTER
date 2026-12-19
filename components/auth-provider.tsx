"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "../data/supabase-catalog";
import { loadProfile, type UserProfile } from "../data/user-profile";

type Access = "checking" | "admin" | "reader" | "unavailable";
const AuthContext = createContext<{
  session: Session | null | undefined;
  access: Access;
  profile: UserProfile | null | undefined;
  updateProfile: (value: UserProfile) => void;
} | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  const [permission, setPermission] = useState<{ userId: string; access: Exclude<Access, "checking"> }>();
  const [profileState, setProfileState] = useState<{ userId: string; value: UserProfile | null }>();
  const userId = session?.user.id;

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(current);
      if (!current) {
        setPermission(undefined);
        setProfileState(undefined);
      }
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

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    void loadProfile(userId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setProfileState({ userId, value });
    }).catch(() => {
      if (!controller.signal.aborted) setProfileState({ userId, value: null });
    });
    return () => controller.abort();
  }, [userId]);

  function updateProfile(value: UserProfile) {
    if (!userId) return;
    setProfileState((current) => current?.userId === userId ? { userId, value } : current);
  }

  const access = permission && permission.userId === userId ? permission.access : "checking";
  const profile = profileState && profileState.userId === userId ? profileState.value : undefined;
  return <AuthContext.Provider value={{ session: supabase ? session : null, access, profile, updateProfile }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider is required");
  return auth;
}
