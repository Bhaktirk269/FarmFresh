/** For toasts: Supabase PostgREST errors are plain objects, not `Error` instances. */
export function formatUnknownError(e: unknown): string {
  if (e == null) return "Something went wrong";
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message || "Something went wrong";
  if (typeof e === "object") {
    const o = e as Record<string, unknown>;
    if (typeof o.message === "string" && o.message.trim()) return o.message.trim();
    if (typeof o.error_description === "string" && o.error_description.trim()) return o.error_description.trim();
    if (typeof o.details === "string" && o.details.trim()) return o.details.trim();
    if (typeof o.hint === "string" && o.hint.trim()) return o.hint.trim();
    const code = typeof o.code === "string" ? o.code : "";
    const msg = typeof o.message === "string" ? o.message : "";
    if (code && msg) return `${code}: ${msg}`;
  }
  try {
    const s = JSON.stringify(e);
    if (s && s !== "{}") return s;
  } catch {
    /* ignore */
  }
  return "Something went wrong";
}
