import { useRef, useState, type ChangeEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { supabase } from "@/integrations/supabase/client";
import { assertChanged } from "@/lib/db";
import { errorMessage } from "@/lib/format";
import { listPhotos, removePhoto, uploadPhoto } from "@/lib/photos";

interface PhotosProps {
  inspection: { id: string; workspace_id: string };
  canEdit: boolean;
}

export function Photos({ inspection, canEdit }: PhotosProps) {
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const { data: photos = [], isError, refetch } = useQuery({
    queryKey: ["photos", inspection.id],
    queryFn: () => listPhotos(inspection.id),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["photos", inspection.id] });

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    setUploading(true);
    const failed: string[] = [];
    for (const file of files) {
      try {
        await uploadPhoto(inspection, file);
      } catch (error) {
        console.error(error);
        failed.push(file.name);
      }
    }
    setUploading(false);
    if (failed.length > 0) toast.error(`Didn't upload: ${failed.join(", ")}. Please add them again.`);
    await refresh();
  }

  async function saveCaption(id: string, caption: string) {
    try {
      const result = await supabase.from("photos").update({ caption: caption.trim() || null }).eq("id", id).select("id");
      assertChanged(result, "The caption wasn't saved. The inspection may have been released.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function remove(photo: { id: string; storage_path: string }) {
    if (!window.confirm("Delete this photo?")) return;
    try {
      await removePhoto(photo);
      await refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card
      title="Photos"
      action={
        canEdit && (
          <>
            <input ref={picker} type="file" accept="image/*" multiple hidden onChange={add} />
            <Button variant="outline" size="sm" disabled={uploading} onClick={() => picker.current?.click()}>
              <Camera className="size-4" /> {uploading ? "Uploading..." : "Add photos"}
            </Button>
          </>
        )
      }
    >
      {photos.length === 0 &&
        (isError ? <LoadError onRetry={refetch} /> : <p className="text-sm text-stone-500">No photos yet.</p>)}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {photos.map((photo) => (
          <figure key={photo.id} className="space-y-2">
            <img src={photo.url ?? undefined} alt={photo.caption ?? "Site photo"} className="aspect-square w-full rounded-md object-cover" />
            {canEdit ? (
              <div className="flex gap-1">
                <Input
                  defaultValue={photo.caption ?? ""}
                  onBlur={(event) => saveCaption(photo.id, event.target.value)}
                  placeholder="Caption"
                  className="h-8"
                />
                <button type="button" aria-label="Delete photo" onClick={() => remove(photo)} className="px-1 text-stone-400 hover:text-red-700">
                  <Trash2 className="size-4" />
                </button>
              </div>
            ) : (
              photo.caption && <figcaption className="text-xs text-stone-600">{photo.caption}</figcaption>
            )}
          </figure>
        ))}
      </div>
    </Card>
  );
}
