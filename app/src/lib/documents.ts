import { supabase } from "@/integrations/supabase/client";

const BUCKET = "site-documents";

const cleanName = (name: string) => name.replace(/[^\w.-]+/g, "_");

export async function uploadDocument(site: { id: string; workspace_id: string }, file: File) {
  const path = `${site.workspace_id}/${site.id}/${cleanName(file.name)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (error) {
    throw error.message.includes("already exists") ? new Error("There is already a document with that name") : error;
  }

  const { error: rowError } = await supabase
    .from("site_documents")
    .insert({ site_id: site.id, name: file.name, storage_path: path });
  if (rowError) throw rowError;
}

export function documentUrl(path: string) {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function removeDocument(document: { id: string; storage_path: string }) {
  const { error } = await supabase.storage.from(BUCKET).remove([document.storage_path]);
  if (error) throw error;
  const { error: rowError } = await supabase.from("site_documents").delete().eq("id", document.id);
  if (rowError) throw rowError;
}
