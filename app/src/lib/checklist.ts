import { supabase } from "@/integrations/supabase/client";

export type CheckResult = "pass" | "fail" | "na";

export interface ChecklistItem {
  label: string;
  result: CheckResult | null;
  note: string;
}

// Default items for a new inspection
export const starterChecklist: ChecklistItem[] = [
  "Site is secured and signs are up",
  "Walkways and exits are clear",
  "Scaffolding and ladders are safe",
  "Electrics are protected from weather",
  "Work matches the approved plans",
  "Waste is stored and removed properly",
].map((label) => ({ label, result: null, note: "" }));

// Replace the saved list with what's on screen
export async function saveChecklist(inspectionId: string, items: ChecklistItem[]) {
  await supabase.from("inspection_items").delete().eq("inspection_id", inspectionId);

  const rows = items
    .filter((item) => item.label.trim())
    .map((item, position) => ({
      inspection_id: inspectionId,
      position,
      label: item.label.trim(),
      result: item.result,
      note: item.note.trim() || null,
    }));
  if (rows.length > 0) await supabase.from("inspection_items").insert(rows);
}
