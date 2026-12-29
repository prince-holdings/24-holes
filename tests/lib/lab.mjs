// Throwaway PostgreSQL that behaves like a Supabase project's database. Nothing here can reach a real project.
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
const freePort = () =>
  new Promise((ok) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
// pgvector is not available here: vector columns become arrays, vector indexes are dropped, distance operators exist but mean nothing. Access rules are unaffected.
const noVector = (sql) =>
  /\bvector\b/i.test(sql)
    ? sql
        .replace(/create\s+extension\s+(if\s+not\s+exists\s+)?"?vector"?[^;]*;/gi, '')
        .replace(/create\s+index[^;]*?using\s+(hnsw|ivfflat)[^;]*;/gi, '')
        .replace(
          /\b(extensions\.|public\.)?(half)?vector\s*(\(\s*\d+\s*\))?(?=\s*(,|\)|not\b|null\b|default\b|;|\n|$|using\b))/gi,
          'real[]',
        )
    : sql;
// Skips extensions that only exist on the hosted service; everything else runs exactly as written.
const HOSTED_ONLY =
  /create\s+extension\s+(if\s+not\s+exists\s+)?"?(pg_cron|pg_net|supabase_vault|pg_graphql|pgsodium|pgjwt|pg_stat_statements|wrappers|http|postgis|pgmq|index_advisor|hypopg)"?[^;]*;/gi;
// SUPABASE_DEFAULTS=new (or lab({ defaults: 'new' })) models the default Supabase announced for new projects from May 30, 2026 and for new tables everywhere from
// October 30, 2026 (changelog 45329): new tables and sequences are closed to the API roles until a migration grants access. New functions lose the rights given by name, but anyone can still call them through PUBLIC (Supabase's docs, November 4, 2026).
const NEW_DEFAULTS =
  'alter default privileges for role postgres in schema public revoke select, insert, update, delete on tables from anon, authenticated, service_role; alter default privileges for role postgres in schema public revoke usage, select on sequences from anon, authenticated, service_role; alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, service_role;';
export async function lab({ defaults = process.env.SUPABASE_DEFAULTS ?? 'old' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'applab-'));
  const port = await freePort();
  const server = new EmbeddedPostgres({
    databaseDir: dir,
    user: 'supabase_admin',
    password: 'local',
    port,
    persistent: false,
    onLog: () => {},
    onError: () => {},
  });
  await server.initialise();
  await server.start();
  const db = new pg.Client({
    host: '127.0.0.1',
    port,
    user: 'supabase_admin',
    password: 'local',
    database: 'postgres',
  });
  await db.connect();
  await db.query(fs.readFileSync(new URL('./supabase-shim.sql', import.meta.url), 'utf8'));
  if (defaults === 'new') await db.query(NEW_DEFAULTS);
  await db.query('set search_path = public, extensions');
  const skipped = [];
  return {
    db,
    skipped,
    async migrate(folder) {
      const out = [];
      for (const f of fs
        .readdirSync(folder)
        .filter((x) => x.endsWith('.sql'))
        .sort()) {
        let sql = noVector(fs.readFileSync(path.join(folder, f), 'utf8'));
        sql = sql.replace(HOSTED_ONLY, (m) => {
          skipped.push(`${f}: ${m.replace(/\s+/g, ' ')}`);
          return '';
        });
        try {
          await db.query('set role postgres');
          await db.query(sql);
          out.push([f, 'ok']);
        } catch (e) {
          await db.query('rollback').catch(() => {});
          out.push([f, e.message]);
        }
        await db.query('reset role');
        await db.query('set search_path = public, extensions');
      }
      return out;
    },
    // Runs one statement the way the public API would run it for this caller, then undoes it.
    async as(who, sql, params = []) {
      const role = who.role ?? 'authenticated';
      await db.query('begin');
      try {
        await db.query(`select set_config('request.jwt.claims', $1, true)`, [
          JSON.stringify(role === 'anon' ? { role } : { role, sub: who.id, email: who.email, ...(who.claims ?? {}) }),
        ]);
        await db.query(`set local role ${role}`);
        const r = await db.query(sql, params);
        return { ok: true, count: r.rowCount, rows: r.rows };
      } catch (e) {
        return { ok: false, error: e.message };
      } finally {
        await db.query('rollback');
      }
    },
    async stop() {
      await db.end();
      await server.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
