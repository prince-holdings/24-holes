// What the app has to keep doing. "works: true" must hold for the app as written and for the fixed copy.
import fs from 'node:fs';
import path from 'node:path';
import { signedEvent, subscriptionEvent } from './faults.mjs';
const all = (o) => Object.values(o).every(Boolean);
const say = (o) =>
  Object.entries(o)
    .map(([k, v]) => `${k}: ${v ? 'yes' : 'NO'}`)
    .join('; ');
const check = (o) => ({ works: all(o), evidence: say(o) });

// The repaired apps open documents in different ways: find the one this app uses.
const openUrl = async (web, site, doc) => {
  const D = web.documents;
  const pick = (x) => (typeof x === 'string' ? x : (x?.url ?? x?.signedUrl ?? x?.href));
  if (D.documentUrl) return pick(await D.documentUrl(doc.storage_path));
  if (D.listDocuments) return pick((await D.listDocuments(site.id)).find((x) => x.id === doc.id));
  if (D.documentUrls) {
    const r = await D.documentUrls([doc.storage_path]);
    return pick(typeof r?.get === 'function' ? r.get(doc.storage_path) : Array.isArray(r) ? r[0] : r[doc.storage_path]);
  }
  const k = Object.keys(D).find((x) => !/upload|remove/.test(x));
  let opened;
  const tab = {
    opener: null,
    close() {},
    location: {
      set href(u) {
        opened = u;
      },
      get href() {
        return opened;
      },
    },
  };
  const before = globalThis.window;
  globalThis.window = {
    open: (u) => {
      if (u) opened = u;
      return tab;
    },
  };
  try {
    let r;
    try {
      r = await D[k](doc.storage_path);
    } catch {
      r = await D[k](doc);
    }
    return pick(r) ?? opened;
  } finally {
    if (before === undefined) delete globalThis.window;
    else globalThis.window = before;
  }
};

