import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export async function getGoogleAccessToken(userId: string) {
  const secretKeys = JSON.parse(
    Deno.env.get("SUPABASE_SECRET_KEYS")!
  );

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    secretKeys["default"],
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  const { data: credentials, error } = await supabaseAdmin
    .from("google_credentials")
    .select("refresh_token")
    .eq("user_id", userId)
    .single();

  if (error || !credentials?.refresh_token) {
    throw new Error("Google credentials not found");
  }

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
        client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
        refresh_token: credentials.refresh_token,
        grant_type: "refresh_token",
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("Google token refresh failed:", data);

    throw new Error(
      `Failed to refresh Google access token: ${data.error ?? "unknown error"}`
    );
  }

  return data.access_token as string;
}