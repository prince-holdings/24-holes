import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.1";

// staff: members excluding clients, summaries: AI summaries per month
const PLANS = {
  free: { staff: 3, summaries: 5 },
  starter: { staff: 10, summaries: 100 },
  business: { staff: 50, summaries: 1000 },
};

export async function getPlan(db: SupabaseClient, workspaceId: string) {
  const { data } = await db
    .from("subscriptions")
    .select("plan")
    .eq("workspace_id", workspaceId)
    .maybeSingle()
    .throwOnError();
  return PLANS[(data?.plan ?? "free") as keyof typeof PLANS];
}
