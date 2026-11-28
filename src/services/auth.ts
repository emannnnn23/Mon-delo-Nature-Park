import { getSupabase } from "~/lib/supabase";

export type SignInResult =
  | { ok: true }
  | {
      ok: false;
      message: string;
      /** True when the email or password was wrong (not a network or rate-limit problem). */
      invalidCredentials?: true;
    };
export type AdminStatus =
  "anonymous" | "not-admin" | "admin" | "expired" | "unavailable";
/**
 * Why a request that needed an admin was refused, as far as the browser can
 * tell: `valid` (still an admin), `expired` (the session ended or was revoked),
 * `no-access` (signed in, but not an admin) or `unknown` (could not find out).
 */
export type SessionDiagnosis = "valid" | "expired" | "no-access" | "unknown";

const NOT_CONFIGURED = "The admin isn't configured on this site yet.";

/** True when the public Supabase env is present, so signing in can work. */
export function isAuthConfigured(): boolean {
  return getSupabase() !== null;
}

function signInMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "Incorrect email or password.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Please wait a minute and try again.";
    default:
      return "We couldn't sign you in. Please try again.";
  }
}

// When the last sign-in succeeded. If the very next access check says the
// session has "ended", it did not run out: the database is failing closed.
const RECENT_SIGN_IN_MS = 30_000;
let lastSignInAt: number | null = null;

/** True for a short while after a successful sign-in on this device. */
export function signedInRecently(): boolean {
  return lastSignInAt !== null && Date.now() - lastSignInAt < RECENT_SIGN_IN_MS;
}

/** Never returns a raw Supabase message: those can leak internals. */
export async function signIn(
  email: string,
  password: string,
): Promise<SignInResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, message: NOT_CONFIGURED };
  lastSignInAt = null;
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return {
        ok: false,
        message: signInMessage(error.code),
        ...(error.code === "invalid_credentials"
          ? { invalidCredentials: true as const }
          : {}),
      };
    }
    lastSignInAt = Date.now();
    return { ok: true };
  } catch {
    return {
      ok: false,
      message:
        "We couldn't reach the server. Check your connection and try again.",
    };
  }
}

// While our own signOut() runs the client emits SIGNED_OUT too; listeners for
// "the session ended on its own" must not react to that.
let signingOut = 0;

/**
 * Ends the session on this device only (`local`), which works offline too.
 * Never throws: the caller is leaving the admin either way.
 */
export async function signOut(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  signingOut += 1;
  lastSignInAt = null;
  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // The local session is cleared before any network call; nothing to add.
  } finally {
    signingOut -= 1;
  }
}

/**
 * Calls `onSignedOut` when the session ends without `signOut()` having been
 * called here (token expired, revoked, or signed out in another tab).
 * Returns an unsubscribe function.
 */
export function subscribeToSignOut(onSignedOut: () => void): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT" && signingOut === 0) onSignedOut();
  });
  return () => data.subscription.unsubscribe();
}

/** The signed-in user's email from the stored session, or null. */
export async function getSessionEmail(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.email ?? null;
  } catch {
    return null;
  }
}

type AuthClient = NonNullable<ReturnType<typeof getSupabase>>;

const SESSION_GONE_CODES = new Set([
  "session_not_found",
  "bad_jwt",
  "user_not_found",
  "refresh_token_not_found",
  "refresh_token_already_used",
  "session_expired",
]);

/** True when a `getUser()` error means the server no longer knows the session. */
function isSessionGone(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { name, status, code } = error as {
    name?: unknown;
    status?: unknown;
    code?: unknown;
  };
  return (
    name === "AuthSessionMissingError" ||
    status === 401 ||
    status === 403 ||
    (typeof code === "string" && SESSION_GONE_CODES.has(code))
  );
}

/**
 * What the server and the user's own profile row say, without asking
 * `is_admin()`. `expired`: the server no longer knows the session. `no-access`:
 * the user is signed in but their own profile (readable under the profiles
 * select policy) is not an admin. `admin-profile`: the profile is an admin.
 */
async function readIdentity(
  supabase: AuthClient,
): Promise<"expired" | "no-access" | "admin-profile" | "unknown"> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error) return isSessionGone(error) ? "expired" : "unknown";
    if (!data.user) return "expired";
    const profile = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle();
    if (profile.error) return "unknown";
    return profile.data?.role === "admin" ? "admin-profile" : "no-access";
  } catch {
    return "unknown";
  }
}

/**
 * Tells an ended session from a missing permission. Used when a write changed
 * nothing, to say whether the row is simply gone (`valid`), the owner has to
 * sign in again (`expired`) or the account is not an admin (`no-access`).
 * Never throws; `unknown` means the check itself could not be completed.
 */
export async function diagnoseSession(): Promise<SessionDiagnosis> {
  const supabase = getSupabase();
  if (!supabase) return "unknown";
  const identity = await readIdentity(supabase);
  if (identity !== "admin-profile") return identity;
  try {
    const result = await supabase.rpc("is_admin");
    if (result.error) return "unknown";
    if (result.data === true) return "valid";
    if (result.data === false) return "expired";
    return "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Who is asking. `anonymous` means no session; `admin` only when the database
 * itself answers `true` from `is_admin()`. When it answers `false` the user's
 * own profile and the server's view of the session say which it is: `expired`
 * (the session ended or was revoked server-side) or `not-admin`. If the check cannot be completed (network or server error, an odd
 * answer) the result is `unavailable`: never admin, but not a reason to sign
 * anyone out. This is a convenience gate for the UI: row level security is
 * what actually protects the data.
 */
export async function getAdminStatus(): Promise<AdminStatus> {
  const supabase = getSupabase();
  if (!supabase) return "anonymous";
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return "unavailable";
    if (!data.session) return "anonymous";
    const result = await supabase.rpc("is_admin");
    if (result.error) return "unavailable";
    if (result.data === true) return "admin";
    if (result.data === false) {
      const identity = await readIdentity(supabase);
      if (identity === "no-access") return "not-admin";
      if (identity === "unknown") return "unavailable";
      return "expired";
    }
    return "unavailable";
  } catch {
    return "unavailable";
  }
}