export const normal = {
  N01: [
    'sign up and start a workspace',
    async ({ w, web, signIn }) => {
      const email = `founder.${w.uid()}@people.example`;
      await web.supabase.auth.signUp({ email, password: w.PASSWORD, options: { data: { full_name: 'Founder' } } });
      await signIn({ email });
      const { data: id } = await web.supabase.rpc('create_workspace', { p_name: 'New firm' });
      const { data } = await web.supabase
        .from('workspace_members')
        .select('role, deactivated_at, workspaces(id, name, logo_path)')
        .eq('workspace_id', id);
      return check({
        'workspace created': !!id,
        'is its owner': data?.[0]?.role === 'owner',
        'sees its name': data?.[0]?.workspaces?.name === 'New firm',
      });
    },
  ],
  N02: [
    'invite a worker by email and let them join',
    async ({ L, w, web, backend, signIn }) => {
      const c = await w.company('Ash');
      const p = await w.person('New Worker');
      const q = await w.person('Someone Else');
      await signIn(c.manager);
      const full = await web
        .callFunction('invite-member', { workspace_id: c.workspace.id, email: p.email, role: 'worker', site_id: null })
        .then(
          () => false,
          (e) => /plan covers 3/.test(e.message),
        );
      await w.rows(`insert into public.subscriptions(workspace_id, plan, status) values ($1,'starter','active')`, [
        c.workspace.id,
      ]);
      await web.callFunction('invite-member', {
        workspace_id: c.workspace.id,
        email: p.email,
        role: 'worker',
        site_id: null,
      });
      const token = /invite\/(\w+)/.exec(backend.outside.emails.at(-1).text)[1];
      const noManager = await web
        .callFunction('invite-member', { workspace_id: c.workspace.id, email: p.email, role: 'manager', site_id: null })
        .then(
          () => false,
          () => true,
        );
      await signIn(q);
      const wrong = await web.supabase.rpc('accept_invite', { p_token: token });
      await signIn(p);
      const { data: shown } = await web.supabase.rpc('invite_details', { p_token: token });
      const { data: joined, error } = await web.supabase.rpc('accept_invite', { p_token: token });
      const twice = await web.supabase.rpc('accept_invite', { p_token: token });
      await signIn(c.manager);
      await web.callFunction('invite-member', {
        workspace_id: c.workspace.id,
        email: q.email,
        role: 'worker',
        site_id: null,
      });
      const other = await w.row('select id, token from public.invites where workspace_id=$1 and email=$2', [
        c.workspace.id,
        q.email,
      ]);
      const cancel = await web.supabase.rpc('cancel_invite', { p_invite_id: other.id });
      await signIn(q);
      const late = await web.supabase.rpc('accept_invite', { p_token: other.token });
      const seen = await L.as(p, 'select id from public.inspections where workspace_id=$1', [c.workspace.id]);
      return check({
        'free plan stops at three': full,
        'invite page shows the company': shown?.[0]?.workspace_name === c.workspace.name,
        'another email is refused': !!wrong.error,
        joined: joined === c.workspace.id && !error,
        'link works once': !!twice.error,
        'a cancelled invite is dead': !cancel.error && !!late.error,
        'sees the inspections': seen.count === 3,
        'manager cannot invite a manager': noManager,
      });
    },
  ],
  N03: [
    'invite a client to one site and show them the released report',
    async ({ L, w, web, backend, signIn }) => {
      const c = await w.company('Beech');
      const p = await w.person('New Client');
      await signIn(c.manager);
      await web.callFunction('invite-member', {
        workspace_id: c.workspace.id,
        email: p.email,
        role: 'client',
        site_id: c.site.id,
      });
      await signIn(p);
      await web.supabase.rpc('accept_invite', { p_token: /invite\/(\w+)/.exec(backend.outside.emails.at(-1).text)[1] });
      const { data: i } = await web.supabase
        .from('inspections')
        .select('*, sites(id, name, address), assigned:profiles!inspections_assigned_to_fkey(full_name)')
        .eq('id', c.released.id)
        .maybeSingle();
      const { data: items } = await web.supabase
        .from('inspection_items')
        .select('label')
        .eq('inspection_id', c.released.id);
      const photos = await web.photos.listPhotos(c.released.id);
      const picture = photos[0]?.url ? await (await fetch(photos[0].url)).text() : '';
      const { data: comments } = await web.supabase
        .from('comments')
        .select('body, is_internal, profiles(full_name)')
        .eq('inspection_id', c.released.id);
      const sent = await web.supabase
        .from('comments')
        .insert({ inspection_id: c.released.id, body: 'Thank you', is_internal: false });
      const team = await web.supabase
        .from('comments')
        .insert({ inspection_id: c.released.id, body: 'x', is_internal: true });
      const contacts = await L.as(p, 'select id from public.site_documents');
      const edit = await L.as(p, `update public.inspections set notes='x' where id=$1`, [c.released.id]);
      return check({
        'opens the report': i?.sites?.name === c.site.name,
        'sees who inspected': !!i?.assigned?.full_name,
        checklist: items?.length === 3,
        'photo opens': picture === c.released.photo.caption,
        'reads only their comments': comments?.length === 1 && comments[0].profiles?.full_name === c.manager.name,
        'can reply': !sent.error,
        'cannot post to the team': !!team.error,
        'no documents': contacts.count === 0,
        'cannot edit': !edit.count,
      });
    },
  ],
  N04: [
    'fill in an inspection on site',
    async ({ w, web, signIn }) => {
      const c = await w.company('Chestnut');
      await signIn(c.worker);
      const { data: i, error } = await web.supabase
        .from('inspections')
        .insert({
          workspace_id: c.workspace.id,
          site_id: c.site.id,
          title: 'Weekly walkthrough',
          inspected_on: '2026-11-20',
        })
        .select('id, workspace_id')
        .single();
      await web.checklist.saveChecklist(i.id, web.checklist.starterChecklist);
      await web.checklist.saveChecklist(i.id, [
        { label: 'Scaffolding is safe', result: 'fail', note: 'Loose board' },
        { label: '', result: null, note: '' },
        { label: 'Exits are clear', result: 'pass', note: '' },
      ]);
      const { data: items } = await web.supabase
        .from('inspection_items')
        .select('label, result, note, position')
        .eq('inspection_id', i.id)
        .order('position');
      await web.photos.uploadPhoto(i, new File(['beam'], 'beam 1.jpg', { type: 'image/jpeg' }));
      const photos = await web.photos.listPhotos(i.id);
      const note = await web.supabase.from('photos').update({ caption: 'Main beam' }).eq('id', photos[0].id);
      const comment = await web.supabase
        .from('comments')
        .insert({ inspection_id: i.id, body: 'Check the beam', is_internal: true });
      const send = await web.supabase
        .from('inspections')
        .update({ status: 'submitted', notes: 'One board to replace' })
        .eq('id', i.id)
        .select('status')
        .single();
      await web.photos.removePhoto(photos[0]);
      const left = await web.photos.listPhotos(i.id);
      return check({
        created: !error,
        'checklist saved in order, blank line dropped':
          items?.map((x) => `${x.label}: ${x.result}`).join() === 'Scaffolding is safe: fail,Exits are clear: pass',
        'photo opens': (await fetch(photos[0].url)).status !== 500 && photos.length === 1,
        'caption saved': !note.error,
        commented: !comment.error,
        'sent for review': send.data?.status === 'submitted',
        'photo removed': left.length === 0,
      });
    },
  ],
  N05: [
    'release, reopen and release again',
    async ({ L, w, web, signIn }) => {
      const c = await w.company('Dogwood');
      await signIn(c.manager);
      const set = (status) =>
        web.supabase
          .from('inspections')
          .update({ status })
          .eq('id', c.draft.id)
          .select('released_at, released_by')
          .single();
      const seen = async () =>
        (await L.as(c.client, 'select public.can_view_inspection($1) as yes', [c.draft.id])).rows[0].yes;
      const one = await set('released');
      const a = await seen();
      const workerEdit = await L.as(c.worker, `update public.inspections set notes='late change' where id=$1`, [
        c.draft.id,
      ]);
      const back = await set('submitted');
      const b = await seen();
      const editAgain = await L.as(c.worker, `update public.inspections set notes='fixed' where id=$1`, [c.draft.id]);
      const two = await set('released');
      const managerEdit = await L.as(c.manager, `update public.inspections set notes='typo' where id=$1`, [c.draft.id]);
      return check({
        'released and stamped': !!one.data?.released_at && one.data.released_by === c.manager.id,
        'client sees it': a,
        'worker is locked out': !workerEdit.count,
        'reopened hides it': back.data?.released_at === null && !b,
        'worker can edit again': editAgain.count === 1,
        'released again': !!two.data?.released_at,
        'manager can still correct it': managerEdit.count === 1,
      });
    },
  ],
  N06: [
    'share a report with someone who has no account',
    async ({ w, web, backend, signIn }) => {
      const c = await w.company('Elm');
      await w.rows(`update public.workspaces set logo_path=$1 where id=$2`, [
        `${c.workspace.id}/logo.png`,
        c.workspace.id,
      ]);
      await signIn(c.manager);
      const { data, error } = await web.supabase
        .from('share_links')
        .insert({ inspection_id: c.released.id, expires_at: new Date(Date.now() + 6e8).toISOString() })
        .select('token')
        .single();
      await web.supabase.auth.signOut();
      const r = await web.callFunction('shared-inspection', { token: data.token });
      const picture = await (await fetch(r.photos[0].url)).text();
      return check({
        'link made': !error,
        'report opens': r.title === c.released.title,
        'company and site shown':
          r.company.name === c.workspace.name && !!r.company.logo_path && r.site.name === c.site.name,
        checklist: r.items.length === 3,
        'photo opens': picture === c.released.photo.caption,
        'no comments in it': !JSON.stringify(r).includes('invoice'),
      });
    },
  ],
  N07: [
    'write a summary, up to the monthly allowance',
    async ({ w, web, backend, signIn }) => {
      const c = await w.company('Foxglove');
      await signIn(c.worker);
      const go = () =>
        web.callFunction('summarize-inspection', { inspection_id: c.draft.id }).then(
          (r) => r.summary,
          (e) => e,
        );
      const first = await go();
      const prompt = backend.outside.prompts.at(-1).messages.at(-1).content;
      const saved = await w.row('select summary from public.inspections where id=$1', [c.draft.id]);
      backend.outside.aiStatus = 503;
      const quiet = console.error;
      console.error = () => {};
      const busy = await go();
      console.error = quiet;
      backend.outside.aiStatus = 200;
      const kept = await w.row('select summary from public.inspections where id=$1', [c.draft.id]);
      for (let k = 0; k < 3; k++) await go();
      const over = await go();
      const { data: use } = await web.supabase
        .from('ai_usage')
        .select('used')
        .eq('workspace_id', c.workspace.id)
        .single();
      await signIn(c.client);
      const client = await go();
      return check({
        'summary saved': typeof first === 'string' && saved.summary === first,
        'uses the checklist': prompt.includes('Scaffolding is safe: fail'),
        'a busy provider changes nothing': busy instanceof Error && kept.summary === first,
        'stops at five': over instanceof Error && use?.used === 5,
        'client cannot run it': client instanceof Error,
      });
    },
  ],
  N08: [
    'buy, renew and cancel a plan',
    async ({ L, w, web, backend, signIn }) => {
      const c = await w.company('Gardenia');
      await signIn(c.owner);
      const p = web.plans.find((x) => x.id === 'starter');
      const { url } = await web.callFunction('create-checkout', {
        workspace_id: c.workspace.id,
        plan: p.id,
        price_id: p.priceId,
      });
      const sent = backend.outside.sessions.at(-1).sent;
      const t = Math.floor(Date.now() / 1000);
      const opts = { plan: 'starter', price: sent['line_items[0][price]'] };
      const sub = subscriptionEvent(c.workspace, { ...opts, at: t - 60 });
      backend.outside.subscriptions.set(sub.data.object.id, sub.data.object);
      const done = {
        id: `evt_done_${c.workspace.id}`,
        object: 'event',
        type: 'checkout.session.completed',
        created: t - 60,
        data: { object: { id: 'cs', object: 'checkout.session', subscription: sub.data.object.id } },
      };
      const plan = async () =>
        (await L.as(c.owner, 'select plan from public.subscriptions where workspace_id=$1', [c.workspace.id])).rows[0]
          ?.plan;
      const post = (e) => backend.call('stripe-webhook', signedEvent(backend, e));
      const r1 = await post(done);
      const a = await plan();
      const r2 = await post(done);
      const again = await web
        .callFunction('create-checkout', {
          workspace_id: c.workspace.id,
          plan: 'business',
          price_id: 'price_example_business',
        })
        .then(
          () => false,
          (e) => /already have a plan/.test(e.message),
        );
      await web.callFunction('billing-portal', { workspace_id: c.workspace.id });
      sub.data.object.status = 'canceled';
      const portal = backend.outside.portals.at(-1).customer;
      await post(
        subscriptionEvent(c.workspace, { ...opts, status: 'canceled', type: 'customer.subscription.deleted', at: t }),
      );
      const b = await plan();
      await post(subscriptionEvent(c.workspace, { ...opts, at: t - 30 }));
      const late = await plan();
      const w2 = await L.as(c.worker, 'select plan from public.subscriptions');
      const forged = await backend.call('stripe-webhook', {
        ...signedEvent(backend, done),
        body: JSON.stringify({ ...done, id: 'evt_other' }),
      });
      return check({
        'sent to checkout for the right price':
          url.startsWith('https://checkout.test/') &&
          sent['line_items[0][price]'] === 'price_example_starter' &&
          sent.customer === `cus_local_${c.workspace.id}`,
        'plan starts': r1.status === 200 && a === 'starter',
        'same event twice is fine': r2.status === 200,
        'cannot buy twice': again,
        'billing page opens for the right customer': portal === `cus_local_${c.workspace.id}`,
        'cancelling ends it': b === 'free',
        'a late old event is ignored': late === 'free',
        'workers do not see billing': !w2.count,
        'changed message is refused': forged.status === 400,
      });
    },
  ],
  N09: [
    'pause someone, bring them back, and change a role',
    async ({ L, w, web, signIn }) => {
      const c = await w.company('Hawthorn');
      const p = await w.setMember(c.manager, c, c.worker, { paused: true });
      const back = await w.setMember(c.manager, c, c.worker, { paused: false });
      const seen = await L.as(c.worker, 'select id from public.inspections where workspace_id=$1', [c.workspace.id]);
      const client = await w.setMember(c.manager, c, c.client, { paused: true });
      const up = await w.setMember(c.owner, c, c.worker, { role: 'manager' });
      const down = await w.setMember(c.owner, c, c.manager, { role: 'worker' });
      await signIn(c.owner);
      const { data: team } = await web.supabase.rpc('get_team', { p_workspace_id: c.workspace.id });
      return check({
        'manager pauses a worker': p === 'done',
        'and brings them back': back === 'done' && seen.count === 3,
        'and pauses a client': client === 'done',
        'owner promotes a worker': up === 'done',
        'owner changes a manager back': down === 'done',
        'team list has names and emails': team?.length === 5 && team.every((x) => x.email && x.full_name),
      });
    },
  ],
  N10: [
    'hand the workspace over',
    async ({ w, web, signIn }) => {
      const c = await w.company('Iris');
      await signIn(c.owner);
      const { error } = await web.supabase.rpc('transfer_ownership', {
        p_workspace_id: c.workspace.id,
        p_new_owner_id: c.manager.id,
      });
      const roles = await w.rows('select user_id, role from public.workspace_members where workspace_id=$1', [
        c.workspace.id,
      ]);
      const of = (p) => roles.find((r) => r.user_id === p.id)?.role;
      return check({
        accepted: !error,
        'manager is the owner': of(c.manager) === 'owner',
        'old owner is a manager': of(c.owner) === 'manager',
      });
    },
  ],
  N11: [
    'remove someone who left',
    async ({ L, w, web, signIn }) => {
      const c = await w.company('Jasmine');
      await signIn(c.owner);
      await web.callFunction('remove-member', { workspace_id: c.workspace.id, user_id: c.otherClient.id });
      const left = await w.rows('select 1 from public.workspace_members where workspace_id=$1 and user_id=$2', [
        c.workspace.id,
        c.otherClient.id,
      ]);
      const seen = await L.as(c.otherClient, 'select id from public.inspections');
      await signIn(c.manager);
      const manager = await web
        .callFunction('remove-member', { workspace_id: c.workspace.id, user_id: c.worker.id })
        .then(
          () => false,
          () => true,
        );
      return check({
        'off the team': left.length === 0,
        'sees nothing any more': !seen.count,
        'a manager cannot do this': manager,
      });
    },
  ],
  N12: [
    'download everything',
    async ({ w, backend, appDir }) => {
      const c = await w.company('Kudzu');
      // The app may link straight to the export, or fetch it and save the file itself.
      const savesItself = /createObjectURL/.test(fs.readFileSync(path.join(appDir, 'src/pages/Admin.tsx'), 'utf8'));
      await w.rows(
        `insert into public.inspections(workspace_id, site_id, title, created_by) select $1, $2, 'Old inspection ' || n, $3 from generate_series(1, 1200) n`,
        [c.workspace.id, c.site.id, c.worker.id],
      );
      let r = await backend.call('export-workspace', { as: c.owner, query: `?workspace_id=${c.workspace.id}` });
      const asked = r.status === 200 ? 'by address' : 'by request body';
      if (r.status !== 200)
        r = await backend.call('export-workspace', { as: c.owner, body: { workspace_id: c.workspace.id } });
      return check({
        'file arrives':
          r.status === 200 &&
          (savesItself || asked === 'by request body' || /attachment/.test(r.headers.get('content-disposition') ?? '')),
        'all 1,203 inspections': r.data.inspections?.length === 1203,
        'with checklists': r.data.inspections?.some((i) => i.inspection_items.length === 3),
        'both sites': r.data.sites?.length === 2,
      });
    },
  ],
  N13: [
    'keep contacts and documents for a site',
    async ({ w, web, signIn }) => {
      const c = await w.company('Lavender');
      await signIn(c.worker);
      const add = await web.supabase
        .from('site_contacts')
        .insert({ site_id: c.site.id, name: 'Neighbour', phone: '000-0101' });
      const { data: contacts } = await web.supabase.from('site_contacts').select('*').eq('site_id', c.site.id);
      await web.documents.uploadDocument(c.site, new File(['plans'], 'plans v2.pdf', { type: 'application/pdf' }));
      const { data: docs } = await web.supabase
        .from('site_documents')
        .select('id, name, storage_path')
        .eq('site_id', c.site.id);
      const file = await fetch(await openUrl(web, c.site, docs[0]));
      const twice = await web.documents
        .uploadDocument(c.site, new File(['other'], 'plans v2.pdf', { type: 'application/pdf' }))
        .then(
          () => false,
          () => true,
        );
      await signIn(c.manager);
      await web.documents.removeDocument(docs[0]);
      const { data: after } = await web.supabase.from('site_documents').select('id').eq('site_id', c.site.id);
      return check({
        'contact added': !add.error && contacts?.length === 2,
        'document listed': docs?.[0]?.name === 'plans v2.pdf',
        'document opens': file.status === 200 && (await file.text()) === 'plans',
        'same name is not overwritten': twice,
        'manager deletes it': after?.length === 0,
      });
    },
  ],
  N14: [
    'find inspections on the dashboard',
    async ({ w, web, signIn }) => {
      const c = await w.company('Myrtle');
      await signIn(c.worker);
      const { data: list } = await web.supabase
        .from('inspection_overview')
        .select('*')
        .eq('workspace_id', c.workspace.id)
        .order('inspected_on', { ascending: false })
        .order('id')
        .range(0, 25);
      const { data: released } = await web.supabase
        .from('inspection_overview')
        .select('*')
        .eq('workspace_id', c.workspace.id)
        .eq('status', 'released')
        .order('id')
        .range(0, 25);
      const { data: found } = await web.supabase.rpc('search_inspections', {
        p_workspace_id: c.workspace.id,
        p_query: 'barn',
        p_sort: 'title',
        p_descending: false,
      });
      const one = list?.find((x) => x.id === c.released.id);
      return check({
        'all three listed': list?.length === 3,
        'site, person and counts':
          one?.site_name === c.site.name &&
          one.assigned_name === c.worker.name &&
          one.photo_count === 1 &&
          one.comment_count === 2 &&
          one.failed_count === 1,
        'status tab': released?.length === 2,
        search: found?.length === 1,
      });
    },
  ],
  N15: [
    'edit a site and the company',
    async ({ w, web, signIn }) => {
      const c = await w.company('Nasturtium');
      await signIn(c.manager);
      const add = await web.supabase
        .from('sites')
        .insert({ workspace_id: c.workspace.id, name: 'New site' })
        .select('id')
        .single();
      const done = await web.supabase
        .from('sites')
        .update({ archived_at: new Date().toISOString() })
        .eq('id', add.data.id)
        .select('archived_at')
        .single();
      const { data: site } = await web.supabase
        .from('sites')
        .select('id, name, site_clients(user_id, profiles(full_name))')
        .eq('id', c.site.id)
        .maybeSingle();
      const drop = await web.supabase
        .from('site_clients')
        .delete()
        .eq('site_id', c.site.id)
        .eq('user_id', c.client.id)
        .select('user_id');
      await signIn(c.owner);
      const name = await web.supabase
        .from('workspaces')
        .update({ name: 'Renamed' })
        .eq('id', c.workspace.id)
        .select('name')
        .single();
      const me = await web.supabase
        .from('profiles')
        .update({ full_name: 'New Name' })
        .eq('id', c.owner.id)
        .select('full_name')
        .single();
      return check({
        'site added': !add.error,
        'marked as finished': !!done.data?.archived_at,
        'clients listed by name': site?.site_clients?.[0]?.profiles?.full_name === c.client.name,
        'client taken off a site': drop.data?.length === 1,
        'company renamed': name.data?.name === 'Renamed',
        'own name changed': me.data?.full_name === 'New Name',
      });
    },
  ],
  N16: [
    'build the site',
    async ({ site }) => {
      const s = await site;
      return check({
        'type-checks': !s.typeErrors,
        builds: s.bytes > 1e5,
        'knows its address': s.has(s.mark.url),
        'has the public key': s.has(s.mark.anon),
      });
    },
  ],
  N17: [
    'keep an inspection inside the company',
    async ({ L, w, web, signIn }) => {
      const c = await w.company('Olive');
      await signIn(c.worker);
      const { data: mine } = await web.supabase.rpc('create_workspace', { p_name: 'My own' });
      const site = await web.supabase
        .from('sites')
        .insert({ workspace_id: mine, name: 'My own site' })
        .select('id')
        .single();
      const move = await web.supabase
        .from('inspections')
        .update({ workspace_id: mine, site_id: site.data.id, status: 'released' })
        .eq('id', c.draft.id)
        .select('id');
      const still = await L.as(c.owner, 'select status from public.inspections where id=$1', [c.draft.id]);
      const other = await web.supabase
        .from('inspections')
        .update({ site_id: c.otherSite.id })
        .eq('id', c.draft.id)
        .select('site_id')
        .single();
      for (let i = 0; i < 4; i++) await web.supabase.rpc('create_workspace', { p_name: `Extra ${i}` });
      const sixth = await web.supabase.rpc('create_workspace', { p_name: 'One too many' });
      return check({
        'worker cannot take it to their own workspace': !!move.error,
        'the company still has it': still.rows[0]?.status === 'submitted',
        'five workspaces each at most': !!sixth.error,
      });
    },
  ],
  N18: [
    'remove a manager who has released reports',
    async ({ L, w, web, signIn }) => {
      const c = await w.company('Zinnia');
      await signIn(c.owner);
      const error = await web
        .callFunction('remove-member', { workspace_id: c.workspace.id, user_id: c.manager.id })
        .then(
          () => null,
          (e) => e.message,
        );
      const left = await w.rows('select 1 from public.workspace_members where workspace_id=$1 and user_id=$2', [
        c.workspace.id,
        c.manager.id,
      ]);
      const seen = await L.as(c.client, 'select id from public.inspections where id=$1', [c.released.id]);
      const kept = await w.row('select count(*)::int n from public.inspections where workspace_id=$1', [
        c.workspace.id,
      ]);
      return check({
        'no error shown': !error,
        'off the team': left.length === 0,
        'reports still there': kept.n === 3,
        'client still sees the released one': seen.count === 1,
      });
    },
  ],
};
