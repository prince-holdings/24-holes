import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";

const today = () => new Date().toLocaleDateString("en-CA");

export function NewInspectionDialog({ open, onClose, siteId }: { open: boolean; onClose: () => void; siteId?: string }) {
  const { workspace } = useWorkspace();
  const navigate = useNavigate();
  const [site, setSite] = useState(siteId ?? "");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);

  const { data: sites = [] } = useQuery({
    queryKey: ["site-options", workspace.id],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sites")
        .select("id, name")
        .eq("workspace_id", workspace.id)
        .is("archived_at", null)
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const { data, error } = await supabase
      .from("inspections")
      .insert({ workspace_id: workspace.id, site_id: site, title: title.trim(), inspected_on: date })
      .select("id")
      .single();
    setSaving(false);
    if (error) return toast.error(errorMessage(error));
    navigate(`/inspections/${data.id}`);
  }

  return (
    <Dialog title="New inspection" open={open} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Site">
          <Select value={site} onChange={(event) => setSite(event.target.value)} required>
            <option value="">Pick a site</option>
            {sites.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Title">
          <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="Weekly walkthrough" required />
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </Field>
        <Button type="submit" disabled={saving} className="w-full">
          Create
        </Button>
      </form>
    </Dialog>
  );
}
