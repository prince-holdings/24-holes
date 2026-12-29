import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select } from "@/components/ui/field";
import { supabase } from "@/integrations/supabase/client";
import { assertChanged } from "@/lib/db";
import { errorMessage, formatDate } from "@/lib/format";

interface ShareDialogProps {
  inspectionId: string;
  open: boolean;
  onClose: () => void;
}

export function ShareDialog({ inspectionId, open, onClose }: ShareDialogProps) {
  const queryClient = useQueryClient();
  const [days, setDays] = useState("30");

  const { data: links = [] } = useQuery({
    queryKey: ["share-links", inspectionId],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("share_links")
        .select("id, token, expires_at, revoked_at")
        .eq("inspection_id", inspectionId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["share-links", inspectionId] });

  async function copy(token: string) {
    await navigator.clipboard.writeText(`${window.location.origin}/s/${token}`);
    toast.success("Link copied");
  }

  async function create() {
    const expires = new Date(Date.now() + Number(days) * 24 * 60 * 60 * 1000);
    const { data, error } = await supabase
      .from("share_links")
      .insert({ inspection_id: inspectionId, expires_at: expires.toISOString() })
      .select("token")
      .single();
    if (error) return toast.error(errorMessage(error));
    await refresh();
    await copy(data.token);
  }

  async function turnOff(id: string) {
    try {
      const result = await supabase
        .from("share_links")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", id)
        .select("id");
      assertChanged(result, "The link is still on. Refresh the page and try again.");
      toast.success("Link turned off");
      await refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Dialog title="Share this report" open={open} onClose={onClose}>
      <p className="mb-4 text-sm text-stone-600">
        Anyone with the link can read the report without an account. They can't see comments or other inspections.
      </p>
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <Field label="Link works for">
            <Select value={days} onChange={(event) => setDays(event.target.value)}>
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </Select>
          </Field>
        </div>
        <Button onClick={create}>Create link</Button>
      </div>
      {/* Existing links */}
      <ul className="mt-5 divide-y divide-stone-100 text-sm">
        {links.map((link) => {
          const off = link.revoked_at !== null;
          const expired = new Date(link.expires_at) < new Date();
          return (
            <li key={link.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className={off || expired ? "text-stone-400" : ""}>
                {off ? "Turned off" : expired ? "Expired" : `Works until ${formatDate(link.expires_at)}`}
              </span>
              {!off && !expired && (
                <span className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => copy(link.token)}>
                    <Copy className="size-4" /> Copy
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => turnOff(link.id)}>
                    Turn off
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
