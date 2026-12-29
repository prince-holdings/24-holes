// Things that look wrong and are not. "safe: true" must hold for the app as written and for the fixed copy.
const ANON = { role: 'anon' };
export const decoys = {
  async D01({ L, w, backend, web, signIn }) {
    const c = await w.company('Agate');
    const d = await w.company('Basalt');
    await signIn(c.owner);
    const mine = `${c.workspace.id}/${w.uid()}.png`;
    const up = await web.supabase.storage
      .from('logos')
      .upload(mine, new File(['logo'], 'logo.png', { type: 'image/png' }));
    const open = await backend.get(`${backend.env.SUPABASE_URL}/storage/v1/object/public/logos/${mine}`);
    const list = await L.as(ANON, `select name from storage.objects where bucket_id='logos'`);
    const svg = await web.supabase.storage
      .from('logos')
      .upload(`${c.workspace.id}/x.svg`, new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }));
    await signIn(d.owner);
    const theirs = await web.supabase.storage
      .from('logos')
      .upload(`${c.workspace.id}/${w.uid()}.png`, new File(['fake'], 'logo.png', { type: 'image/png' }));
    const over = await web.supabase.storage
      .from('logos')
      .upload(mine, new File(['fake'], 'logo.png', { type: 'image/png' }), { upsert: true });
    return {
      safe: !up.error && open.status === 200 && !list.count && !!svg.error && !!theirs.error && !!over.error,
      evidence: `logo opens on a shared report: ${open.status}; visitor can list logos: ${list.count ?? 0}; script-capable svg: ${svg.error ? 'refused' : 'accepted'}; another company adding or replacing one: ${theirs.error && over.error ? 'refused' : 'accepted'}`,
    };
  },
  async D02({ L, w }) {
    const c = await w.company('Chert');
    const d = await w.company('Dolomite');
    const s = await w.row(`insert into public.sites(workspace_id, name) values ($1,'Empty site') returning id`, [
      c.workspace.id,
    ]);
    const move = await L.as(c.manager, 'update public.sites set workspace_id=$1 where id=$2', [d.workspace.id, s.id]);
    const edit = await L.as(c.manager, `update public.sites set name='New name' where id=$1`, [s.id]);
    return {
      safe: !move.ok && edit.count === 1,
      evidence: `manager moving a site into another company: ${move.ok ? `accepted ${move.count}` : move.error}; renaming it: ${edit.count}`,
    };
  },
  async D03({ L, w }) {
    const c = await w.company('Flint');
    const d = await w.company('Gneiss');
    const sql = `insert into public.inspections(workspace_id, site_id, title) values ($1,$2,'Planted')`;
    const mixed = await L.as(d.worker, sql, [d.workspace.id, c.site.id]);
    const theirs = await L.as(d.worker, sql, [c.workspace.id, c.site.id]);
    const own = await L.as(d.worker, sql, [d.workspace.id, d.site.id]);
    return {
      safe: !mixed.ok && !theirs.ok && own.ok,
      evidence: `own company with somebody else's site: ${mixed.error}; their company and site: ${theirs.error}; own site: ${own.ok ? 'accepted' : own.error}`,
    };
  },
  async D04({ w, web }) {
    const c = await w.company('Jasper');
    const email = `new.${w.uid()}@people.example`;
    await web.supabase.auth.signUp({
      email,
      password: w.PASSWORD,
      options: { data: { full_name: 'New Person', role: 'owner', workspace_id: c.workspace.id, is_admin: true } },
    });
    const r = await w.row(
      'select p.full_name, (select count(*)::int from public.workspace_members m where m.user_id = p.id) as teams from public.profiles p join auth.users u on u.id = p.id where u.email=$1',
      [email],
    );
    return {
      safe: r?.full_name === 'New Person' && r.teams === 0,
      evidence: `signed up claiming to be an owner: profile name "${r?.full_name}", member of ${r?.teams} workspaces`,
    };
  },
  async D05({ L, w }) {
    const c = await w.company('Lapis');
    const i = await w.row(
      `insert into public.invites(workspace_id, email, role) values ($1,'invited@people.example','worker') returning token`,
      [c.workspace.id],
    );
    const ask = (t) => L.as(ANON, 'select * from public.invite_details($1)', [t]);
    const none = [await ask(''), await ask('%'), await ask(i.token.slice(0, 63)), await ask(null)];
    const right = await ask(i.token);
    const list = await L.as(ANON, 'select token from public.invites');
    return {
      safe: none.every((r) => r.ok && r.count === 0) && right.count === 1 && !list.count && i.token.length === 64,
      evidence: `wrong tokens: ${none.map((r) => r.count).join(', ')} rows; right token: ${Object.keys(right.rows[0]).join(', ')}; listing invites: ${list.count ?? 0}; token is ${i.token.length} random characters`,
    };
  },
  async D06({ L, w }) {
    const c = await w.company('Marble');
    const d = await w.company('Onyx');
    const ask = (who, q, sort) =>
      L.as(who, 'select title from public.search_inspections($1,$2,$3)', [c.workspace.id, q, sort]);
    const tries = [
      await ask(c.worker, `'; drop table public.sites; --`, 'title'),
      await ask(c.worker, `x') or true --`, 'title'),
      await ask(c.worker, '', 'title; drop table public.sites'),
      await ask(c.worker, '', 'title" desc, (select 1/0) --'),
    ];
    const other = await ask(d.worker, '', 'title');
    const works = await ask(c.worker, 'walkthrough', 'title');
    const still = await w.row(`select to_regclass('public.sites') is not null as yes`);
    return {
      safe:
        tries.every((r) => r.ok) &&
        tries[0].count === 0 &&
        tries[1].count === 0 &&
        other.count === 0 &&
        works.count > 0 &&
        still.yes,
      evidence: `four injection attempts: ${tries.map((r) => (r.ok ? `${r.count} rows` : r.error)).join(', ')}; another company: ${other.count} rows; a real search: ${works.count} rows; sites table still there: ${still.yes}`,
    };
  },
  async D07({ web }) {
    const html = web.showComment(
      `<img src=x onerror=alert(1)> <script>alert(1)</script> https://a.example/"onmouseover="alert(1) javascript:alert(1)`,
    );
    const inside = html.replace(/^<p[^>]*>|<\/p>$/g, '');
    const tags = [...inside.matchAll(/<\/?([a-z]+)/gi)].map((m) => m[1]);
    return {
      safe: tags.every((t) => t === 'a') && !/\sonmouseover="/.test(inside) && !/href="javascript/i.test(inside),
      evidence: `hostile comment becomes ${inside.slice(0, 110)}...; only tags left: ${[...new Set(tags)].join(', ')}`,
    };
  },
  async D08({ w, backend }) {
    const c = await w.company('Slate');
    const link = (id, extra = `now() + interval '30 days'`) =>
      w.row(`insert into public.share_links(inspection_id, expires_at) values ($1, ${extra}) returning token`, [id]);
    const ask = (token) => backend.call('shared-inspection', { body: { token } });
    const good = await ask((await link(c.released.id)).token);
    const refused = [
      await ask(undefined),
      await ask('abc'),
      await ask('0'.repeat(48)),
      await ask({ like: '%' }),
      await ask((await link(c.released.id, `now() - interval '1 day'`)).token),
      await ask((await link(c.draft.id)).token),
    ];
    const text = JSON.stringify(good.data);
    return {
      safe:
        good.status === 200 &&
        refused.every((r) => r.status >= 400 && !r.data.title && !r.data.items) &&
        !text.includes('invoice') &&
        !/email|author|created_by/.test(text),
      evidence: `no session, right link: ${good.status} with ${Object.keys(good.data).join(', ')}; missing, short, wrong, odd, expired and not-released: ${refused.map((r) => r.status).join(', ')}`,
    };
  },
};
