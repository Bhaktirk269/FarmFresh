import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const FETCH_ERROR_MSG = "Cannot connect to the server. Check your internet connection and try again. If you use a custom backend, ensure the Supabase URL and key are set in .env (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY).";

function isFetchError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /failed to fetch|network error|load failed|networkrequestfailed/i.test(msg);
}

function normalizeAuthError(error: Error | null): Error | null {
  if (!error) return null;
  if (isFetchError(error)) return new Error(FETCH_ERROR_MSG);
  return error;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signUp: (email: string, password: string, fullName: string, phone?: string) => Promise<{ data: unknown; error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signInWithOtpEmail: (email: string) => Promise<{ error: Error | null }>;
  signInWithOtpPhone: (phone: string) => Promise<{ error: Error | null }>;
  verifyOtpPhone: (phone: string, token: string) => Promise<{ error: Error | null }>;
  signInWithGoogle: () => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        // Handle token refresh events
        if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
          // Session refreshed or user signed in
          setSession(session);
          setUser(session?.user ?? null);
        } else if (event === 'SIGNED_OUT') {
          setSession(null);
          setUser(null);
        } else {
          setSession(session);
          setUser(session?.user ?? null);
        }
        setLoading(false);
      }
    );

    // THEN check for existing session and refresh if needed
    supabase.auth.getSession()
      .then(async ({ data: { session }, error }) => {
        if (error && isFetchError(error)) {
          setSession(null);
          setUser(null);
          setLoading(false);
          return;
        }
        if (session) {
          // Check if token is expired or about to expire
          const expiresAt = session.expires_at;
          const now = Math.floor(Date.now() / 1000);
          if (expiresAt && expiresAt - now < 60) {
            try {
              const { data: refreshData } = await supabase.auth.refreshSession();
              if (refreshData?.session) {
                setSession(refreshData.session);
                setUser(refreshData.session.user);
              } else {
                setSession(session);
                setUser(session.user);
              }
            } catch {
              setSession(session);
              setUser(session.user);
            }
          } else {
            setSession(session);
            setUser(session.user);
          }
        } else {
          setSession(null);
          setUser(null);
        }
        setLoading(false);
      })
      .catch(() => {
        setSession(null);
        setUser(null);
        setLoading(false);
      });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, fullName: string, phone?: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: undefined,
          data: {
            full_name: fullName,
            phone: phone,
          },
          captchaToken: undefined,
        }
      });
      if (error && isFetchError(error)) return { data: null, error: new Error(FETCH_ERROR_MSG) };
      if (error && (error.message.includes("48 seconds") || error.message.includes("rate limit") || error.message.includes("security purposes"))) {
        return { data, error: new Error("Please wait a moment before trying again") };
      }
      if (data && !data.session && !error) {
        await new Promise(resolve => setTimeout(resolve, 500));
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError && isFetchError(signInError)) return { data: null, error: new Error(FETCH_ERROR_MSG) };
        if (signInError) return { data: { ...data, needsEmailConfirmation: true }, error: null };
        return { data: signInData, error: null };
      }
      return { data, error: error ? normalizeAuthError(error) : null };
    } catch (e) {
      return { data: null, error: isFetchError(e) ? new Error(FETCH_ERROR_MSG) : (e instanceof Error ? e : new Error(String(e))) };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error: error ? normalizeAuthError(error) : null };
    } catch (e) {
      return { error: isFetchError(e) ? new Error(FETCH_ERROR_MSG) : (e instanceof Error ? e : new Error(String(e))) };
    }
  };

  const signInWithOtpEmail = async (email: string) => {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: true },
      });
      return { error: error ? normalizeAuthError(error) : null };
    } catch (e) {
      return { error: isFetchError(e) ? new Error(FETCH_ERROR_MSG) : (e instanceof Error ? e : new Error(String(e))) };
    }
  };

  const signInWithOtpPhone = async (phone: string) => {
    try {
      const normalized = phone.replace(/\D/g, "");
      const withCountry = normalized.length === 10 ? `+91${normalized}` : normalized.startsWith("+") ? phone : `+91${normalized}`;
      const { error } = await supabase.auth.signInWithOtp({
        phone: withCountry,
        options: { shouldCreateUser: true },
      });
      return { error: error ? normalizeAuthError(error) : null };
    } catch (e) {
      return { error: isFetchError(e) ? new Error(FETCH_ERROR_MSG) : (e instanceof Error ? e : new Error(String(e))) };
    }
  };

  const verifyOtpPhone = async (phone: string, token: string) => {
    try {
      const normalized = phone.replace(/\D/g, "");
      const withCountry = normalized.length === 10 ? `+91${normalized}` : normalized.startsWith("+") ? phone : `+91${normalized}`;
      const { error } = await supabase.auth.verifyOtp({
        phone: withCountry,
        token: token.trim(),
        type: "sms",
      });
      return { error: error ? normalizeAuthError(error) : null };
    } catch (e) {
      return { error: isFetchError(e) ? new Error(FETCH_ERROR_MSG) : (e instanceof Error ? e : new Error(String(e))) };
    }
  };

  const signInWithGoogle = async () => {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/` },
      });
      if (error) return { error: normalizeAuthError(error) };
      if (data?.url) {
        window.location.href = data.url;
        return { error: null };
      }
      return { error: new Error("Sign-in could not be started. Try again.") };
    } catch (e) {
      return { error: isFetchError(e) ? new Error(FETCH_ERROR_MSG) : (e instanceof Error ? e : new Error(String(e))) };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signUp, signIn, signInWithOtpEmail, signInWithOtpPhone, verifyOtpPhone, signInWithGoogle, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
