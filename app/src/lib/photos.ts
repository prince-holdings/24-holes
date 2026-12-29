import { supabase } from "@/integrations/supabase/client";

const BUCKET = "inspection-photos";

// Storage keys can't have spaces or special characters
const cleanName = (name: string) => name.replace(/[^\w.-]+/g, "_");

// TODO: shrink photos before uploading
export async function uploadPhoto(inspection: { id: string; workspace_id: string }, file: File) {
  const path = `${inspection.workspace_id}/${inspection.id}/${cleanName(file.name)}`;

  // upsert so a retry on bad signal doesn't fail with "already exists"
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw error;

  const { error: rowError } = await supabase
    .from("photos")
    .insert({ inspection_id: inspection.id, storage_path: path });
  if (rowError) throw rowError;
}

export async function listPhotos(inspectionId: string) {
  const { data: photos, error } = await supabase
    .from("photos")
    .select("id, storage_path, caption, created_at")
    .eq("inspection_id", inspectionId)
    .order("created_at");
  if (error) throw error;
  if (photos.length === 0) return [];

  const { data: urls, error: urlError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(photos.map((photo) => photo.storage_path), 60 * 60);
  if (urlError) throw urlError;
  return photos.map((photo, i) => ({ ...photo, url: urls[i].signedUrl }));
}

export async function removePhoto(photo: { id: string; storage_path: string }) {
  const { error } = await supabase.storage.from(BUCKET).remove([photo.storage_path]);
  if (error) throw error;
  const { error: rowError } = await supabase.from("photos").delete().eq("id", photo.id);
  if (rowError) throw rowError;
}
