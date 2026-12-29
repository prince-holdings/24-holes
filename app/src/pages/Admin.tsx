import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { Notice } from "@/components/ui/notice";
import { PageSpinner } from "@/components/ui/spinner";
import { useUser } from "@/hooks/useAuth";
import { useWorkspace, type Role } from "@/hooks/useWorkspace";
import { supabase, supabaseUrl } from "@/integrations/supabase/client";
import { errorMessage, formatDate, roleNames } from "@/lib/format";
import { callFunction } from "@/lib/functions";
import { planNames, plans, type PaidPlan } from "@/lib/plans";

function CompanyCard() {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const [name, setName] = useState(workspace.name);
  const logo = workspace.logo_path && supabase.storage.from("logos").getPublicUrl(workspace.logo_path).data.publicUrl;

  async function save(event: FormEvent) {
    event.preventDefault();
    const { error } = await supabase.from("workspaces").update({ name: name.trim() }).eq("id", workspace.id);
    if (error) return toast.error(errorMessage(error));
    toast.success("Saved");
    await queryClient.invalidateQueries({ queryKey: ["memberships"] });
  }

  async function uploadLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const path = `${workspace.id}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
    const { error } = await supabase.storage.from("logos").upload(path, file, { contentType: file.type });
    if (error) return toast.error(errorMessage(error));
    const { error: saveError } = await supabase.from("workspaces").update({ logo_path: path }).eq("id", workspace.id);
    if (saveError) return toast.error(errorMessage(saveError));
    await queryClient.invalidateQueries({ queryKey: ["memberships"] });
  }

  return (
    <Card title="Company">
      <form onSubmit={save} className="space-y-4">
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required />
        </Field>
        <Button type="submit" variant="outline">
          Save
        </Button>
      </form>
      <div className="mt-5 flex items-center gap-4">
        {logo && <img src={logo} alt="Logo" className="h-12 max-w-40 object-contain" />}
        <Field label="Logo for shared reports" hint="PNG, JPEG or WebP, up to 2 MB">
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadLogo} className="block w-full text-sm" />
        </Field>
      </div>
    </Card>
  );
}

function BillingCard() {
  const { workspace } = useWorkspace();
  const [params] = useSearchParams();
  const justPaid = params.get("billing") === "done";
  const [busy, setBusy] = useState(false);

  const { data: subscription, isPending, refetch } = useQuery({
    queryKey: ["subscription", workspace.id],
    // Poll after checkout until the webhook has come in
    refetchInterval: justPaid ? 3000 : false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscriptions")
        .select("plan, status, current_period_end")
        .eq("workspace_id", workspace.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const plan = subscription?.plan ?? "free";
  // Also when it's unpaid or paused, so they can fix it
  const inStripe = !!subscription && !["inactive", "canceled", "incomplete_expired"].includes(subscription.status);

  async function open(name: string, body: Record<string, unknown>) {
    setBusy(true);
    try {
      const { url } = await callFunction<{ url: string }>(name, { workspace_id: workspace.id, ...body });
      window.location.assign(url);
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  }

  const choose = (id: PaidPlan, priceId: string) => open("create-checkout", { plan: id, price_id: priceId });

  if (subscription === undefined) {
    return <Card title="Plan">{isPending ? <PageSpinner /> : <LoadError onRetry={refetch} />}</Card>;
  }

  return (
    <Card title="Plan">
      <p className="text-sm">
        You're on <strong>{planNames[plan]}</strong>
        {subscription?.current_period_end && plan !== "free" && `, paid until ${formatDate(subscription.current_period_end)}`}
        {subscription?.status === "past_due" && ". Your last payment didn't go through."}
        {plan === "free" && inStripe && ". Your subscription isn't active. Open Manage billing to sort it out."}
      </p>
      {plan === "free" && !inStripe ? (
        <ul className="mt-4 space-y-3">
          {plans.map((option) => (
            <li key={option.id} className="flex items-center justify-between gap-4 rounded-md border border-stone-200 p-4 text-sm">
              <span>
                <span className="font-medium">
                  {option.name}, {option.price}
                </span>
                <span className="block text-stone-500">{option.includes}</span>
              </span>
              <Button size="sm" disabled={busy || justPaid} onClick={() => choose(option.id, option.priceId)}>
                Choose
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <Button variant="outline" className="mt-4" disabled={busy} onClick={() => open("billing-portal", {})}>
          Manage billing
        </Button>
      )}
    </Card>
  );
}

function PeopleCard() {
  const user = useUser();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const [newOwner, setNewOwner] = useState("");

  const { data: team = [], isError, refetch } = useQuery({
    queryKey: ["team", workspace.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_team", { p_workspace_id: workspace.id });
      if (error) throw error;
      return data;
    },
  });
  const others = team.filter((person) => person.user_id !== user.id);

  async function remove(person: { user_id: string; full_name: string; email: string }) {
    if (!window.confirm(`Remove ${person.full_name || person.email} for good? To stop access for a while, pause them on the Team page.`)) return;
    try {
      await callFunction("remove-member", { workspace_id: workspace.id, user_id: person.user_id });
      toast.success("Removed");
      await queryClient.invalidateQueries({ queryKey: ["team", workspace.id] });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function handOver(event: FormEvent) {
    event.preventDefault();
    if (!window.confirm("Hand over the workspace? You'll become a manager and lose access to this page.")) return;
    const { error } = await supabase.rpc("transfer_ownership", { p_workspace_id: workspace.id, p_new_owner_id: newOwner });
    if (error) return toast.error(errorMessage(error));
    await queryClient.invalidateQueries({ queryKey: ["memberships"] });
  }

  return (
    <Card title="People">
      <ul className="divide-y divide-stone-100 text-sm">
        {others.map((person) => (
          <li key={person.user_id} className="flex items-center justify-between py-2.5">
            <span>
              {person.full_name || person.email}
              <span className="text-stone-500">, {roleNames[person.role as Role]}</span>
            </span>
            <Button variant="danger" size="sm" onClick={() => remove(person)}>
              Remove
            </Button>
          </li>
        ))}
        {others.length === 0 && (
          <li className="text-stone-500">
            {isError ? <LoadError onRetry={refetch} /> : "It's just you so far. Invite people from the Team page."}
          </li>
        )}
      </ul>
      <form onSubmit={handOver} className="mt-5 flex items-end gap-3">
        <div className="flex-1">
          <Field label="Hand the workspace over to">
            <Select value={newOwner} onChange={(event) => setNewOwner(event.target.value)} required>
              <option value="">Pick a manager or worker</option>
              {others
                .filter((person) => person.role !== "client" && !person.deactivated_at)
                .map((person) => (
                  <option key={person.user_id} value={person.user_id}>
                    {person.full_name || person.email}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" variant="danger">
          Hand over
        </Button>
      </form>
    </Card>
  );
}

export default function Admin() {
  const { workspace, role } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const paid = params.get("billing") === "done";

  useEffect(() => {
    if (!paid) return;
    toast.success("Thanks! Your plan will show here in a few seconds.");
    const timer = setTimeout(() => setParams({}, { replace: true }), 20_000);
    return () => clearTimeout(timer);
  }, [paid, setParams]);

  if (role !== "owner") return <Notice title="Only the owner can open this page" />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <CompanyCard />
        <BillingCard />
        <PeopleCard />
        <Card title="Your data">
          <p className="mb-4 text-sm text-stone-600">
            Download every site, contact, inspection, checklist and comment as one file.
          </p>
          <Button
            variant="outline"
            onClick={() => window.open(`${supabaseUrl}/functions/v1/export-workspace?workspace_id=${workspace.id}`)}
          >
            <Download className="size-4" /> Download everything
          </Button>
        </Card>
      </div>
    </div>
  );
}
