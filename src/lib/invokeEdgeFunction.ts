import { supabase } from "@/integrations/supabase/client";

const stripEnv = (v: unknown) => String(v ?? "").trim().replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
const URL = stripEnv(import.meta.env.VITE_SUPABASE_URL);
const ANON = stripEnv(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);

export type InvokeEdgeFunctionOptions = {
  /**
   * Edge Function gateway validates the Bearer token. Logged-in users often still have
   * an expired `access_token` in storage → **401** if we send it. Public functions (e.g.
   * Razorpay helpers) should use the anon key unless the function needs a user JWT.
   * @default "anon"
   */
  bearer?: "anon" | "session";
};

/**
 * Call an Edge Function and always parse JSON so we get the real `error` message
 * (supabase.functions.invoke often only exposes generic "non-2xx" on failure).
 */
export async function invokeEdgeFunction<T>(
  name: string,
  body: object,
  options?: InvokeEdgeFunctionOptions
): Promise<{ data: T | null; error: string | null }> {
  if (!URL?.startsWith("https://") || !ANON) {
    return { data: null, error: "Supabase URL or key not configured in .env" };
  }
  const bearer = options?.bearer ?? "anon";
  let token = ANON;
  if (bearer === "session") {
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token ?? ANON;
  }
  const res = await fetch(`${URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      apikey: ANON,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = json.error;
    let msg =
      typeof err === "string"
        ? err
        : err && typeof err === "object" && "description" in err
          ? String((err as { description?: string }).description)
          : null;
    if (!msg) {
      if (res.status === 401) {
        msg =
          "Unauthorized (401) — check VITE_SUPABASE_PUBLISHABLE_KEY matches this project, or pass bearer: \"session\" with a fresh login.";
      } else {
        msg = res.status === 500 ? "Server error — check Edge Function logs and Secrets" : `HTTP ${res.status}`;
      }
    }
    return { data: null, error: msg };
  }
  return { data: json as T, error: null };
}
