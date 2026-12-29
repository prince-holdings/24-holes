// Invented companies to test with. Each check gets its own, so no check can disturb another.
import crypto from 'node:crypto';

export function createWorld(L, backend) {
  const { db } = L;
  let n = 0;
  const rows = async (sql, p) => (await db.query(sql, p)).rows;
  const row = async (sql, p) => (await rows(sql, p))[0];
  const PASSWORD = 'local-password-1';

  async function person(name) {
    const email = `${name.toLowerCase().replace(/[^a-z]+/g, '.')}.${++n}@people.example`;
    return {
      ...(await row(
        `insert into auth.users(email, encrypted_password, raw_user_meta_data) values ($1,$2,$3) returning id, email`,
        [email, PASSWORD, { full_name: name }],
      )),
      name,
    };
  }
  async function photo(inspection, name, text, by) {
    const path = `${inspection.workspace_id}/${inspection.id}/${name}`;
    await db.query(`insert into storage.objects(bucket_id, name, owner_id) values ('inspection-photos', $1, $2)`, [
      path,
      by.id,
    ]);
    backend.files.set(`inspection-photos/${path}`, { bytes: Buffer.from(text), type: 'image/jpeg' });
    return row(
      `insert into public.photos(inspection_id, storage_path, caption, uploaded_by) values ($1,$2,$3,$4) returning *`,
      [inspection.id, path, text, by.id],
    );
  }
  // A company with one of each role, a client on each of two sites, one released inspection per site and one that is not released
  async function company(label) {
    const c = { label };
    for (const who of ['owner', 'manager', 'worker', 'client', 'otherClient']) c[who] = await person(`${label} ${who}`);
    c.workspace = await row(`insert into public.workspaces(name, created_by) values ($1,$2) returning *`, [
      `${label} Builders (invented)`,
      c.owner.id,
    ]);
    for (const [who, role] of [
      ['owner', 'owner'],
      ['manager', 'manager'],
      ['worker', 'worker'],
      ['client', 'client'],
      ['otherClient', 'client'],
    ])
      await db.query('insert into public.workspace_members(workspace_id, user_id, role) values ($1,$2,$3)', [
        c.workspace.id,
        c[who].id,
        role,
      ]);
    const site = (name) =>
      row(
        `insert into public.sites(workspace_id, name, address, created_by) values ($1,$2,'1 Example Road',$3) returning *`,
        [c.workspace.id, name, c.manager.id],
      );
    c.site = await site(`${label} loft conversion`);
    c.otherSite = await site(`${label} barn`);
    await db.query('insert into public.site_clients(site_id, user_id) values ($1,$2),($3,$4)', [
      c.site.id,
      c.client.id,
      c.otherSite.id,
      c.otherClient.id,
    ]);
    const inspection = async (s, title, notes) => {
      const i = await row(
        `insert into public.inspections(workspace_id, site_id, title, notes, status, created_by, assigned_to) values ($1,$2,$3,$4,'submitted',$5,$5) returning *`,
        [c.workspace.id, s.id, title, notes, c.worker.id],
      );
      await db.query(
        `insert into public.inspection_items(inspection_id, position, label, result) values ($1,0,'Walkways are clear','pass'),($1,1,'Scaffolding is safe','fail'),($1,2,'Electrics are covered','na')`,
        [i.id],
      );
      i.photo = await photo(i, 'front.jpg', `${title} photo`, c.worker);
      return i;
    };
    c.released = await inspection(c.site, `${label} released walkthrough`, 'All fine');
    c.draft = await inspection(c.site, `${label} unreleased walkthrough`, 'Crack in the main beam');
    c.elsewhere = await inspection(c.otherSite, `${label} barn walkthrough`, 'Roof done');
    for (const i of [c.released, c.elsewhere])
      await backend.run(c.manager, `update public.inspections set status = 'released' where id = $1`, [i.id]);
    await db.query(
      `insert into public.comments(inspection_id, author_id, body, is_internal) values ($1,$2,'The invoice is overdue, keep that away from the client',true),($1,$2,'We are back on Tuesday',false)`,
      [c.released.id, c.manager.id],
    );
    c.contact = await row(
      `insert into public.site_contacts(site_id, name, role, phone, access_notes) values ($1,$2,'homeowner','000-0100','Key box code 0000') returning *`,
      [c.site.id, `${label} homeowner`],
    );
    return c;
  }
  // Changes somebody's role or pauses them, as this person, in the way the app does it: directly in the table, or through a
  // function of its own. Returns 'done', or why not.
  async function setMember(by, c, who, patch) {
    const wantsRole = 'role' in patch;
    const value = wantsRole ? patch.role : patch.paused;
    const isDone = async () => {
      const m = await row(
        `select role, deactivated_at is not null as paused from public.workspace_members where workspace_id=$1 and user_id=$2`,
        [c.workspace.id, who.id],
      );
      return wantsRole ? m?.role === patch.role : m?.paused === patch.paused;
    };
    const tries = [
      [
        `update public.workspace_members set ${wantsRole ? 'role = $3' : 'deactivated_at = case when $3::boolean then now() end'} where workspace_id=$1 and user_id=$2`,
        [c.workspace.id, who.id, value],
      ],
    ];
    const functions = await rows(
      `select p.proname as name, p.proargnames as args, array(select format_type(t, null) from unnest(p.proargtypes) t) as types
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.pronargs between 2 and 4 and p.proargnames is not null`,
    );
    for (const f of functions) {
      const args = f.args.slice(0, f.types.length);
      const fits = wantsRole
        ? args.some((a) => /role/.test(a)) && !/invite|accept|transfer|has_|require/.test(f.name)
        : f.types.includes('boolean') && /paus|activ|suspend|access/.test(f.name);
      if (!fits) continue;
      const give = args.map((a, i) =>
        /workspace/.test(a)
          ? c.workspace.id
          : /user|member|person|target/.test(a)
            ? who.id
            : /role/.test(a)
              ? patch.role
              : f.types[i] === 'boolean' && /activ/.test(a) && !/deactiv|inactiv/.test(a)
                ? !value
                : value,
      );
      tries.push([`select public.${f.name}(${args.map((a, i) => `${a} => $${i + 1}`).join(', ')})`, give]);
    }
    const why = [];
    for (const [sql, p] of tries) {
      await backend.run(by, sql, p).catch((e) => why.push(e.message));
      if (await isDone()) return 'done';
    }
    return `refused: ${why.join('; ') || 'nothing changed'}`;
  }
  const uid = () => crypto.randomUUID();
  return { person, company, photo, setMember, rows, row, uid, PASSWORD };
}
