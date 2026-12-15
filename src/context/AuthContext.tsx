import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { getCurrentUser, signIn, signOut, signUp, SignUpData, SignInData } from '../lib/auth';

type AuthContextType = {
  user: User | null;
  /** True only while the initial session is being restored. */
  loading: boolean;
  error: Error | null;
  isAdmin: boolean;
  organizationId: string | null;
  signUp: (data: SignUpData) => Promise<void>;
  signIn: (data: SignInData) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((u) => active && setUser(u))
      .catch((e) => active && setError(e as Error))
      .finally(() => active && setLoading(false));

    // Keep every tab in step: sign-out elsewhere, token refresh and expiry.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') setUser(null);
      else if (session?.user) setUser(session.user);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function handleSignUp(data: SignUpData) {
    try {
      setError(null);
      await signUp(data);
      setUser(await getCurrentUser());
    } catch (e) {
      setError(e as Error);
      throw e;
    }
  }

  async function handleSignIn(data: SignInData) {
    try {
      setError(null);
      await signIn(data);
      setUser(await getCurrentUser());
    } catch (e) {
      setError(e as Error);
      throw e;
    }
  }

  async function handleSignOut() {
    try {
      await signOut();
    } finally {
      // Even if the network call fails, the local session is gone.
      setUser(null);
    }
  }

  const value: AuthContextType = {
    user,
    loading,
    error,
    isAdmin: user?.user_metadata?.role === 'admin',
    organizationId: user?.user_metadata?.organization_id || null,
    signUp: handleSignUp,
    signIn: handleSignIn,
    signOut: handleSignOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
export { AuthContext };
