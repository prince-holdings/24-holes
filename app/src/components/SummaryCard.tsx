import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/field";
import { errorMessage } from "@/lib/format";
import { markdownToHtml } from "@/lib/markdown";

interface SummaryCardProps {
  summary: string | null;
  // omit for read-only
  onWrite?: () => Promise<unknown>;
  onSave?: (summary: string) => Promise<unknown>;
  onDirtyChange?: (dirty: boolean) => void;
}

export function SummaryCard({ summary, onWrite, onSave, onDirtyChange }: SummaryCardProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = draft !== null && draft !== summary;

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      setDraft(null);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (!summary && !onSave) return null;

  function write() {
    if ((summary || draft) && !window.confirm("Replace the current summary?")) return;
    run(onWrite!, "Summary written");
  }

  return (
    <Card
      title="Summary"
      action={
        onSave && (
          <div className="flex gap-2">
            {draft === null && (
              <Button variant="ghost" size="sm" onClick={() => setDraft(summary ?? "")}>
                {summary ? "Edit" : "Write it myself"}
              </Button>
            )}
            {onWrite && (
              <Button variant="outline" size="sm" disabled={busy} onClick={write}>
                <Sparkles className="size-4" />
                {busy ? "Working..." : summary ? "Write again" : "Write with AI"}
              </Button>
            )}
          </div>
        )
      }
    >
      {draft !== null && onSave ? (
        <div className="space-y-3">
          <Textarea value={draft} disabled={busy} onChange={(event) => setDraft(event.target.value)} className="min-h-40" />
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => run(() => onSave(draft), "Summary saved")}>
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : summary ? (
        <div className="prose-summary text-sm" dangerouslySetInnerHTML={{ __html: markdownToHtml(summary) }} />
      ) : (
        <p className="text-sm text-stone-500">
          Turns the notes, checklist and comments into a short summary for the client. Each try uses one of this month's
          summaries.
        </p>
      )}
    </Card>
  );
}
