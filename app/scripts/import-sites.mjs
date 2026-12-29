// Import a new customer's sites from a CSV
// Usage: npm run import-sites -- <workspace id> <file.csv>
// Columns: name, address
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { parse } from "csv-parse/sync";

const [workspaceId, file] = process.argv.slice(2);
if (!workspaceId || !file) {
  console.error("Usage: npm run import-sites -- <workspace id> <file.csv>");
  process.exit(1);
}

const rows = parse(await readFile(file, "utf8"), {
  columns: (header) => header.map((name) => name.trim().toLowerCase()),
  bom: true,
  trim: true,
  skip_empty_lines: true,
});
if (rows.length === 0 || !("name" in rows[0])) {
  console.error('Nothing was imported: the file needs a "name" column.');
  process.exit(1);
}

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// Skip sites that already exist, so the script can be re-run
const key = (site) => `${site.name}|${site.address ?? ""}`.toLowerCase();
const { data: existing, error: readError } = await supabase
  .from("sites")
  .select("name, address")
  .eq("workspace_id", workspaceId);
if (readError) throw new Error(readError.message);
const known = new Set(existing.map(key));
const sites = rows
  .filter((row) => row.name)
  .map((row) => ({ workspace_id: workspaceId, name: row.name, address: row.address || null }))
  .filter((site) => !known.has(key(site)));

const { error } = await supabase.from("sites").insert(sites);
if (error) {
  console.error("Nothing was imported:", error.message);
  process.exit(1);
}
console.log(`Imported ${sites.length} sites, skipped ${rows.length - sites.length}`);
