import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { NewInspectionDialog } from "@/components/NewInspectionDialog";
import { SiteContacts } from "@/components/SiteContacts";
import { SiteDocuments } from "@/components/SiteDocuments";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { Notice } from "@/components/ui/notice";
import { PageSpinner } from "@/components/ui/spinner";
import { useWorkspace, useWorkspaceOf } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { assertChanged } from "@/lib/db";
import { errorMessage, formatDate } from "@/lib/format";

interface EditSiteProps {
  site: { id: string; name: string; address: string | null };
  onClose: () => void;
}

function EditSite({ site, onClose }: EditSiteProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(site.name);
  const [address, setAddress] = useState(site.address ?? "");

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      const result = await supabase
        .from("sites")
        .update({ name: name.trim(), address: address.trim() || null })
        .eq("id", site.id)
        .select("id");
      assertChanged(result, "The site wasn't changed. Only managers can edit sites.");
    } catch (error) {
      return toast.error(errorMessage(error));
    }
    await queryClient.invalidateQueries({ queryKey: ["site", site.id] });
    await queryClient.invalidateQueries({ queryKey: ["sites"] });
    onClose();
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <Field label="Name">
        <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required />
      </Field>
      <Field label="Address">
        <Input value={address} onChange={(event) => setAddress(event.target.value)} />
      </Field>
      <Button type="submit" className="w-full">
        Save
      </Button>
    </form>
  );
}

export default function SiteDetail() {
  const { id = "" } = useParams();
  const { isStaff, isManager } = useWorkspace();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);

  const { data: site, isPending, isError, refetch } = useQuery({
    queryKey: ["site", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sites")
        .select("id, workspace_id, name, address, archived_at, site_clients(user_id, profiles(full_name))")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: inspections = [], isError: inspectionsFailed, refetch: reloadInspections } = useQuery({
    queryKey: ["site-inspections", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inspections")
        .select("id, title, status, inspected_on")
        .eq("site_id", id)
        .order("inspected_on", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

  const place = useWorkspaceOf(site);

  if (isPending || place === "switching") return <PageSpinner />;
  if (isError && !site) return <LoadError onRetry={refetch} />;
  if (!site || !isStaff || place === "none") return <Notice title="We couldn't find that site" />;

  async function setArchived(archived: boolean) {
    const { error } = await supabase
      .from("sites")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", id);
    if (error) return toast.error(errorMessage(error));
    await queryClient.invalidateQueries({ queryKey: ["site", id] });
    await queryClient.invalidateQueries({ queryKey: ["sites"] });
  }

  async function removeClient(userId: string) {
    if (!window.confirm("Stop this client seeing the site?")) return;
    const { error } = await supabase.from("site_clients").delete().eq("site_id", id).eq("user_id", userId);
    if (error) return toast.error(errorMessage(error));
    await queryClient.invalidateQueries({ queryKey: ["site", id] });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{site.name}</h1>
          <p className="text-sm text-stone-500">{site.address}</p>
        </div>
        <div className="flex gap-2">
          {isManager && (
            <>
              <Button variant="ghost" onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button variant="outline" onClick={() => setArchived(!site.archived_at)}>
                {site.archived_at ? "Reopen site" : "Mark as finished"}
              </Button>
            </>
          )}
          <Button onClick={() => setCreating(true)}>New inspection</Button>
        </div>
      </div>

      {/* Main content */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Inspections">
            <ul className="divide-y divide-stone-100">
              {inspections.map((inspection) => (
                <li key={inspection.id}>
                  <Link to={`/inspections/${inspection.id}`} className="flex items-center justify-between py-2.5 text-sm hover:underline">
                    <span className="font-medium">{inspection.title}</span>
                    <span className="flex items-center gap-3 text-stone-500">
                      {formatDate(inspection.inspected_on)}
                      <StatusBadge status={inspection.status} />
                    </span>
                  </Link>
                </li>
              ))}
              {inspections.length === 0 && (
                <li className="text-sm text-stone-500">
                  {inspectionsFailed ? <LoadError onRetry={reloadInspections} /> : "No inspections yet."}
                </li>
              )}
            </ul>
          </Card>
          <SiteDocuments site={site} />
        </div>
        <div className="space-y-6">
          <SiteContacts siteId={site.id} />
          <Card title="Clients">
            <ul className="space-y-2 text-sm">
              {site.site_clients.map((client) => (
                <li key={client.user_id} className="flex items-center justify-between">
                  {client.profiles?.full_name}
                  {isManager && (
                    <button type="button" onClick={() => removeClient(client.user_id)} className="text-stone-500 hover:text-red-700">
                      Remove
                    </button>
                  )}
                </li>
              ))}
              {site.site_clients.length === 0 && (
                <li className="text-stone-500">No clients yet. Invite them from the Team page.</li>
              )}
            </ul>
          </Card>
        </div>
      </div>
      <Dialog title="Edit site" open={editing} onClose={() => setEditing(false)}>
        <EditSite site={site} onClose={() => setEditing(false)} />
      </Dialog>
      <NewInspectionDialog open={creating} onClose={() => setCreating(false)} siteId={site.id} />
    </div>
  );
}
