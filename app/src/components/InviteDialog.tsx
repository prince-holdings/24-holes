import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";
import { callFunction } from "@/lib/functions";

interface InviteDialogProps {
  open: boolean;
  onClose: () => void;
  onInvited: () => void;
}

export function InviteDialog({ open, onClose, onInvited }: InviteDialogProps) {
  const { workspace, role: myRole } = useWorkspace();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("worker");
  const [siteId, setSiteId] = useState("");
  const [sending, setSending] = useState(false);

  const { data: sites = [] } = useQuery({
    queryKey: ["site-options", workspace.id],
    enabled: open && role === "client",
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
    setSending(true);
    try {
      await callFunction("invite-member", {
        workspace_id: workspace.id,
        email,
        role,
        site_id: role === "client" ? siteId : null,
      });
      toast.success(`Invite sent to ${email}`);
      setEmail("");
      onInvited();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog title="Invite someone" open={open} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label="Role" hint={role === "client" ? "Sees released reports for one site, and nothing else." : undefined}>
          <Select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="worker">Field worker</option>
            {myRole === "owner" && <option value="manager">Manager</option>}
            <option value="client">Client</option>
          </Select>
        </Field>
        {role === "client" && (
          <Field label="Site">
            <Select value={siteId} onChange={(event) => setSiteId(event.target.value)} required>
              <option value="">Pick a site</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Button type="submit" disabled={sending} className="w-full">
          {sending ? "Sending..." : "Send invite"}
        </Button>
      </form>
    </Dialog>
  );
}
