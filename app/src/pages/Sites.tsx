import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { PageSpinner } from "@/components/ui/spinner";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";

export default function Sites() {
  const { workspace, isManager } = useWorkspace();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [archived, setArchived] = useState(false);

  const { data: sites = [], isPending, isError, refetch } = useQuery({
    queryKey: ["sites", workspace.id, archived],
    queryFn: async () => {
      const query = supabase.from("sites").select("id, name, address").eq("workspace_id", workspace.id).order("name");
      const { data, error } = await (archived ? query.not("archived_at", "is", null) : query.is("archived_at", null));
      if (error) throw error;
      return data;
    },
  });

  async function add(event: FormEvent) {
    event.preventDefault();
    const { error } = await supabase
      .from("sites")
      .insert({ workspace_id: workspace.id, name: name.trim(), address: address.trim() || null });
    if (error) return toast.error(errorMessage(error));
    setName("");
    setAddress("");
    await queryClient.invalidateQueries({ queryKey: ["sites", workspace.id] });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Sites</h1>
        <Button variant="ghost" size="sm" onClick={() => setArchived(!archived)}>
          {archived ? "Show active sites" : "Show finished sites"}
        </Button>
      </div>
      {isManager && (
        <Card title="Add a site">
          <form onSubmit={add} className="flex flex-wrap gap-3">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" maxLength={200} required className="min-w-48 flex-1" />
            <Input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Address" className="min-w-48 flex-1" />
            <Button type="submit">Add site</Button>
          </form>
        </Card>
      )}
      {isPending ? (
        <PageSpinner />
      ) : isError ? (
        <LoadError onRetry={refetch} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {sites.map((site) => (
            <li key={site.id}>
              <Link to={`/sites/${site.id}`} className="block rounded-lg border border-stone-200 bg-white p-4 hover:border-stone-400">
                <span className="font-medium">{site.name}</span>
                {site.address && (
                  <span className="mt-1 flex items-center gap-1 text-sm text-stone-500">
                    <MapPin className="size-3.5" /> {site.address}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
