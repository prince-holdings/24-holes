import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { PageSpinner } from "@/components/ui/spinner";
import { supabase } from "@/integrations/supabase/client";
import { saveChecklist, starterChecklist, type ChecklistItem, type CheckResult } from "@/lib/checklist";
import { errorMessage } from "@/lib/format";

const results: { value: CheckResult; label: string; on: string }[] = [
  { value: "pass", label: "Pass", on: "bg-emerald-600 text-white" },
  { value: "fail", label: "Fail", on: "bg-red-600 text-white" },
  { value: "na", label: "N/A", on: "bg-stone-500 text-white" },
];

interface ChecklistProps {
  inspectionId: string;
  canEdit: boolean;
  onDirtyChange: (dirty: boolean) => void;
}

export function Checklist({ inspectionId, canEdit, onDirtyChange }: ChecklistProps) {
  const queryClient = useQueryClient();
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: saved, isPending, refetch } = useQuery({
    queryKey: ["checklist", inspectionId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inspection_items")
        .select("label, result, note")
        .eq("inspection_id", inspectionId)
        .order("position");
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!saved || dirty) return;
    setItems(
      saved.map((item) => ({ label: item.label, result: item.result as CheckResult | null, note: item.note ?? "" })),
    );
  }, [saved, dirty]);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  if (!saved) {
    return <Card title="Checklist">{isPending ? <PageSpinner /> : <LoadError onRetry={refetch} />}</Card>;
  }

  function change(next: ChecklistItem[]) {
    setItems(next);
    setDirty(true);
  }

  const update = (index: number, patch: Partial<ChecklistItem>) =>
    change(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  // TODO: drag to reorder
  function move(index: number, by: number) {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    change(next);
  }

  async function save() {
    if (items.some((item) => !item.label.trim() && (item.result || item.note.trim()))) {
      return toast.error("Every line needs something to check");
    }
    setSaving(true);
    try {
      await saveChecklist(inspectionId, items);
      toast.success("Checklist saved");
      queryClient.setQueryData(["checklist", inspectionId], items.filter((item) => item.label.trim()));
      setDirty(false);
      await queryClient.invalidateQueries({ queryKey: ["checklist", inspectionId] });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title="Checklist"
      action={
        canEdit && (
          <Button size="sm" disabled={!dirty || saving} onClick={save}>
            {saving ? "Saving..." : "Save checklist"}
          </Button>
        )
      }
    >
      <fieldset disabled={saving}>
        {items.length === 0 && (
          <div className="text-sm text-stone-500">
            Nothing on the list yet.
            {canEdit && (
              <Button variant="ghost" size="sm" onClick={() => change(starterChecklist)}>
                Start with the usual checks
              </Button>
            )}
          </div>
        )}
        <ul className="divide-y divide-stone-100">
          {items.map((item, index) => (
            <li key={index} className="flex flex-wrap items-center gap-2 py-3">
              {canEdit ? (
                <>
                  <Input
                    value={item.label}
                    onChange={(event) => update(index, { label: event.target.value })}
                    placeholder="What to check"
                    className="min-w-48 flex-1"
                  />
                  <Input
                    value={item.note}
                    onChange={(event) => update(index, { note: event.target.value })}
                    placeholder="Note"
                    className="min-w-40 flex-1"
                  />
                  <div className="flex overflow-hidden rounded-md border border-stone-300">
                    {results.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => update(index, { result: item.result === option.value ? null : option.value })}
                        className={clsx("h-10 px-3 text-xs font-medium", item.result === option.value ? option.on : "bg-white")}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex text-stone-400">
                    <button type="button" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)} className="p-1 disabled:opacity-30">
                      <ArrowUp className="size-4" />
                    </button>
                    <button type="button" aria-label="Move down" disabled={index === items.length - 1} onClick={() => move(index, 1)} className="p-1 disabled:opacity-30">
                      <ArrowDown className="size-4" />
                    </button>
                    <button type="button" aria-label="Remove" onClick={() => change(items.filter((_, i) => i !== index))} className="p-1">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm">
                    {item.label}
                    {item.note && <span className="block text-stone-500">{item.note}</span>}
                  </span>
                  <span
                    className={clsx(
                      "rounded px-2 py-0.5 text-xs font-medium",
                      results.find((option) => option.value === item.result)?.on ?? "bg-stone-100 text-stone-500",
                    )}
                  >
                    {results.find((option) => option.value === item.result)?.label ?? "Not checked"}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
        {canEdit && (
          <Button variant="outline" size="sm" className="mt-3" onClick={() => change([...items, { label: "", result: null, note: "" }])}>
            <Plus className="size-4" /> Add a check
          </Button>
        )}
      </fieldset>
    </Card>
  );
}
