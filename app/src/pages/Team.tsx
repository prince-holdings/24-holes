import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { InviteDialog } from "@/components/InviteDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { Notice } from "@/components/ui/notice";
import { PageSpinner } from "@/components/ui/spinner";
import { useUser } from "@/hooks/useAuth";
import { useWorkspace, type Role } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { assertChanged } from "@/lib/db";
import { errorMessage, formatDate, roleNames } from "@/lib/format";

export default function Team() {
  const user = useUser();
  const { workspace, role, isManager } = useWorkspace();
  const queryClient = useQueryClient();
  const [inviting, setInviting] = useState(false);

  const { data: team = [], isPending, isError, refetch } = useQuery({
    queryKey: ["team", workspace.id],
    enabled: isManager,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_team", { p_workspace_id: workspace.id });
      if (error) throw error;
      return data;
    },
  });

  const { data: invites = [] } = useQuery({
    queryKey: ["invites", workspace.id],
    enabled: isManager,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invites")
        .select("id, email, role, expires_at")
        .eq("workspace_id", workspace.id)
        .is("accepted_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  if (!isManager) return <Notice title="Only managers can see the team page" />;
  if (isPending) return <PageSpinner />;
  if (isError && team.length === 0) return <LoadError onRetry={refetch} />;

  async function updateMember(userId: string, patch: TablesUpdate<"workspace_members">, done: string) {
    try {
      const result = await supabase
        .from("workspace_members")
        .update(patch)
        .eq("workspace_id", workspace.id)
        .eq("user_id", userId)
        .select("user_id");
      assertChanged(result, "Nothing was changed. You may not be allowed to change this person.");
      toast.success(done);
    } catch (error) {
      toast.error(errorMessage(error));
    }
    await queryClient.invalidateQueries({ queryKey: ["team", workspace.id] });
  }

  async function cancelInvite(id: string) {
    const { error } = await supabase.rpc("cancel_invite", { p_invite_id: id });
    if (error) return toast.error(errorMessage(error));
    await queryClient.invalidateQueries({ queryKey: ["invites", workspace.id] });
  }

  // Managers can change workers and clients, the owner can change everyone else
  const canChange = (person: { user_id: string; role: string }) =>
    person.user_id !== user.id && (role === "owner" || person.role === "worker" || person.role === "client");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Team</h1>
        <Button onClick={() => setInviting(true)}>Invite someone</Button>
      </div>

      {/* Members */}
      <Card>
        <ul className="divide-y divide-stone-100">
          {team.map((person) => (
            <li key={person.user_id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <div className="min-w-48 flex-1">
                <p className={person.deactivated_at ? "font-medium text-stone-400" : "font-medium"}>
                  {person.full_name || person.email}
                  {person.deactivated_at && " (paused)"}
                </p>
                <p className="text-stone-500">
                  {person.email}
                  {person.last_sign_in_at && `, last here ${formatDate(person.last_sign_in_at)}`}
                </p>
              </div>
              {canChange(person) && person.role !== "client" ? (
                <Select
                  value={person.role}
                  onChange={(event) => updateMember(person.user_id, { role: event.target.value }, "Role changed")}
                  aria-label={`Role of ${person.full_name}`}
                  className="w-36"
                >
                  <option value="worker">Field worker</option>
                  {role === "owner" && <option value="manager">Manager</option>}
                </Select>
              ) : (
                <span className="w-36 text-stone-600">{roleNames[person.role as Role]}</span>
              )}
              {canChange(person) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    person.deactivated_at
                      ? updateMember(person.user_id, { deactivated_at: null }, "Access turned back on")
                      : updateMember(person.user_id, { deactivated_at: new Date().toISOString() }, "Access paused")
                  }
                >
                  {person.deactivated_at ? "Turn back on" : "Pause access"}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {/* Pending invites */}
      {invites.length > 0 && (
        <Card title="Waiting to join">
          <ul className="divide-y divide-stone-100 text-sm">
            {invites.map((invite) => (
              <li key={invite.id} className="flex items-center justify-between py-2.5">
                <span>
                  {invite.email}
                  <span className="text-stone-500">
                    , {roleNames[invite.role as Role]}, until {formatDate(invite.expires_at)}
                  </span>
                </span>
                <Button variant="ghost" size="sm" onClick={() => cancelInvite(invite.id)}>
                  Cancel
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <InviteDialog
        open={inviting}
        onClose={() => setInviting(false)}
        onInvited={() => queryClient.invalidateQueries({ queryKey: ["invites", workspace.id] })}
      />
    </div>
  );
}
