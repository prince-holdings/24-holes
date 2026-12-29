import { appUrl, HttpError, json, serve } from "../_shared/http.ts";
import { adminClient, getCaller, requireRole } from "../_shared/supabase.ts";
import { sendEmail } from "../_shared/email.ts";
import { getPlan } from "../_shared/plans.ts";

const STAFF = ["manager", "worker"];
const INVITES_PER_DAY = 40;

serve(async (req) => {
  const caller = await getCaller(req);
  const { workspace_id, email, role, site_id } = await req.json();

  if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email.trim())) {
    throw new HttpError(400, "Enter a valid email address");
  }
  if (role !== "client" && !STAFF.includes(role)) throw new HttpError(400, "Pick a role");

  // Managers can invite workers and clients, only the owner can invite managers
  await requireRole(caller, workspace_id, role === "manager" ? ["owner"] : ["owner", "manager"]);

  if (role === "client") {
    const { data: site } = await caller.db
      .from("sites")
      .select("id")
      .eq("id", site_id)
      .eq("workspace_id", workspace_id)
      .maybeSingle();
    if (!site) throw new HttpError(400, "Pick the site this client can see");
  }

  const db = adminClient();
  const now = new Date();

  const { count: sentToday } = await db
    .from("invites")
    .select("id", { count: "exact", head: true })
    .eq("invited_by", caller.user.id)
    .gte("created_at", new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString())
    .throwOnError();
  if ((sentToday ?? 0) >= INVITES_PER_DAY) {
    throw new HttpError(429, "That's a lot of invites for one day. Please try again tomorrow.");
  }

  if (STAFF.includes(role)) {
    const plan = await getPlan(db, workspace_id);
    const { count: staff } = await db
      .from("workspace_members")
      .select("user_id", { count: "exact", head: true })
      .eq("workspace_id", workspace_id)
      .neq("role", "client")
      .throwOnError();
    const { count: pending } = await db
      .from("invites")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace_id)
      .in("role", STAFF)
      .is("accepted_at", null)
      .gt("expires_at", now.toISOString())
      .throwOnError();
    if ((staff ?? 0) + (pending ?? 0) >= plan.staff) {
      throw new HttpError(402, `Your plan covers ${plan.staff} people on the team. Upgrade to add more.`);
    }
  }

  const { data: workspace } = await db
    .from("workspaces")
    .select("name")
    .eq("id", workspace_id)
    .single()
    .throwOnError();
  const { data: invite } = await db
    .from("invites")
    .insert({
      workspace_id,
      email: email.trim().toLowerCase(),
      role,
      site_id: role === "client" ? site_id : null,
      invited_by: caller.user.id,
    })
    .select("id, token")
    .single()
    .throwOnError();

  // TODO: HTML version of this email
  try {
    await sendEmail(
      email.trim(),
      `${workspace.name} invited you to their inspections`,
      `Open this link to join ${workspace.name}. It works for 7 days.\n\n${appUrl}/invite/${invite.token}\n`,
    );
  } catch (error) {
    await db.from("invites").delete().eq("id", invite.id);
    throw error;
  }

  return json({ ok: true });
});
