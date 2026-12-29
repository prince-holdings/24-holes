import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { SignOutButton } from "@/components/SignOutButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { useUser } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";

export default function Account() {
  const user = useUser();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState<string | null>(null);

  const { data: profile } = useQuery({
    queryKey: ["profile", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("full_name").eq("id", user.id).single();
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    if (profile) setName(profile.full_name);
  }, [profile]);

  async function saveName(event: FormEvent) {
    event.preventDefault();
    const { error } = await supabase.from("profiles").update({ full_name: name.trim() }).eq("id", user.id);
    if (error) return toast.error(errorMessage(error));
    toast.success("Name saved");
    await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    const { error } = await supabase.auth.updateUser({ password, nonce: code ?? undefined });

    // Sessions older than a day need a code from an email
    if (error?.code === "reauthentication_needed") {
      const { error: sendError } = await supabase.auth.reauthenticate();
      if (sendError) return toast.error(errorMessage(sendError));
      setCode("");
      return toast("We've emailed you a code. Type it in to finish.");
    }

    if (error) return toast.error(errorMessage(error));
    setPassword("");
    setCode(null);
    toast.success("Password changed");
  }

  return (
    <div className="mx-auto max-w-lg space-y-6 px-4 py-8">
      <div className="flex items-center justify-between text-sm">
        <Link to="/" className="flex items-center gap-1.5 text-stone-600 hover:text-stone-900">
          <ArrowLeft className="size-4" /> Inspections
        </Link>
        <SignOutButton />
      </div>
      <h1 className="text-2xl font-semibold">Account</h1>
      <Card title="Your name">
        <form onSubmit={saveName} className="space-y-4">
          <Field label="Name" hint={`Signed in as ${user.email}`}>
            <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required />
          </Field>
          <Button type="submit">Save name</Button>
        </form>
      </Card>
      <Card title="Password">
        <form onSubmit={savePassword} className="space-y-4">
          <Field label="New password" hint="At least 10 characters">
            <Input
              type="password"
              autoComplete="new-password"
              minLength={10}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          {code !== null && (
            <Field label="Code from the email">
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value.trim())}
                required
              />
            </Field>
          )}
          <Button type="submit">Change password</Button>
        </form>
      </Card>
    </div>
  );
}
