import { adminClient, authenticated, json } from "../_shared/authenticated.ts";

Deno.serve(authenticated("DELETE", async (request, user) => {
  if ((await request.text()).trim()) return json({ error: "Account deletion does not accept a target user" }, 400);

  // The foreign keys on profiles, preferences, and Google credentials cascade from auth.users.
  const { error } = await adminClient().auth.admin.deleteUser(user.id);
  if (error) {
    console.error("Account deletion failed", error.code ?? error.name);
    return json({ error: "Failed to delete account" }, 500);
  }

  return json({ message: "Account deleted successfully" });
}));
