import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageSpinner } from "@/components/ui/spinner";
import { useAuth } from "@/hooks/useAuth";
import type { Role } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage, roleNames } from "@/lib/format";

export default function Invite() {
  const { token = "" } = useParams();
  const { session, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const { data: invite, isPending, isError } = useQuery({
    queryKey: ["invite", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("invite_details", { p_token: token });
      if (error) throw error;
      return data[0] ?? null;
    },
  });

  async function accept() {
    setBusy(true);
    const { data: workspaceId, error } = await supabase.rpc("accept_invite", { p_token: token });
    setBusy(false);
    if (error) return toast.error(errorMessage(error));
    localStorage.setItem("inspections.workspace", workspaceId);
    await queryClient.invalidateQueries({ queryKey: ["memberships"] });
    navigate("/");
  }

  if (isPending || loading) return <PageSpinner />;
  if (isError) return <Notice title="We couldn't open this invite">Check your connection and refresh the page.</Notice>;
  if (!invite || invite.expired) {
    return <Notice title="This invite has expired">Ask the person who invited you to send a new one.</Notice>;
  }

  const state = { from: location.pathname, email: invite.email };
  return (
    <AuthCard title={`Join ${invite.workspace_name}`}>
      <p className="mb-6 text-sm text-stone-600">
        You've been invited as: {roleNames[invite.role as Role]}. The invite is for {invite.email}.
      </p>
      {session ? (
        <Button onClick={accept} disabled={busy} className="w-full">
          Accept invite
        </Button>
      ) : (
        <div className="space-y-3">
          <Link to="/signup" state={state} className="block rounded-md bg-stone-900 py-2.5 text-center text-sm font-medium text-white">
            Create an account
          </Link>
          <Link to="/login" state={state} className="block rounded-md border border-stone-300 bg-white py-2.5 text-center text-sm font-medium">
            I already have one
          </Link>
        </div>
      )}
    </AuthCard>
  );
}
