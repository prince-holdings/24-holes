import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SignOutButton } from "@/components/SignOutButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";

export function CreateWorkspace() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc("create_workspace", { p_name: name });
    setSaving(false);
    if (error) return toast.error(errorMessage(error));
    await queryClient.invalidateQueries({ queryKey: ["memberships"] });
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card title="Set up your workspace">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Company name" hint="You can change this later. If you were invited, open the link in your email instead.">
            <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required />
          </Field>
          <Button type="submit" disabled={saving || !name.trim()} className="w-full">
            Create workspace
          </Button>
        </form>
      </Card>
      <div className="mt-4 text-center">
        <SignOutButton />
      </div>
    </div>
  );
}
