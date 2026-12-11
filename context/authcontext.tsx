"use client";

import {
  createContext,
  useContext,
  useState,
  ReactNode,
  useEffect,
  useRef,
} from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { User as SupabaseUser } from "@supabase/supabase-js";

type UserProfile = {
  fullName: string;
  role: string;
  onboardingComplete: boolean;
  shopSlug?: string;
  phone?: string;
};

type AuthContextType = {
  user: SupabaseUser | null;
  profile: UserProfile | null;
  isAuthenticated: boolean;
  loading: boolean;
  // Signed in with Supabase but no MySQL users row yet (sign-up not finished).
  accountMissing: boolean;
  setUserProfile: (profile: UserProfile) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Module-scoped so the instance is stable across renders.
const supabase = createSupabaseBrowserClient();

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [accountMissing, setAccountMissing] = useState(false);
  const fetchingProfile = useRef(false);

  // Server route reads the session cookie, so userId isn't sent.
  const fetchUserProfile = async (_userId: string) => {
    if (fetchingProfile.current) return;

    fetchingProfile.current = true;
    try {
      const response = await fetch("/api/auth/user-info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      // Session expired.
      if (response.status === 401) {
        setUser(null);
        setProfile(null);
        setAccountMissing(false);
        return;
      }

      // Supabase session exists but the users row was never created.
      if (response.status === 404) {
        setProfile(null);
        setAccountMissing(true);
        return;
      }

      const data = await response.json();

      if (data.success) {
        setAccountMissing(false);
        setProfile({
          fullName: data.fullName,
          phone: data.phone,
          role: data.role,
          onboardingComplete: data.onboardingComplete,
          shopSlug: data.shopSlug,
        });
      } else {
        console.error("Failed to fetch profile:", data.error);
        setProfile(null);
      }
    } catch (error) {
      console.error("Error fetching profile:", error);
      setProfile(null);
    } finally {
      fetchingProfile.current = false;
    }
  };

  useEffect(() => {
    // Boot: verify token with Supabase, then load profile.
    const initAuth = async () => {
      const { data: { user }, error } = await supabase.auth.getUser();

      if (error || !user) {
        setUser(null);
        setProfile(null);
        setAccountMissing(false);
      } else {
        setUser(user);
        await fetchUserProfile(user.id);
      }

      setLoading(false);
    };

    initAuth();

    // Ongoing: sync user on sign-in, sign-out, token refresh.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      // Already handled by initAuth.
      if (event === "INITIAL_SESSION") return;

      setUser(session?.user ?? null);

      if (session?.user) {
        await fetchUserProfile(session.user.id);
      } else {
        setProfile(null);
        setAccountMissing(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const logout = async () => {
    await supabase.auth.signOut();
  };

  const value = {
    user,
    profile,
    isAuthenticated: !!user,
    loading,
    accountMissing,
    setUserProfile: setProfile,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}