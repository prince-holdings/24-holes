// Runs every check against one copy of the app and prints the results as JSON. Started by run.mjs.
import path from 'node:path';
import { lab } from './lib/lab.mjs';
import { createBackend } from './lib/backend.mjs';
import { createWorld } from './lib/world.mjs';
import { buildSite, loadWeb } from './lib/web.mjs';
import { faults } from './faults.mjs';
import { decoys } from './decoys.mjs';
import { normal } from './normal.mjs';
const appDir = process.argv[2];
const only = process.argv[3]?.split(',');
const wanted = (id) => !only || only.includes(id);
const site = wanted('F21') || wanted('N16') ? buildSite(appDir) : null;
site?.catch(() => {});
const L = await lab();
const out = {
  migrations: await L.migrate(path.join(appDir, 'supabase/migrations')),
  faults: {},
  decoys: {},
  normal: {},
};
if (out.migrations.every(([, r]) => r === 'ok')) {
  const backend = await createBackend(L, appDir);
  globalThis.__backend = backend;
  const w = createWorld(L, backend);
  const web = await loadWeb(appDir, {
    SUPABASE_URL: backend.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: backend.env.SUPABASE_ANON_KEY,
    VITE_SUPABASE_URL: backend.env.SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: backend.env.SUPABASE_ANON_KEY,
  });
  const signIn = async (p) => {
    const { error } = await web.supabase.auth.signInWithPassword({ email: p.email, password: w.PASSWORD });
    if (error) throw error;
  };
  const ctx = { L, w, web, backend, site, signIn, appDir };
  const go = async (group, id, fn) => {
    if (!wanted(id)) return;
    const t = Date.now();
    try {
      out[group][id] = await fn(ctx);
    } catch (e) {
      out[group][id] = {
        error: String(e?.stack ?? e?.message ?? JSON.stringify(e))
          .split('\n')
          .slice(0, 4)
          .join(' | '),
      };
    }
    backend.clearFailures();
    out[group][id].ms = Date.now() - t;
  };
  for (const [id, fn] of Object.entries(faults)) await go('faults', id, fn);
  for (const [id, fn] of Object.entries(decoys)) await go('decoys', id, fn);
  for (const [id, [title, fn]] of Object.entries(normal)) {
    await go('normal', id, fn);
    if (out.normal[id]) out.normal[id].title = title;
  }
}
await globalThis.__backend?.stop();
await L.stop();
process.stdout.write(`\n@@RESULT ${JSON.stringify(out)}\n`, () => process.kill(process.pid, 'SIGKILL'));
