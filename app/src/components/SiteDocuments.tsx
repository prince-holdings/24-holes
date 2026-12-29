import { useRef, useState, type ChangeEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadError } from "@/components/ui/load-error";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { documentUrl, removeDocument, uploadDocument } from "@/lib/documents";
import { errorMessage, formatDate } from "@/lib/format";

export function SiteDocuments({ site }: { site: { id: string; workspace_id: string } }) {
  const { isManager } = useWorkspace();
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const { data: documents = [], isError, refetch } = useQuery({
    queryKey: ["documents", site.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_documents")
        .select("id, name, storage_path, created_at")
        .eq("site_id", site.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["documents", site.id] });

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      await uploadDocument(site, file);
      await refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  async function remove(document: { id: string; storage_path: string }) {
    if (!window.confirm("Delete this document?")) return;
    try {
      await removeDocument(document);
      await refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card
      title="Plans, permits and contracts"
      action={
        <>
          <input ref={picker} type="file" hidden onChange={add} />
          <Button variant="outline" size="sm" disabled={uploading} onClick={() => picker.current?.click()}>
            {uploading ? "Uploading..." : "Add document"}
          </Button>
        </>
      }
    >
      <ul className="space-y-2 text-sm">
        {documents.map((document) => (
          <li key={document.id} className="flex items-center gap-3">
            <FileText className="size-4 shrink-0 text-stone-400" />
            <a
              href={documentUrl(document.storage_path)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 truncate hover:underline"
            >
              {document.name}
            </a>
            <span className="text-xs text-stone-500">{formatDate(document.created_at)}</span>
            {isManager && (
              <button type="button" aria-label="Delete document" onClick={() => remove(document)} className="text-stone-400 hover:text-red-700">
                <Trash2 className="size-4" />
              </button>
            )}
          </li>
        ))}
        {documents.length === 0 && (
          <li className="text-stone-500">{isError ? <LoadError onRetry={refetch} /> : "No documents yet."}</li>
        )}
      </ul>
    </Card>
  );
}
