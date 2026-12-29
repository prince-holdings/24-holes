import { HttpError, json, serve } from "../_shared/http.ts";
import { adminClient, getCaller, requireRole } from "../_shared/supabase.ts";

serve(async (req) => {
  const caller = await getCaller(req);
  const { workspace_id, user_id } = await req.json();

  await requireRole(caller, workspace_id, ["owner"]);
  if (!user_id) throw new HttpError(400, "Pick someone to remove");
  if (user_id === caller.user.id) throw new HttpError(400, "You can't remove yourself");

  // Remove from the team, then delete the login
  const db = adminClient();
  await db
    .from("workspace_members")
    .delete()
    .eq("workspace_id", workspace_id)
    .eq("user_id", user_id)
    .throwOnError();

  const { error } = await db.auth.admin.deleteUser(user_id);
  if (error) throw error;

  return json({ ok: true });
});
