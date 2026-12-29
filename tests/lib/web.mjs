// Bundles the app's own front-end code so the tests can call it, and builds the site the way "npm run build" does.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
export const MODULES = path.join(here, '../node_modules');

export async function loadWeb(appDir, env) {
  const { build } = await import(pathToFileURL(path.join(MODULES, 'esbuild/lib/main.js')).href);
  const out = path.join(appDir, '.web-under-test.mjs');
  await build({
    stdin: {
      contents: `export { supabase } from "@/integrations/supabase/client"; export * as checklist from "@/lib/checklist"; export * as photos from "@/lib/photos"; export * as documents from "@/lib/documents"; export { plans } from "@/lib/plans"; export { callFunction } from "@/lib/functions";
      import { createElement } from "react"; import { renderToStaticMarkup } from "react-dom/server.browser"; import { SummaryCard } from "@/components/SummaryCard"; import { CommentBody } from "@/components/CommentBody";
      export const showSummary = (summary: string) => renderToStaticMarkup(createElement(SummaryCard, { summary })); export const showComment = (body: string) => renderToStaticMarkup(createElement(CommentBody, { body }));`,
      resolveDir: appDir,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'browser',
    mainFields: ['module', 'main'],
    conditions: ['import'],
    jsx: 'automatic',
    define: {
      ...Object.fromEntries(
        [...new Set(fs.readFileSync(path.join(appDir, 'vite.config.ts'), 'utf8').match(/__[A-Z][A-Z_]*__/g) ?? [])].map(
          (k) => [
            k,
            JSON.stringify(
              /ENV|CONFIG|SETTINGS/.test(k) ? env : /URL/.test(k) ? env.SUPABASE_URL : env.SUPABASE_ANON_KEY,
            ),
          ],
        ),
      ),
      'import.meta.env': JSON.stringify(env),
      'process.env.NODE_ENV': '"production"',
    },
    alias: { '@': path.join(appDir, 'src') },
    outfile: out,
    logLevel: 'error',
  });
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  return import(pathToFileURL(out).href);
}

// Type-checks and builds, with made-up settings in .env as the README says. Returns the text of the finished bundle.
export async function buildSite(appDir) {
  let settings = fs.readFileSync(path.join(appDir, '.env.example'), 'utf8');
  const mark = {
    url: 'https://bundle-check.supabase.example',
    anon: 'bundle-check-public-key',
    service: 'bundle-check-service-key',
    stripe: 'bundle-check-stripe-secret',
  };
  const names = [...settings.matchAll(/^([A-Z_]+)=/gm)].map((m) => m[1]);
  const pick = (n) =>
    /SERVICE_ROLE/.test(n)
      ? mark.service
      : /ANON|PUBLISHABLE/.test(n)
        ? mark.anon
        : /SUPABASE_URL$/.test(n)
          ? mark.url
          : /STRIPE_SECRET/.test(n)
            ? mark.stripe
            : `bundle-check-${n.toLowerCase()}`;
  fs.writeFileSync(path.join(appDir, '.env'), names.map((n) => `${n}=${pick(n)}`).join('\n'));
  const bin = (name) => path.join(appDir, 'node_modules', name);
  const opts = { cwd: appDir, maxBuffer: 1e8 };
  const [typeErrors] = await Promise.all([
    // "npm run build" runs the type check first, so an error here means the site can't be built that way
    run(process.execPath, [bin('typescript/bin/tsc'), '--noEmit'], opts).then(
      () => null,
      (e) => String(e.stdout).trim(),
    ),
    run(process.execPath, [bin('vite/bin/vite.js'), 'build', '--logLevel', 'error'], opts),
  ]);
  const assets = path.join(appDir, 'dist/assets');
  const text = fs
    .readdirSync(assets)
    .filter((f) => f.endsWith('.js'))
    .map((f) => fs.readFileSync(path.join(assets, f), 'utf8'))
    .join('\n');
  return { mark, has: (k) => text.includes(k), bytes: text.length, typeErrors };
}
