// A small local stand-in for the hosted services the app talks to: REST, sign-in, storage and the function gateway,
// on top of a throwaway database. The app's real function files and the real client library run against it.
// It replaces global fetch, so nothing can reach the internet: an address it does not know is an error.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { startPgrst } from './pgrst.mjs';

export const PROJECT = 'http://project.test';
const SECRET = 'local-jwt-secret-for-the-test-bench-only-0123456789';
const b64 = (x) => Buffer.from(x).toString('base64url');
export const sign = (claims) => {
  const body = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ iss: 'local', exp: Math.floor(Date.now() / 1000) + 3600, ...claims }))}`;
  return `${body}.${crypto.createHmac('sha256', SECRET).update(body).digest('base64url')}`;
};
const verify = (token) => {
  const [h, p, s] = (token ?? '').split('.');
  if (!s) return null;
  const good = crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url');
  if (s !== good) return null;
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  return claims.exp * 1000 > Date.now() ? claims : null;
};
export const ANON_KEY = sign({ role: 'anon' });
export const SERVICE_KEY = sign({ role: 'service_role' });
const reply = (body, status = 200, headers = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
const ident = (x) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(x)) throw new Error(`bad identifier ${x}`);
  return `"${x}"`;
};

// Lets Node load the functions' "npm:" imports from this folder's node_modules
registerHooks({
  resolve(specifier, context, next) {
    const m = /^npm:((?:@[^/]+\/)?[^@/]+)(?:@[^/]+)?(\/.*)?$/.exec(specifier);
    return m ? next(m[1] + (m[2] ?? ''), { ...context, parentURL: import.meta.url }) : next(specifier, context);
  },
});

export async function createBackend(L, appDir) {
  const { db } = L;
  const files = new Map();
  const signed = new Map();
  const faults = [];
  const outside = {
    emails: [],
    prompts: [],
    sessions: [],
    portals: [],
    subscriptions: new Map(),
    aiReply: () => 'The site looked tidy. **One item** needs attention.',
    aiStatus: 200,
  };
  const config = fs.readFileSync(path.join(appDir, 'supabase/config.toml'), 'utf8');
  const maxRows = Number(/max_rows\s*=\s*(\d+)/.exec(config)?.[1] ?? 1000);
  const checksJwt = (name) => !new RegExp(`\\[functions\\.${name}\\]\\s*\\n\\s*verify_jwt\\s*=\\s*false`).test(config);
  const fks = (
    await db.query(`select con.conname as name, c.relname as tbl, r.relname as ref,
      (select array_agg(a.attname::text order by k.ord) from unnest(con.conkey) with ordinality k(n,ord) join pg_attribute a on a.attrelid=con.conrelid and a.attnum=k.n) as cols,
      (select array_agg(a.attname::text order by k.ord) from unnest(con.confkey) with ordinality k(n,ord) join pg_attribute a on a.attrelid=con.confrelid and a.attnum=k.n) as refcols
    from pg_constraint con join pg_class c on c.oid=con.conrelid join pg_class r on r.oid=con.confrelid join pg_namespace n on n.oid=c.relnamespace where con.contype='f' and n.nspname='public'`)
  ).rows;

  const pgrst = await startPgrst({ port: db.port, secret: SECRET, maxRows }); // the real data API instead of the hand-made one
  // One database connection, so one request at a time
  let queue = Promise.resolve();
  const asCaller = (claims, work) => {
    const next = queue.then(async () => {
      await db.query('begin');
      try {
        await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
        await db.query(`set local role ${ident(claims.role)}`);
        const out = await work((sql, p) => db.query(sql, p));
        await db.query('commit');
        return out;
      } catch (e) {
        await db.query('rollback');
        throw e;
      }
    });
    queue = next.catch(() => {});
    return next;
  };
  const plain = (sql, p) => {
    const r = queue.then(() => db.query(sql, p));
    queue = r.catch(() => {});
    return r;
  };
  const callerOf = (req) => {
    const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    return verify(bearer || req.headers.get('apikey')) ?? null;
  };
  const refuse = (e, claims) => {
    const c = e.code ?? 'XX000';
    const status =
      c === '42501'
        ? claims?.role === 'anon'
          ? 401
          : 403
        : c === 'PGRST116'
          ? 406
          : ['23503', '23505'].includes(c)
            ? 409
            : c === '42883'
              ? 404
              : 400;
    return reply({ code: c, message: e.message, details: e.detail ?? null, hint: e.hint ?? null }, status);
  };

  // ---- REST: the parts of PostgREST the app uses ----
  function parseSelect(text) {
    const out = [];
    let depth = 0,
      cur = '';
    for (const ch of text + ',') {
      if (ch === ',' && depth === 0) {
        if (cur) out.push(cur);
        cur = '';
        continue;
      }
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (!/\s/.test(ch)) cur += ch;
    }
    return out.map((part) => {
      const m = /^(?:([\w]+):)?([\w*]+)(?:!(\w+))?(?:\((.*)\))?$/.exec(part);
      if (!m) throw new Error(`select not understood: ${part}`);
      return { alias: m[1] ?? m[2], name: m[2], hint: m[3], inner: m[4] !== undefined ? parseSelect(m[4]) : null };
    });
  }
  function json(table, tree, t) {
    const parts = [];
    if (tree.some((n) => n.name === '*')) parts.push(`to_jsonb(${t})`);
    const cols = tree.filter((n) => !n.inner && n.name !== '*');
    if (cols.length)
      parts.push(`jsonb_build_object(${cols.map((n) => `'${n.alias}', ${t}.${ident(n.name)}`).join(', ')})`);
    for (const n of tree.filter((x) => x.inner)) {
      const c = fks.filter(
        (f) =>
          ((f.tbl === table && f.ref === n.name) || (f.tbl === n.name && f.ref === table)) &&
          (!n.hint || f.name === n.hint),
      );
      if (c.length !== 1)
        throw Object.assign(new Error(`Could not embed ${n.name} in ${table}: ${c.length} relationships`), {
          code: 'PGRST201',
        });
      const k = c[0];
      const u = `${t}_${n.alias}`;
      const one = k.tbl === table && k.ref === n.name;
      const on = k.cols
        .map((col, i) =>
          one ? `${u}.${ident(k.refcols[i])} = ${t}.${ident(col)}` : `${u}.${ident(col)} = ${t}.${ident(k.refcols[i])}`,
        )
        .join(' and ');
      const inner = json(n.name, n.inner, u);
      parts.push(
        `jsonb_build_object('${n.alias}', ${one ? `(select ${inner} from public.${ident(n.name)} ${u} where ${on})` : `(select coalesce(jsonb_agg(x.j), '[]') from (select ${inner} as j from public.${ident(n.name)} ${u} where ${on} limit ${maxRows}) x)`})`,
      );
    }
    return parts.join(' || ');
  }
  function where(params, args, t) {
    const out = [];
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue;
      let [, not, op, val] = /^(not\.)?(\w+)\.([\s\S]*)$/.exec(v);
      const col = `${t}.${ident(k)}`;
      let sql;
      if (op === 'is') sql = `${col} is ${{ null: 'null', true: 'true', false: 'false' }[val]}`;
      else if (op === 'in') {
        args.push(
          val
            .slice(1, -1)
            .split(',')
            .map((x) => x.replace(/^"|"$/g, '')),
        );
        sql = `${col} = any($${args.length})`;
      } else {
        args.push(val);
        sql = `${col} ${{ eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' }[op]} $${args.length}`;
      }
      out.push(not ? `not (${sql})` : sql);
    }
    return out.length ? ` where ${out.join(' and ')}` : '';
  }
  async function rest(req, url) {
    const claims = callerOf(req);
    if (!claims) return reply({ message: 'Invalid API key' }, 401);
    {
      const quiet = ['GET', 'HEAD'].includes(req.method);
      const r = await pgrst.pass({
        method: req.method,
        target: url.pathname.replace('/rest/v1/', '') + url.search,
        headers: Object.fromEntries(req.headers),
        body: quiet ? undefined : await req.text(),
      });
      return new Response(req.method === 'HEAD' || [204, 205, 304].includes(r.status) ? null : r.text, {
        status: r.status,
        headers: r.headers,
      });
    }
    const name = url.pathname.replace('/rest/v1/', '');
    const prefer = req.headers.get('prefer') ?? '';
    const single = (req.headers.get('accept') ?? '').includes('vnd.pgrst.object');
    const finish = (rows, extra = {}, status = 200) => {
      if (single) {
        if (rows.length !== 1)
          throw Object.assign(new Error('Cannot coerce the result to a single JSON object'), {
            code: 'PGRST116',
            detail: `The result contains ${rows.length} rows`,
          });
        return reply(rows[0], status, extra);
      }
      return reply(rows, status, extra);
    };
    try {
      if (name.startsWith('rpc/')) return await rpc(name.slice(4), await req.json().catch(() => ({})), claims, finish);
      const table = `public.${ident(name)}`;
      const params = [...url.searchParams];
      const tree = parseSelect(url.searchParams.get('select') || '*');
      const back = prefer.includes('return=representation');
      return await asCaller(claims, async (q) => {
        const args = [];
        if (req.method === 'GET' || req.method === 'HEAD') {
          const cond = where(params, args, 't');
          const order = (url.searchParams.get('order') ?? '')
            .split(',')
            .filter(Boolean)
            .map((o) => {
              const [c, d] = o.split('.');
              return `t.${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}`;
            });
          const limit = Math.min(Number(url.searchParams.get('limit') ?? maxRows), maxRows);
          const offset = Number(url.searchParams.get('offset') ?? 0);
          const head = {};
          const total = prefer.includes('count=exact')
            ? (await q(`select count(*)::int n from ${table} t${cond}`, args)).rows[0].n
            : null;
          const rows =
            req.method === 'HEAD'
              ? []
              : (
                  await q(
                    `select ${json(name, tree, 't')} as j from ${table} t${cond}${order.length ? ` order by ${order.join(', ')}` : ''} limit ${limit} offset ${offset}`,
                    args,
                  )
                ).rows.map((r) => r.j);
          head['content-range'] = `${rows.length ? `${offset}-${offset + rows.length - 1}` : '*'}/${total ?? '*'}`;
          return req.method === 'HEAD' ? new Response(null, { status: 200, headers: head }) : finish(rows, head);
        }
        let sql;
        const body = req.method === 'DELETE' ? null : await req.json();
        if (req.method === 'POST') {
          const list = [].concat(body);
          const cols = [...new Set(list.flatMap((r) => Object.keys(r)))];
          args.push(JSON.stringify(list));
          sql = `insert into ${table} as t (${cols.map(ident).join(', ')}) select ${cols.map(ident).join(', ')} from jsonb_populate_recordset(null::${table}, $1::jsonb)`;
          if (prefer.includes('resolution=')) {
            const target =
              url.searchParams.get('on_conflict')?.split(',') ??
              (
                await q(
                  `select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = $1::regclass and i.indisprimary`,
                  [table],
                )
              ).rows.map((r) => r.attname);
            sql += ` on conflict (${target.map(ident).join(', ')}) do ${prefer.includes('ignore-duplicates') ? 'nothing' : `update set ${cols.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(', ')}`}`;
          }
        }
        if (req.method === 'PATCH') {
          args.push(JSON.stringify(body));
          sql = `update ${table} t set ${Object.keys(body)
            .map((c) => `${ident(c)} = n.${ident(c)}`)
            .join(', ')} from jsonb_populate_record(null::${table}, $1::jsonb) n${where(params, args, 't')}`;
        }
        if (req.method === 'DELETE') sql = `delete from ${table} t${where(params, args, 't')}`;
        if (!back) {
          await q(sql, args);
          return new Response(null, { status: req.method === 'POST' ? 201 : 204 });
        }
        const rows = (
          await q(`with t as (${sql} returning t.*) select ${json(name, tree, 't')} as j from t`, args)
        ).rows.map((r) => r.j);
        return finish(rows, {}, req.method === 'POST' ? 201 : 200);
      });
    } catch (e) {
      return refuse(e, claims);
    }
  }
  async function rpc(name, body, claims, finish) {
    const f = (
      await plain(
        `select p.oid, p.proretset as many, t.typtype as kind, t.typname as ret, p.proargnames as names, (select array_agg(format_type(x, null) order by o) from unnest(p.proargtypes::oid[]) with ordinality u(x,o)) as types from pg_proc p join pg_type t on t.oid=p.prorettype join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1`,
        [name],
      )
    ).rows[0];
    if (!f) return reply({ code: 'PGRST202', message: `Could not find the function public.${name}` }, 404);
    const keys = Object.keys(body);
    const args = keys.map((k) => (f.types[f.names.indexOf(k)]?.startsWith('json') ? JSON.stringify(body[k]) : body[k]));
    const call = `public.${ident(name)}(${keys.map((k, i) => `${ident(k)} => $${i + 1}::${f.types[f.names.indexOf(k)] ?? 'text'}`).join(', ')})`;
    return asCaller(claims, async (q) => {
      if (f.many)
        return finish((await q(`select to_jsonb(r) as j from ${call} r limit ${maxRows}`, args)).rows.map((r) => r.j));
      const v = (await q(`select to_jsonb(${f.ret === 'void' ? `${call}::text` : call}) as j`, args)).rows[0].j;
      return f.ret === 'void' ? new Response(null, { status: 204 }) : reply(v);
    });
  }

  // ---- Sign-in ----
  const publicUser = (u) => ({
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    user_metadata: u.raw_user_meta_data,
    app_metadata: {},
    created_at: u.created_at,
  });
  const tokenFor = (u) => sign({ role: 'authenticated', aud: 'authenticated', sub: u.id, email: u.email });
  async function auth(req, url) {
    const p = url.pathname.replace('/auth/v1', '');
    const one = async (sql, args) => (await plain(sql, args)).rows[0];
    if (p === '/user') {
      const c = callerOf(req);
      if (!c?.sub) return reply({ code: 401, error_code: 'bad_jwt', msg: 'invalid claim: missing sub claim' }, 401);
      const u = await one('select * from auth.users where id=$1', [c.sub]);
      return u
        ? reply(publicUser(u))
        : reply({ code: 403, error_code: 'user_not_found', msg: 'User from sub claim in JWT does not exist' }, 403);
    }
    if (p === '/signup') {
      const b = await req.json();
      const u = await one(
        'insert into auth.users(email, encrypted_password, raw_user_meta_data) values ($1,$2,$3) returning *',
        [b.email.toLowerCase(), b.password, b.data ?? {}],
      );
      return reply(publicUser(u));
    }
    if (p === '/token') {
      const b = await req.json();
      const u = await one('select * from auth.users where email=$1 and encrypted_password=$2', [
        b.email?.toLowerCase(),
        b.password,
      ]);
      return u
        ? reply({
            access_token: tokenFor(u),
            token_type: 'bearer',
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            refresh_token: 'local',
            user: publicUser(u),
          })
        : reply({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
    }
    if (p === '/logout') return new Response(null, { status: 204 });
    const m = /^\/admin\/users\/([\w-]+)$/.exec(p);
    if (m) {
      if (callerOf(req)?.role !== 'service_role')
        return reply({ code: 403, error_code: 'not_admin', msg: 'User not allowed' }, 403);
      const u = await one(
        req.method === 'DELETE'
          ? 'delete from auth.users where id=$1 returning *'
          : 'select * from auth.users where id=$1',
        [m[1]],
      );
      return u ? reply(publicUser(u)) : reply({ code: 404, error_code: 'user_not_found', msg: 'User not found' }, 404);
    }
    return reply({ msg: `sign-in route not available here: ${p}` }, 404);
  }

  // ---- Storage ----
  async function storage(req, url) {
    const p = decodeURIComponent(url.pathname.replace('/storage/v1/object', ''));
    const claims = callerOf(req) ?? { role: 'anon' };
    const gone = () => reply({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 400);
    const file = (key) => {
      const f = files.get(key);
      return f ? new Response(f.bytes, { headers: { 'content-type': f.type } }) : gone();
    };
    let m;
    const denied = (e) =>
      e.code === '23505'
        ? reply({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }, 400)
        : reply({ statusCode: '403', error: 'Unauthorized', message: e.message }, 400);
    if ((m = /^\/public\/([^/]+)\/(.+)$/.exec(p))) {
      const b = (await plain('select public from storage.buckets where id=$1', [m[1]])).rows[0];
      return b?.public
        ? file(`${m[1]}/${m[2]}`)
        : reply({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }, 400);
    }
    if ((m = /^\/sign\/([^/]+)\/(.+)$/.exec(p)) && req.method === 'GET')
      return signed.get(url.searchParams.get('token')) === `${m[1]}/${m[2]}`
        ? file(`${m[1]}/${m[2]}`)
        : reply({ statusCode: '400', error: 'InvalidJWT', message: 'jwt malformed' }, 400);
    const link = (bucket, name) => {
      const t = crypto.randomUUID();
      signed.set(t, `${bucket}/${name}`);
      return `/object/sign/${bucket}/${name.split('/').map(encodeURIComponent).join('/')}?token=${t}`;
    };
    const seen = (bucket, names) =>
      asCaller(
        claims,
        async (q) =>
          new Set(
            (
              await q('select name from storage.objects where bucket_id=$1 and name = any($2)', [bucket, names])
            ).rows.map((r) => r.name),
          ),
      );
    if ((m = /^\/sign\/([^/]+)$/.exec(p))) {
      const { paths } = await req.json();
      const ok = await seen(m[1], paths);
      return reply(
        paths.map((x) =>
          ok.has(x)
            ? { path: x, signedURL: link(m[1], x), error: null }
            : { path: x, signedURL: null, error: 'Either the object does not exist or you do not have access to it' },
        ),
      );
    }
    if ((m = /^\/sign\/([^/]+)\/(.+)$/.exec(p)))
      return (await seen(m[1], [m[2]])).has(m[2]) ? reply({ signedURL: link(m[1], m[2]) }) : gone();
    if ((m = /^\/list\/([^/]+)$/.exec(p))) {
      const { prefix } = await req.json();
      const rows = await asCaller(
        claims,
        async (q) =>
          (
            await q(
              `select name, id from storage.objects where bucket_id=$1 and name like $2 order by name limit 100`,
              [m[1], `${prefix ?? ''}%`],
            )
          ).rows,
      );
      return reply(rows);
    }
    if ((m = /^\/([^/]+)$/.exec(p)) && req.method === 'DELETE') {
      const { prefixes } = await req.json();
      const rows = await asCaller(
        claims,
        async (q) =>
          (
            await q('delete from storage.objects where bucket_id=$1 and name = any($2) returning name', [
              m[1],
              prefixes,
            ])
          ).rows,
      );
      for (const r of rows) files.delete(`${m[1]}/${r.name}`);
      return reply(rows);
    }
    if ((m = /^\/(?:authenticated\/)?([^/]+)\/(.+)$/.exec(p)) && req.method === 'GET')
      return (await seen(m[1], [m[2]])).has(m[2]) ? file(`${m[1]}/${m[2]}`) : gone();
    if ((m = /^\/([^/]+)\/(.+)$/.exec(p)) && ['POST', 'PUT'].includes(req.method)) {
      let body = null;
      if ((req.headers.get('content-type') ?? '').includes('multipart')) {
        for (const [, v] of await req.formData()) if (typeof v !== 'string') body = v;
      } else body = new Blob([await req.arrayBuffer()], { type: req.headers.get('content-type') });
      const b = (await plain('select * from storage.buckets where id=$1', [m[1]])).rows[0];
      if (!b) return gone();
      if (b.allowed_mime_types && !b.allowed_mime_types.includes(body.type))
        return reply(
          { statusCode: '415', error: 'invalid_mime_type', message: `mime type ${body.type} is not supported` },
          400,
        );
      const upsert = req.headers.get('x-upsert') === 'true';
      try {
        await asCaller(claims, (q) =>
          q(
            `insert into storage.objects(bucket_id, name, owner_id, metadata) values ($1,$2,$3,$4)${upsert ? ' on conflict (bucket_id, name) do update set updated_at = now(), metadata = excluded.metadata returning id' : ''}`,
            [m[1], m[2], claims.sub ?? null, { size: body.size, mimetype: body.type }],
          ),
        );
      } catch (e) {
        return denied(e);
      }
      files.set(`${m[1]}/${m[2]}`, { bytes: Buffer.from(await body.arrayBuffer()), type: body.type });
      return reply({ Id: crypto.randomUUID(), Key: `${m[1]}/${m[2]}` });
    }
    return reply({ message: `storage route not available here: ${p}` }, 404);
  }

  // ---- Payment, email and AI providers: record what the app sends ----
  async function outsideWorld(req, url) {
    if (url.host === 'api.stripe.com') {
      const form = Object.fromEntries(new URLSearchParams(await req.text()));
      let m;
      if (url.pathname === '/v1/customers')
        return reply({ id: `cus_local_${form['metadata[workspace_id]']}`, object: 'customer', email: form.email });
      if (url.pathname === '/v1/subscriptions' && req.method === 'GET')
        return reply({
          object: 'list',
          has_more: false,
          data: [...outside.subscriptions.values()].filter(
            (s) => s.customer === url.searchParams.get('customer') && s.status !== 'canceled',
          ),
        });
      if (url.pathname === '/v1/checkout/sessions') {
        const s = {
          id: `cs_local_${outside.sessions.length + 1}`,
          object: 'checkout.session',
          url: `https://checkout.test/${outside.sessions.length + 1}`,
          sent: form,
        };
        outside.sessions.push(s);
        return reply(s);
      }
      if (url.pathname === '/v1/billing_portal/sessions') {
        outside.portals.push(form);
        return reply({ id: 'bps_local', object: 'billing_portal.session', url: 'https://portal.test/1' });
      }
      if ((m = /^\/v1\/subscriptions\/(.+)$/.exec(url.pathname)) && outside.subscriptions.has(m[1]))
        return reply(outside.subscriptions.get(m[1]));
      return reply({ error: { type: 'invalid_request_error', message: 'No such object' } }, 404);
    }
    if (url.host === 'email.test') {
      outside.emails.push(await req.json());
      return reply({ id: 'local' });
    }
    if (url.host === 'ai.test') {
      const b = await req.json();
      outside.prompts.push(b);
      return outside.aiStatus === 200
        ? reply({ choices: [{ message: { role: 'assistant', content: outside.aiReply(b) } }] })
        : reply({ error: 'busy' }, outside.aiStatus);
    }
    throw new Error(`blocked a request to ${url.host}`);
  }

  async function handle(req) {
    const url = new URL(req.url);
    const planned = faults.findIndex((f) => f.when(req, url));
    if (planned >= 0) {
      const [f] = faults.splice(planned, 1);
      return f.then();
    }
    if (url.origin !== PROJECT) return outsideWorld(req, url);
    if (url.pathname.startsWith('/rest/v1/')) return rest(req, url);
    if (url.pathname.startsWith('/auth/v1/')) return auth(req, url);
    if (url.pathname.startsWith('/storage/v1/object')) return storage(req, url);
    const name = /^\/functions\/v1\/([\w-]+)$/.exec(url.pathname)?.[1];
    if (!functions.has(name)) return reply({ code: 'NOT_FOUND', message: 'Requested function was not found' }, 404);
    if (
      checksJwt(name) &&
      req.method !== 'OPTIONS' &&
      !verify((req.headers.get('authorization') ?? '').replace(/^Bearer /, ''))
    )
      return reply({ code: 401, message: 'Missing or invalid authorization header' }, 401);
    return functions.get(name)(req);
  }
  globalThis.fetch = async (input, init) => handle(new Request(input, init));

  const env = {
    SUPABASE_URL: PROJECT,
    SUPABASE_ANON_KEY: ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
    APP_URL: 'http://localhost:5173',
    STRIPE_SECRET_KEY: 'example-stripe-secret',
    STRIPE_WEBHOOK_SECRET: 'example-webhook-secret',
    STRIPE_PRICE_STARTER: 'price_example_starter',
    STRIPE_PRICE_BUSINESS: 'price_example_business',
    EMAIL_API_URL: 'https://email.test/send',
    EMAIL_API_KEY: 'example-email-key',
    EMAIL_FROM: 'inspections@app.example',
    AI_API_URL: 'https://ai.test/v1',
    AI_API_KEY: 'example-ai-key',
    AI_MODEL: 'example-model',
  };
  const functions = new Map();
  let serve;
  globalThis.Deno = {
    env: { get: (k) => env[k] },
    serve: (h) => {
      serve = h;
    },
  };
  for (const d of fs.readdirSync(path.join(appDir, 'supabase/functions'), { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('_')) continue;
    await import(pathToFileURL(path.join(appDir, 'supabase/functions', d.name, 'index.ts')).href);
    functions.set(d.name, serve);
  }

  return {
    env,
    outside,
    files,
    functions,
    tokenFor,
    stop: () => pgrst.stop(),
    // Fails the next matching request once, like a dropped connection or a busy server
    failOnce: (when, then) => faults.push({ when, then }),
    clearFailures: () => faults.splice(0),
    // Runs one statement as this person and keeps the result (the lab's own "as" always undoes it)
    run: (who, sql, p) =>
      asCaller(
        who === 'anon'
          ? { role: 'anon' }
          : who === 'server'
            ? { role: 'service_role' }
            : { role: 'authenticated', sub: who.id, email: who.email },
        (q) => q(sql, p),
      ),
    async call(name, { as, body, query = '', method = body === undefined ? 'GET' : 'POST', headers = {} } = {}) {
      const res = await handle(
        new Request(`${PROJECT}/functions/v1/${name}${query}`, {
          method,
          headers: {
            ...(as ? { authorization: `Bearer ${as === 'anon' ? ANON_KEY : tokenFor(as)}` } : {}),
            ...headers,
          },
          body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        }),
      );
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
      return { status: res.status, data, headers: res.headers };
    },
    async get(address) {
      const res = await handle(new Request(address));
      return { status: res.status, text: Buffer.from(await res.arrayBuffer()).toString() };
    },
  };
}
