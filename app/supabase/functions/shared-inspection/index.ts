import { HttpError, json, serve } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";

const ONE_HOUR = 60 * 60;
const GONE = "This link doesn't work any more. Ask the company for a new one.";

// Public endpoint for share links (no session, the token is the key)
serve(async (req) => {
  const { token } = await req.json();
  if (typeof token !== "string" || token.length < 40) throw new HttpError(404, GONE);

  const db = adminClient();
  const { data: link } = await db
    .from("share_links")
    .select("inspection_id, expires_at")
    .eq("token", token)
    .maybeSingle()
    .throwOnError();
  if (!link || new Date(link.expires_at) < new Date()) throw new HttpError(404, GONE);

  const { data: inspection } = await db
    .from("inspections")
    .select("id, title, inspected_on, notes, summary, released_at, sites(name, address), workspaces(name, logo_path)")
    .eq("id", link.inspection_id)
    .single()
    .throwOnError();
  if (!inspection.released_at) throw new HttpError(404, GONE);

  const { data: items } = await db
    .from("inspection_items")
    .select("id, label, result, note")
    .eq("inspection_id", inspection.id)
    .order("position")
    .throwOnError();
  const { data: photos } = await db
    .from("photos")
    .select("id, storage_path, caption")
    .eq("inspection_id", inspection.id)
    .order("created_at")
    .throwOnError();

  let urls: { signedUrl: string | null }[] = [];
  if (photos.length > 0) {
    const { data, error } = await db.storage
      .from("inspection-photos")
      .createSignedUrls(photos.map((photo) => photo.storage_path), ONE_HOUR);
    if (error) throw error;
    urls = data;
  }

  return json({
    title: inspection.title,
    inspected_on: inspection.inspected_on,
    notes: inspection.notes,
    summary: inspection.summary,
    site: inspection.sites,
    company: inspection.workspaces,
    items,
    photos: photos.map((photo, i) => ({ id: photo.id, caption: photo.caption, url: urls[i]?.signedUrl })),
  });
});
