import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2.119.1";
import { HttpError } from "./http.ts";

const url = Deno.env.get("SUPABASE_URL")!;

export interface Caller {
  user: User;
  db: SupabaseClient;
}

// Service role client, bypasses RLS
export function adminClient(): SupabaseClient {
  return createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Get the signed-in user, and a client that runs as them
export async function getCaller(req: Request): Promise<Caller> {
  const authorization = req.headers.get("Authorization") ?? "";
  const db: SupabaseClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await db.auth.getUser(authorization.replace("Bearer ", ""));
  if (error || !data.user) throw new HttpError(401, "Please sign in again");
  return { user: data.user, db };
}

export async function requireRole(caller: Caller, workspaceId: string, roles: string[]) {
  const { data: allowed, error } = await caller.db.rpc("has_role", {
    p_workspace_id: workspaceId,
    p_roles: roles,
  });
  if (error) throw error;
  if (!allowed) throw new HttpError(403, "You don't have permission to do that");
}
