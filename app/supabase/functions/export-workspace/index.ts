import { corsHeaders, HttpError, serve } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";

const PAGE = 500;

// Full export as JSON. The admin page links straight to this so the browser downloads it.
// TODO: CSV option
serve(async (req) => {
  const workspaceId = new URL(req.url).searchParams.get("workspace_id");
  if (!workspaceId) throw new HttpError(400, "Missing workspace");

  const db = adminClient();
  const { data: workspace } = await db
    .from("workspaces")
    .select("id, name, created_at")
    .eq("id", workspaceId)
    .maybeSingle()
    .throwOnError();
  if (!workspace) throw new HttpError(404, "Workspace not found");

  // Supabase returns max 1000 rows per request
  async function readAll(table: string, columns: string) {
    const rows: unknown[] = [];
    while (true) {
      const { data } = await db
        .from(table)
        .select(columns)
        .eq("workspace_id", workspaceId)
        .order("created_at")
        .order("id")
        .range(rows.length, rows.length + PAGE - 1)
        .throwOnError();
      rows.push(...data);
      if (data.length < PAGE) return rows;
    }
  }

  const sites = await readAll("sites", "*, site_contacts(*), site_documents(name, created_at)");
  const inspections = await readAll(
    "inspections",
    "*, inspection_items(*), photos(storage_path, caption, created_at), comments(body, is_internal, created_at)",
  );

  return new Response(JSON.stringify({ workspace, sites, inspections }, null, 2), {
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="inspections-export.json"',
    },
  });
});
