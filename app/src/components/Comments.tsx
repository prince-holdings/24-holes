import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CommentBody } from "@/components/CommentBody";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { useUser } from "@/hooks/useAuth";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { errorMessage, formatDateTime, initials } from "@/lib/format";

export function Comments({ inspectionId, isStaff }: { inspectionId: string; isStaff: boolean }) {
  const user = useUser();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [showClient, setShowClient] = useState(false);
  const [sending, setSending] = useState(false);

  const { data: comments = [], isError, refetch } = useQuery({
    queryKey: ["comments", inspectionId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("comments")
        .select("id, author_id, body, is_internal, created_at, profiles(full_name)")
        .eq("inspection_id", inspectionId)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["comments", inspectionId] });

  const { data: team = [] } = useQuery({
    queryKey: ["team", workspace.id],
    enabled: isStaff,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_team", { p_workspace_id: workspace.id });
      if (error) throw error;
      return data;
    },
  });
  const isClient = (id: string | null) => team.some((person) => person.user_id === id && person.role === "client");

  async function send(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    const { error } = await supabase
      .from("comments")
      .insert({ inspection_id: inspectionId, body: body.trim(), is_internal: isStaff && !showClient });
    setSending(false);
    if (error) return toast.error(errorMessage(error));
    setBody("");
    setShowClient(false);
    await refresh();
  }

  async function remove(id: string) {
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) return toast.error(errorMessage(error));
    await refresh();
  }

  return (
    <Card title="Comments">
      {isError && comments.length === 0 && <LoadError onRetry={refetch} />}
      <ul className="space-y-4">
        {comments.map((comment) => (
          <li key={comment.id} className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-stone-200 text-xs font-medium">
              {initials(comment.profiles?.full_name ?? "")}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                <span className="font-medium text-stone-900">{comment.profiles?.full_name || "Someone"}</span>
                {isClient(comment.author_id) && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-800">Client</span>}
                {formatDateTime(comment.created_at)}
                {comment.is_internal && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">Team only</span>}
                {comment.author_id === user.id && (
                  <button type="button" onClick={() => remove(comment.id)} className="hover:text-red-700">
                    Delete
                  </button>
                )}
              </div>
              <CommentBody body={comment.body} />
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={send} className="mt-5 space-y-3">
        <Textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} placeholder="Write a comment" />
        <div className="flex items-center justify-between">
          {isStaff ? (
            <label className="flex items-center gap-2 text-sm text-stone-600">
              <input type="checkbox" checked={showClient} onChange={(event) => setShowClient(event.target.checked)} />
              Show this to the client
            </label>
          ) : (
            <span />
          )}
          <Button type="submit" size="sm" disabled={sending || !body.trim()}>
            Send
          </Button>
        </div>
      </form>
    </Card>
  );
}
