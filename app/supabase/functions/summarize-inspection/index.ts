import { HttpError, json, serve } from "../_shared/http.ts";
import { adminClient, getCaller } from "../_shared/supabase.ts";
import { getPlan } from "../_shared/plans.ts";

const INSTRUCTIONS = `You write the summary at the top of a site inspection report. The reader is the client who is
paying for the building work, so use plain language and no jargon. Write two or three short paragraphs: how the site
looked overall, anything that failed or needs attention, and what happens next. Put **bold** around anything urgent
and start list lines with "- ". Only use what is in the inspection. Don't invent dates, names or measurements.`;

async function write(prompt: string): Promise<string> {
  const res = await fetch(`${Deno.env.get("AI_API_URL")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("AI_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: Deno.env.get("AI_MODEL"),
      max_tokens: 700,
      messages: [
        { role: "system", content: INSTRUCTIONS },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) {
    console.error("Summary failed", res.status, await res.text());
    throw new HttpError(502, "The summary couldn't be written just now. Please try again in a minute.");
  }

  const body = await res.json();
  const text = body.choices?.[0]?.message?.content?.trim();
  if (!text) throw new HttpError(502, "The summary came back empty. Please try again.");
  return text;
}

serve(async (req) => {
  const { db } = await getCaller(req);
  const { inspection_id } = await req.json();

  const { data: canEdit } = await db
    .rpc("can_edit_inspection", { p_inspection_id: inspection_id })
    .throwOnError();
  if (!canEdit) throw new HttpError(403, "You can't change this inspection");

  const { data: inspection } = await db
    .from("inspections")
    .select("workspace_id, title, inspected_on, notes, sites(name)")
    .eq("id", inspection_id)
    .single()
    .throwOnError();

  // Count the attempt even if it fails, to keep costs under control
  const admin = adminClient();
  const plan = await getPlan(admin, inspection.workspace_id);
  const { data: allowed } = await admin
    .rpc("use_ai_credit", { p_workspace_id: inspection.workspace_id, p_limit: plan.summaries })
    .throwOnError();
  if (!allowed) throw new HttpError(402, "You've used all of this month's summaries. Upgrade for more.");

  const [items, photos, comments] = await Promise.all([
    db.from("inspection_items").select("label, result, note")
      .eq("inspection_id", inspection_id).order("position").limit(200).throwOnError(),
    db.from("photos").select("caption")
      .eq("inspection_id", inspection_id).not("caption", "is", null).limit(100).throwOnError(),
    db.from("comments").select("body")
      .eq("inspection_id", inspection_id).order("created_at").limit(100).throwOnError(),
  ]);

  const site = inspection.sites as unknown as { name: string };
  const prompt = [
    `Inspection: ${inspection.title}`,
    `Site: ${site.name}`,
    `Date: ${inspection.inspected_on}`,
    `Notes: ${inspection.notes ?? "none"}`,
    `Checklist:\n${items.data.map((i) => `- ${i.label}: ${i.result ?? "not checked"}${i.note ? ` (${i.note})` : ""}`).join("\n")}`,
    `Photos:\n${photos.data.map((p) => `- ${p.caption}`).join("\n")}`,
    `Comments:\n${comments.data.map((c) => `- ${c.body}`).join("\n")}`,
  ].join("\n\n").slice(0, 30000);

  const summary = await write(prompt);

  const { data: saved } = await db
    .from("inspections")
    .update({ summary, summary_at: new Date().toISOString() })
    .eq("id", inspection_id)
    .is("released_at", null)
    .select("id")
    .throwOnError();
  if (saved.length === 0) {
    throw new HttpError(409, "The inspection was released while the summary was being written, so it wasn't saved.");
  }

  return json({ summary });
});
