import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Checklist } from "@/components/Checklist";
import { Comments } from "@/components/Comments";
import { Photos } from "@/components/Photos";
import { ShareDialog } from "@/components/ShareDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { SummaryCard } from "@/components/SummaryCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { Notice } from "@/components/ui/notice";
import { PageSpinner } from "@/components/ui/spinner";
import { useUnsavedWarning } from "@/hooks/useUnsavedWarning";
import { useWorkspace, useWorkspaceOf } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { assertChanged } from "@/lib/db";
import { errorMessage, formatDate } from "@/lib/format";
import { callFunction } from "@/lib/functions";

export default function InspectionDetail() {
  const { id = "" } = useParams();
  return <Inspection key={id} id={id} />;
}

function Inspection({ id }: { id: string }) {
  const { workspace, isStaff, isManager } = useWorkspace();
  const queryClient = useQueryClient();
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  // Unsaved changes in the details form
  const [edits, setEdits] = useState<TablesUpdate<"inspections">>({});
  const [checklistDirty, setChecklistDirty] = useState(false);
  const [summaryDirty, setSummaryDirty] = useState(false);
  const detailsDirty = Object.keys(edits).length > 0;
  const unsaved = detailsDirty || checklistDirty || summaryDirty;
  useUnsavedWarning(unsaved);

  const { data: inspection, isPending, isError, refetch } = useQuery({
    queryKey: ["inspection", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inspections")
        .select("*, sites(id, name, address), assigned:profiles!inspections_assigned_to_fkey(full_name)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: team = [] } = useQuery({
    queryKey: ["team", workspace.id],
    enabled: isStaff,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_team", { p_workspace_id: workspace.id });
      if (error) throw error;
      return data;
    },
  });

  const place = useWorkspaceOf(inspection);

  if (isPending || place === "switching") return <PageSpinner />;
  if (isError && !inspection) return <LoadError onRetry={refetch} />;
  if (!inspection || place === "none") return <Notice title="We couldn't find that inspection" />;

  const released = inspection.status === "released";
  const canEdit = isManager || (isStaff && !released);
  const details = { ...inspection, ...edits };

  async function save(patch: TablesUpdate<"inspections">, done: string) {
    const result = await supabase.from("inspections").update(patch).eq("id", id).select("id");
    assertChanged(result, "That wasn't saved. A manager may have released this inspection. Refresh to see it.");
    toast.success(done);
    // Show the new values even if the reload below fails
    queryClient.setQueryData(["inspection", id], { ...inspection, ...patch });
    await queryClient.invalidateQueries({ queryKey: ["inspection", id] });
    await queryClient.invalidateQueries({ queryKey: ["inspections"] });
  }

  async function setStatus(status: string, done: string) {
    if (unsaved && !window.confirm("Some changes on this page aren't saved. Go on without them?")) return;
    try {
      await save({ status }, done);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function saveDetails(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await save(edits, "Details saved");
      setEdits({});
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function writeSummary() {
    await callFunction("summarize-inspection", { inspection_id: id });
    await queryClient.invalidateQueries({ queryKey: ["inspection", id] });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold">{inspection.title}</h1>
            <StatusBadge status={inspection.status} />
          </div>
          <p className="mt-1 text-sm text-stone-500">
            {isStaff ? <Link to={`/sites/${inspection.sites.id}`} className="hover:underline">{inspection.sites.name}</Link> : inspection.sites.name}
            , {formatDate(inspection.inspected_on)}
          </p>
        </div>
        <div className="flex gap-2">
          {isStaff && inspection.status === "draft" && (
            <Button variant={isManager ? "outline" : "primary"} onClick={() => setStatus("submitted", "Sent for review")}>
              Send for review
            </Button>
          )}
          {isManager && !released && (
            <Button variant="brand" onClick={() => setStatus("released", "Released to the client")}>
              Release to client
            </Button>
          )}
          {isManager && released && (
            <>
              <Button variant="outline" onClick={() => setStatus("submitted", "Reopened. The client can't see it now.")}>
                Reopen
              </Button>
              <Button onClick={() => setSharing(true)}>Share</Button>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Report */}
        <div className="space-y-6 lg:col-span-2">
          <SummaryCard
            summary={inspection.summary}
            onWrite={canEdit && !released ? writeSummary : undefined}
            onSave={canEdit ? (summary) => save({ summary: summary.trim() || null }, "Summary saved") : undefined}
            onDirtyChange={setSummaryDirty}
          />
          <Checklist inspectionId={id} canEdit={canEdit} onDirtyChange={setChecklistDirty} />
          <Photos inspection={inspection} canEdit={canEdit} />
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <Card title="Details">
            {canEdit ? (
              <form onSubmit={saveDetails}>
                <fieldset disabled={saving} className="space-y-4">
                  <Field label="Date">
                    <Input
                      type="date"
                      value={details.inspected_on}
                      onChange={(event) => setEdits({ ...edits, inspected_on: event.target.value })}
                      required
                    />
                  </Field>
                  <Field label="Assigned to">
                    <Select
                      value={details.assigned_to ?? ""}
                      onChange={(event) => setEdits({ ...edits, assigned_to: event.target.value || null })}
                    >
                      <option value="">Nobody</option>
                      {team
                        .filter((person) => person.role !== "client" && !person.deactivated_at)
                        .map((person) => (
                          <option key={person.user_id} value={person.user_id}>
                            {person.full_name || person.email}
                          </option>
                        ))}
                    </Select>
                  </Field>
                  <Field label="Notes" hint="Part of the report the client reads">
                    <Textarea value={details.notes ?? ""} onChange={(event) => setEdits({ ...edits, notes: event.target.value || null })} />
                  </Field>
                  <Button type="submit" variant="outline" disabled={!detailsDirty} className="w-full">
                    Save details
                  </Button>
                </fieldset>
              </form>
            ) : (
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-stone-500">Site</dt>
                  <dd>{[inspection.sites.name, inspection.sites.address].filter(Boolean).join(", ")}</dd>
                </div>
                {inspection.assigned && (
                  <div>
                    <dt className="text-stone-500">Inspected by</dt>
                    <dd>{inspection.assigned.full_name}</dd>
                  </div>
                )}
                {inspection.notes && (
                  <div>
                    <dt className="text-stone-500">Notes</dt>
                    <dd className="whitespace-pre-wrap">{inspection.notes}</dd>
                  </div>
                )}
              </dl>
            )}
          </Card>
          <Comments inspectionId={id} isStaff={isStaff} />
        </div>
      </div>

      <ShareDialog inspectionId={id} open={sharing} onClose={() => setSharing(false)} />
    </div>
  );
}
