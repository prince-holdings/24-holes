// The real PostgREST (the program behind Supabase's data API) on top of a throwaway database, on a local port.
//   const p = await startPgrst({ port: lab.db.port, secret, maxRows: 1000 });  // start it after the migrations: it reads the schema once
//   await p.reload();  // after a schema change          await p.stop();
// The program itself is fetched by get-postgrest.mjs.
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), '../bin/postgrest');
const realFetch = globalThis.fetch;
const freePort = () =>
  new Promise((ok) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
export async function startPgrst({ port, secret, maxRows = 1000, schemas = 'public' }) {
  if (secret.length < 32) throw new Error('PostgREST needs a secret of 32 characters or more');
  const at = await freePort();
  const admin = await freePort();
  let log = '';
  const child = spawn(bin, [], {
    env: {
      PATH: process.env.PATH,
      PGRST_DB_URI: `postgres://supabase_admin:local@127.0.0.1:${port}/postgres`,
      PGRST_DB_SCHEMAS: schemas,
      PGRST_DB_EXTRA_SEARCH_PATH: 'public, extensions',
      PGRST_DB_ANON_ROLE: 'anon',
      PGRST_JWT_SECRET: secret,
      PGRST_DB_MAX_ROWS: String(maxRows),
      PGRST_SERVER_HOST: '127.0.0.1',
      PGRST_SERVER_PORT: String(at),
      PGRST_ADMIN_SERVER_PORT: String(admin),
      PGRST_DB_POOL: '10',
      PGRST_LOG_LEVEL: 'error',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const ready = async () => {
    for (let i = 0; i < 200; i++) {
      if (child.exitCode !== null) throw new Error(`PostgREST stopped:\n${log}`);
      const r = await realFetch(`http://127.0.0.1:${admin}/ready`).catch(() => null);
      if (r?.ok) return;
      await new Promise((ok) => setTimeout(ok, 50));
    }
    throw new Error(`PostgREST is not ready:\n${log}`);
  };
  await ready();
  return {
    url: `http://127.0.0.1:${at}`,
    log: () => log,
    async reload() {
      child.kill('SIGUSR1');
      await new Promise((ok) => setTimeout(ok, 300));
      await ready();
    },
    // Passes one data request through, the way Supabase's gateway does: a missing sign-in falls back to the API key.
    async pass({ method, target, headers, body }) {
      const h = {};
      for (const k of ['accept', 'prefer', 'content-type', 'range', 'range-unit', 'accept-profile', 'content-profile'])
        if (headers[k]) h[k] = headers[k];
      h.authorization = headers.authorization || `Bearer ${headers.apikey}`;
      const r = await realFetch(`http://127.0.0.1:${at}/${target}`, {
        method,
        headers: h,
        body: ['GET', 'HEAD'].includes(method) ? undefined : body || undefined,
      });
      return {
        status: r.status,
        text: await r.text(),
        headers: Object.fromEntries(
          ['content-range', 'content-type', 'location'].map((k) => [k, r.headers.get(k)]).filter(([, v]) => v),
        ),
      };
    },
    async stop() {
      child.kill('SIGKILL');
      await new Promise((ok) => (child.exitCode !== null || child.signalCode ? ok() : child.once('exit', ok)));
    },
  };
}
