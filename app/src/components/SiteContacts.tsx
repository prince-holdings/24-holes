import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Phone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage } from "@/lib/format";

const empty = { name: "", role: "", phone: "", email: "", access_notes: "" };

export function SiteContacts({ siteId }: { siteId: string }) {
  const { isManager } = useWorkspace();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<typeof empty | null>(null);

  const { data: contacts = [], isError, refetch } = useQuery({
    queryKey: ["contacts", siteId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_contacts")
        .select("*")
        .eq("site_id", siteId)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["contacts", siteId] });

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const { error } = await supabase.from("site_contacts").insert({ ...draft, site_id: siteId });
    if (error) return toast.error(errorMessage(error));
    setDraft(null);
    await refresh();
  }

  async function remove(id: string) {
    if (!window.confirm("Remove this contact?")) return;
    const { error } = await supabase.from("site_contacts").delete().eq("id", id);
    if (error) return toast.error(errorMessage(error));
    await refresh();
  }

  const field = (key: keyof typeof empty, placeholder: string) => (
    <Input
      placeholder={placeholder}
      value={draft?.[key] ?? ""}
      onChange={(event) => setDraft({ ...draft!, [key]: event.target.value })}
      required={key === "name"}
    />
  );

  return (
    <Card
      title="Contacts and access"
      action={
        <Button variant="outline" size="sm" onClick={() => setDraft(draft ? null : empty)}>
          {draft ? "Cancel" : "Add contact"}
        </Button>
      }
    >
      {draft && (
        <form onSubmit={save} className="mb-4 grid gap-2 sm:grid-cols-2">
          {field("name", "Name")}
          {field("role", "Role, e.g. homeowner")}
          {field("phone", "Phone")}
          {field("email", "Email")}
          <div className="sm:col-span-2">{field("access_notes", "How to get in: gate code, key box, dog")}</div>
          <Button type="submit" size="sm" className="sm:col-span-2">
            Save contact
          </Button>
        </form>
      )}
      <ul className="space-y-3 text-sm">
        {contacts.map((contact) => (
          <li key={contact.id} className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">
                {contact.name}
                {contact.role && <span className="font-normal text-stone-500">, {contact.role}</span>}
              </p>
              {contact.phone && (
                <a href={`tel:${contact.phone}`} className="flex items-center gap-1 text-brand">
                  <Phone className="size-3.5" /> {contact.phone}
                </a>
              )}
              {contact.email && <p className="text-stone-600">{contact.email}</p>}
              {contact.access_notes && <p className="text-stone-600">{contact.access_notes}</p>}
            </div>
            {isManager && (
              <button type="button" aria-label="Remove contact" onClick={() => remove(contact.id)} className="text-stone-400 hover:text-red-700">
                <Trash2 className="size-4" />
              </button>
            )}
          </li>
        ))}
        {contacts.length === 0 && !draft && (
          <li className="text-stone-500">{isError ? <LoadError onRetry={refetch} /> : "No contacts yet."}</li>
        )}
      </ul>
    </Card>
  );
}
