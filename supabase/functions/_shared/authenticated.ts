import { createClient, type User } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function projectKey(map: string, legacy: string): string {
  const keys = Deno.env.get(map);
  const key = (keys ? JSON.parse(keys).default : undefined) || Deno.env.get(legacy);
  if (!key) throw new Error("Missing Supabase key configuration");
  return key;
}

export function adminClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    projectKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export function authenticated(
  method: "POST" | "DELETE",
  handler: (request: Request, user: User) => Promise<Response>,
) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (request.method !== method) return json({ error: "Method not allowed" }, 405);

    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    try {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        projectKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"),
        { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: authorization } } },
      );
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) return json({ error: "Unauthorized" }, 401);
      return await handler(request, user);
    } catch (error) {
      console.error("Edge Function request failed", error instanceof Error ? error.name : "UnknownError");
      return json({ error: "Internal server error" }, 500);
    }
  };
}
