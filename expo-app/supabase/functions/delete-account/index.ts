import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
};

function jsonResponse(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization) return jsonResponse({ error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    return jsonResponse({ error: "Account deletion is not configured" }, 500);
  }

  const userClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return jsonResponse({ error: "Invalid session" }, 401);

  const body = await request.json().catch(() => ({}));
  if (body.confirmation !== "DELETE") return jsonResponse({ error: "Confirmation required" }, 400);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: ownedHouseholds, error: householdError } = await admin
    .from("purchase_households")
    .select("id")
    .eq("created_by", user.id);
  if (householdError) return jsonResponse({ error: "Could not prepare account deletion" }, 500);

  for (const household of ownedHouseholds ?? []) {
    const { data: replacements, error: replacementError } = await admin
      .from("purchase_household_members")
      .select("user_id")
      .eq("household_id", household.id)
      .neq("user_id", user.id)
      .order("joined_at", { ascending: true })
      .limit(1);
    if (replacementError) return jsonResponse({ error: "Could not prepare shared family data" }, 500);

    if (replacements?.[0]?.user_id) {
      const { error: transferError } = await admin
        .from("purchase_households")
        .update({ created_by: replacements[0].user_id })
        .eq("id", household.id);
      if (transferError) return jsonResponse({ error: "Could not transfer shared family data" }, 500);
    } else {
      const { error: deleteHouseholdError } = await admin
        .from("purchase_households")
        .delete()
        .eq("id", household.id);
      if (deleteHouseholdError) return jsonResponse({ error: "Could not remove private family data" }, 500);
    }
  }

  const { error: deleteUserError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteUserError) return jsonResponse({ error: "Account deletion failed" }, 500);

  return jsonResponse({ deleted: true }, 200);
});
