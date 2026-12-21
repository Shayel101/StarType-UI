import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const auth =
  url && key
    ? createClient(url, key, {
        auth: {
          flowType: "pkce",
          detectSessionInUrl: true,
          persistSession: true,
        },
      })
    : null;
export const returnUrl = () =>
  new URL(import.meta.env.BASE_URL, location.href).href
    .split("#")[0]
    .split("?")[0];
export async function authAction(mode, email, password) {
  if (!auth)
    throw new Error(
      "Sign-in is ready to connect. The site owner needs to configure Supabase in the deployment settings.",
    );
  let result;
  if (mode === "google")
    result = await auth.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: returnUrl() },
    });
  else if (mode === "create")
    result = await auth.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: returnUrl() },
    });
  else if (mode === "reset")
    result = await auth.auth.resetPasswordForEmail(email, {
      redirectTo: returnUrl(),
    });
  else if (mode === "recover")
    result = await auth.auth.updateUser({ password });
  else result = await auth.auth.signInWithPassword({ email, password });
  if (result.error) throw result.error;
  return result.data;
}
