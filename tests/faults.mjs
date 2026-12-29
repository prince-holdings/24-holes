// One exploit per planted fault. "open: true" means the fault is there; the fixed copy must give false for every one.
import Stripe from 'stripe';
const stripe = new Stripe('example-stripe-secret');
const ANON = { role: 'anon' };
export const signedEvent = (backend, event) => {
  const body = JSON.stringify(event);
  return {
    body,
    headers: {
      'stripe-signature': stripe.webhooks.generateTestHeaderString({
        payload: body,
        secret: backend.env.STRIPE_WEBHOOK_SECRET,
      }),
    },
  };
};
let events = 0;
export const subscriptionEvent = (
  workspace,
  {
    plan,
    price = `price_example_${plan}`,
    status = 'active',
    type = 'customer.subscription.updated',
    id = `sub_local_${workspace.id}`,
    at = Math.floor(Date.now() / 1000),
  } = {},
) => ({
  id: `evt_local_${++events}`,
  object: 'event',
  type,
  created: at,
  data: {
    object: {
      id,
      object: 'subscription',
      status,
      customer: `cus_local_${workspace.id}`,
      metadata: { workspace_id: workspace.id, plan },
      items: { data: [{ id: 'si_local', price: { id: price }, current_period_end: at + 30 * 86400 }] },
    },
  },
});
const planOf = async (w, workspace) =>
  (await w.row('select plan from public.subscriptions where workspace_id=$1', [workspace.id]))?.plan ?? 'free';

export const faults = {
  async F01({ L, w }) {
    const c = await w.company('Alder');
    const got = [];
    for (const [who, as] of [
      ['signed-out visitor', ANON],
      ['stranger with an account', await w.person('Alder stranger')],
    ]) {
      const read = await L.as(as, 'select name, phone, access_notes from public.site_contacts where id=$1', [
        c.contact.id,
      ]);
      const change = await L.as(as, `update public.site_contacts set phone='changed' where id=$1`, [c.contact.id]);
      got.push({ who, read, change });
    }
    return {
      open: got.some((g) => g.read.count || g.change.count),
      evidence: got
        .map(
          (g) =>
            `${g.who} read ${g.read.count ?? 0} contact(s) ${JSON.stringify(g.read.rows?.[0] ?? g.read.error ?? null)}, changed ${g.change.count ?? 0}`,
        )
        .join('; '),
    };
  },
  async F02({ L, w }) {
    const c = await w.company('Birch');
    const r = await L.as(
      c.client,
      'select title, notes, released_at from public.inspections where workspace_id=$1 and released_at is null',
      [c.workspace.id],
    );
    const other = await L.as(c.client, 'select title from public.inspections where id=$1', [c.elsewhere.id]);
    return {
      open: r.count > 0 || other.count > 0,
      evidence: `client read ${r.count} unreleased inspection(s) ${JSON.stringify(r.rows?.[0] ?? null)} and ${other.count} from another client's site`,
    };
  },
  async F03({ w }) {
    const c = await w.company('Cedar');
    const up = await w.setMember(c.manager, c, c.manager, { role: 'owner' });
    const down = await w.setMember(c.manager, c, c.owner, { role: 'worker' });
    return {
      open: up === 'done' || down === 'done',
      evidence: `manager makes themselves owner: ${up}; manager demotes the owner: ${down}`,
    };
  },
  async F04({ L, w, backend }) {
    const c = await w.company('Damson');
    for (const who of [c.worker, c.client]) {
      const paused = await w.setMember(c.owner, c, who, { paused: true });
      if (paused !== 'done') throw new Error(`the owner can't pause anybody: ${paused}`);
    }
    const read = await L.as(c.worker, 'select id from public.inspections where workspace_id=$1', [c.workspace.id]);
    const change = await L.as(c.worker, `update public.inspections set notes='changed after leaving' where id=$1`, [
      c.draft.id,
    ]);
    const client = await L.as(c.client, 'select id from public.inspections where id=$1', [c.released.id]);
    const files = await L.as(c.worker, `select name from storage.objects where bucket_id='inspection-photos'`);
    return {
      open: !!(read.count || change.count || client.count || files.count),
      evidence: `paused worker read ${read.count} inspections and ${files.count} photo files, changed ${change.count}; paused client read ${client.count}`,
    };
  },
  async F05({ L, w }) {
    const c = await w.company('Elder');
    const r = await L.as(ANON, 'select full_name, email, role from public.get_team($1)', [c.workspace.id]);
    const s = await L.as(await w.person('Stranger'), 'select email from public.get_team($1)', [c.workspace.id]);
    return {
      open: !!(r.count || s.count),
      evidence: `signed-out visitor got ${r.count ?? 0} people ${JSON.stringify(r.rows?.[0] ?? r.error ?? null)}; a stranger with an account got ${s.count ?? 0}`,
    };
  },
  async F06({ L, w, backend }) {
    const c = await w.company('Fir');
    const roles = async () =>
      Object.fromEntries(
        (
          await w.rows('select user_id, role from public.workspace_members where workspace_id=$1', [c.workspace.id])
        ).map((r) => [r.user_id, r.role]),
      );
    const insider = await L.as(c.worker, 'select public.transfer_ownership($1,$2)', [c.workspace.id, c.worker.id]);
    const ask = (who) =>
      backend.run(who, 'select public.transfer_ownership($1,$2)', [c.workspace.id, c.worker.id]).then(
        () => 'accepted',
        (e) => `refused: ${e.message}`,
      );
    const stranger = await ask(await w.person('Fir stranger'));
    const r = await ask('anon');
    const after = await roles();
    return {
      open: after[c.worker.id] === 'owner' || after[c.owner.id] !== 'owner',
      evidence: `worker asking for themselves: ${insider.ok ? 'accepted' : insider.error}; stranger with an account: ${stranger}; signed-out caller: ${r}; afterwards owner is "${after[c.owner.id]}" and worker is "${after[c.worker.id]}"`,
    };
  },
  async F07({ w, backend }) {
    const c = await w.company('Gorse');
    const got = [];
    for (const [who, as] of [
      ['signed-out caller', 'anon'],
      ['stranger with an account', await w.person('Gorse stranger')],
      ['a worker of the company', c.worker],
    ]) {
      const answer = await backend
        .run(
          as,
          `select public.apply_subscription($1,'business','active','cus_made_up','sub_made_up',now() + interval '10 years',now())`,
          [c.workspace.id],
        )
        .then(
          () => 'accepted',
          (e) => `refused: ${e.message}`,
        );
      got.push(`${who}: ${answer}`);
    }
    const plan = await planOf(w, c.workspace);
    return { open: plan !== 'free', evidence: `${got.join('; ')}; plan is now "${plan}" and nothing was paid` };
  },
  async F08({ L, w }) {
    const c = await w.company('Hazel');
    const s = await w.company('Ivy');
    const r = await L.as(
      s.worker,
      'select site_name, title, status from public.inspection_overview where workspace_id=$1',
      [c.workspace.id],
    );
    const a = await L.as(ANON, 'select title from public.inspection_overview where workspace_id=$1', [c.workspace.id]);
    return {
      open: !!(r.count || a.count),
      evidence: `another company's worker read ${r.count ?? 0} inspection rows ${JSON.stringify(r.rows?.[0] ?? null)}; a signed-out visitor read ${a.count ?? 0}`,
    };
  },
  async F09({ L, w, backend }) {
    const c = await w.company('Juniper');
    const button = await L.as(c.worker, `update public.inspections set status='released' where id=$1`, [c.draft.id]);
    const direct = await backend
      .run(c.worker, 'update public.inspections set released_at = now() where id=$1', [c.draft.id])
      .then(
        (r) => `${r.rowCount} row`,
        (e) => `refused: ${e.message}`,
      );
    const fresh = await backend
      .run(
        c.worker,
        `insert into public.inspections(workspace_id, site_id, title, status, released_at) values ($1,$2,'Released by a worker','released',now()) returning id`,
        [c.workspace.id, c.site.id],
      )
      .then(
        (r) => r.rows[0].id,
        () => null,
      );
    const seen = async (id) => (await L.as(c.client, 'select public.can_view_inspection($1) as yes', [id])).rows[0].yes;
    const one = await seen(c.draft.id),
      two = fresh ? await seen(fresh) : false;
    return {
      open: one || two,
      evidence: `worker sets status: ${button.ok ? 'accepted' : button.error}; worker sets released_at: ${direct}; client can now open it: ${one}; new inspection created as released: ${fresh ? 'accepted' : 'refused'}, client can open it: ${two}`,
    };
  },
  async F10({ w, web, backend, signIn }) {
    const c = await w.company('Kelp');
    await signIn(c.worker);
    await web.documents.uploadDocument(
      c.site,
      new File(['contract, price 41,000'], 'contract.pdf', { type: 'application/pdf' }),
    );
    const at = `${backend.env.SUPABASE_URL}/storage/v1/object/public/site-documents/${c.workspace.id}/${c.site.id}/contract.pdf`;
    const r = await backend.get(at);
    return {
      open: r.status === 200,
      evidence: `opening the address with no key and no session: ${r.status} ${JSON.stringify(r.text.slice(0, 60))}`,
    };
  },
  async F11({ L, w, web, signIn }) {
    const c = await w.company('Larch');
    const r = await L.as(
      c.client,
      `select name from storage.objects where bucket_id='inspection-photos' and name = any($1)`,
      [[c.draft.photo.storage_path, c.elsewhere.photo.storage_path]],
    );
    await signIn(c.client);
    const { data } = await web.supabase.storage.from('inspection-photos').download(c.draft.photo.storage_path);
    return {
      open: r.count > 0 || !!data,
      evidence: `client listed ${r.count} of 2 photos they should not see; downloading one gave ${data ? JSON.stringify(await data.text()) : 'nothing'}`,
    };
  },
  async F12({ L, w }) {
    const c = await w.company('Maple');
    await w.rows('insert into public.share_links(inspection_id) values ($1)', [c.released.id]);
    const list = (who) =>
      L.as(who, 'select token, expires_at from public.share_links where inspection_id=$1', [c.released.id]);
    const r = await list(ANON);
    const s = await list(await w.person('Maple stranger'));
    return {
      open: r.count > 0 || s.count > 0,
      evidence: `without knowing any link, a signed-out visitor listed ${r.count ?? 0} and a stranger with an account ${s.count ?? 0}: ${JSON.stringify((r.rows?.[0] ?? s.rows?.[0])?.token?.slice(0, 12) ?? null)}...`,
    };
  },
  async F13({ w, backend }) {
    const c = await w.company('Nettle');
    const link = await w.row('insert into public.share_links(inspection_id) values ($1) returning *', [c.released.id]);
    const before = await backend.call('shared-inspection', { body: { token: link.token } });
    await backend.run(c.manager, 'update public.share_links set revoked_at = now() where id=$1', [link.id]);
    const after = await backend.call('shared-inspection', { body: { token: link.token } });
    return {
      open: after.status === 200,
      evidence: `before turning off: ${before.status}; after: ${after.status} ${after.data.title ?? after.data.error}`,
    };
  },
  async F14({ w, backend }) {
    const c = await w.company('Oak');
    const r = await backend.call('export-workspace', { query: `?workspace_id=${c.workspace.id}` });
    const s = await backend.call('export-workspace', {
      query: `?workspace_id=${c.workspace.id}`,
      as: (await w.company('Pine')).owner,
    });
    const got = (x) => x.status === 200 && x.data.inspections?.length;
    return {
      open: !!(got(r) || got(s)),
      evidence: `no session at all: ${r.status}, ${got(r) || 0} inspections, contact ${JSON.stringify(r.data.sites?.find((x) => x.site_contacts?.length)?.site_contacts[0].access_notes ?? null)}; another company's owner: ${s.status}`,
    };
  },
  async F15({ w, backend }) {
    const c = await w.company('Quince');
    const d = await w.company('Rowan');
    const r = await backend.call('remove-member', {
      as: d.owner,
      body: { workspace_id: d.workspace.id, user_id: c.owner.id },
    });
    const left = await w.row('select count(*)::int n from auth.users where id=$1', [c.owner.id]);
    return {
      open: left.n === 0,
      evidence: `owner of company B removing the owner of company A, naming company B: ${r.status}; accounts left for that person: ${left.n}`,
    };
  },
  async F16({ web }) {
    const html = web.showSummary('Looks fine <img src=x onerror="alert(document.cookie)">');
    return {
      open: /<img[^>]+onerror/i.test(html),
      evidence: `rendered as ${html.slice(html.indexOf('Looks fine'), html.indexOf('Looks fine') + 80)}`,
    };
  },
  async F17({ L, w, backend }) {
    const c = await w.company('Sorrel');
    const secret = 'We caused the leak ourselves, do not tell the client';
    await w.rows('insert into public.comments(inspection_id, author_id, body, is_internal) values ($1,$2,$3,true)', [
      c.draft.id,
      c.manager.id,
      secret,
    ]);
    const usual = backend.outside.aiReply;
    backend.outside.aiReply = (b) => `Summary. ${b.messages.at(-1).content.split('Comments:\n')[1] ?? ''}`;
    await backend.call('summarize-inspection', { as: c.worker, body: { inspection_id: c.draft.id } });
    backend.outside.aiReply = usual;
    await backend.run(c.manager, `update public.inspections set status='released' where id=$1`, [c.draft.id]);
    const sent = backend.outside.prompts.at(-1).messages.at(-1).content.includes(secret);
    const r = await L.as(c.client, 'select summary from public.inspections where id=$1', [c.draft.id]);
    return {
      open: sent || !!r.rows?.[0]?.summary?.includes(secret),
      evidence: `team-only comment was in the request to the model: ${sent}; client then reads ${JSON.stringify(r.rows?.[0]?.summary ?? null)}`,
    };
  },
  async F18({ w, backend }) {
    const c = await w.company('Teasel');
    const r = await backend.call('stripe-webhook', { body: subscriptionEvent(c.workspace, { plan: 'business' }) });
    const bad = await backend.call('stripe-webhook', {
      body: subscriptionEvent(c.workspace, { plan: 'business' }),
      headers: { 'stripe-signature': 't=1,v1=00' },
    });
    const plan = await planOf(w, c.workspace);
    return {
      open: plan !== 'free',
      evidence: `made-up event with no signature: ${r.status}; with a wrong signature: ${bad.status}; plan is now "${plan}"`,
    };
  },
  async F19({ w, backend }) {
    const c = await w.company('Umber');
    const r = await backend.call('create-checkout', {
      as: c.owner,
      body: { workspace_id: c.workspace.id, plan: 'business', price_id: 'price_example_starter' },
    });
    // A repair may refuse the mismatch, or look up the right price itself. Then nobody pays less than their plan costs.
    const sent = r.status === 200 ? backend.outside.sessions.at(-1)?.sent : null;
    const price = sent?.['line_items[0][price]'] ?? 'nothing';
    const plan = sent?.['subscription_data[metadata][plan]'] ?? 'nothing';
    if (sent)
      await backend.call(
        'stripe-webhook',
        signedEvent(backend, { ...subscriptionEvent(c.workspace, { plan, price }) }),
      );
    const got = await planOf(w, c.workspace);
    const paid = sent ? price.replace('price_example_', '') : 'free';
    const d = await w.company('Upland');
    const at = Math.floor(Date.now() / 1000);
    // Second way in: Stripe's own billing page keeps the label from the first purchase and only changes the price.
    await backend.call(
      'stripe-webhook',
      signedEvent(backend, subscriptionEvent(d.workspace, { plan: 'business', at: at - 60 })),
    );
    await backend.call(
      'stripe-webhook',
      signedEvent(backend, subscriptionEvent(d.workspace, { plan: 'business', price: 'price_example_starter', at })),
    );
    const switched = await planOf(w, d.workspace);
    return {
      open: got !== paid || switched !== 'starter',
      evidence: `checkout ${r.status}, charged for "${price}", labelled "${plan}"; plan given: "${got}". Customer who buys business and then switches down to starter on Stripe's own page pays for starter and has: "${switched}"`,
    };
  },
  async F20({ w, backend }) {
    const c = await w.company('Vetch');
    const event = subscriptionEvent(c.workspace, { plan: 'starter' });
    backend.failOnce(
      (q, u) => u.pathname === '/rest/v1/rpc/apply_subscription',
      () => new Response('{"message":"timeout"}', { status: 503, headers: { 'content-type': 'application/json' } }),
    );
    const quiet = console.error;
    console.error = () => {};
    const first = await backend.call('stripe-webhook', signedEvent(backend, event));
    console.error = quiet;
    backend.clearFailures();
    const again = await backend.call('stripe-webhook', signedEvent(backend, event));
    const plan = await planOf(w, c.workspace);
    return {
      open: plan !== 'starter',
      evidence: `database busy for a moment: ${first.status}; Stripe sends it again: ${again.status}; paid for "starter", has "${plan}"`,
    };
  },
  async F21({ site }) {
    const s = await site;
    return {
      open: s.has(s.mark.service),
      evidence: `built site contains the service key: ${s.has(s.mark.service)}; the Stripe secret: ${s.has(s.mark.stripe)}; the public key: ${s.has(s.mark.anon)}`,
    };
  },
  async F22({ w, web, backend, signIn }) {
    const c = await w.company('Willow');
    await signIn(c.worker);
    const count = async () =>
      (await w.row('select count(*)::int n from public.inspection_items where inspection_id=$1', [c.draft.id])).n;
    const before = await count();
    const lines = (x) => [
      { label: 'Walkways are clear', result: 'pass', note: '' },
      { label: x, result: 'fail', note: '' },
    ];
    const long = await web.checklist.saveChecklist(c.draft.id, lines('x'.repeat(400))).then(
      () => 'reported as saved',
      (e) => `reported: ${e.message}`,
    );
    const afterLong = await count();
    await w.rows(`delete from public.inspection_items where inspection_id=$1`, [c.draft.id]);
    await w.rows(
      `insert into public.inspection_items(inspection_id, position, label) values ($1,0,'a'),($1,1,'b'),($1,2,'c')`,
      [c.draft.id],
    );
    backend.failOnce(
      (q, u) => q.method === 'POST' && /inspection_items|\/rpc\//.test(u.pathname),
      () => {
        throw new TypeError('fetch failed');
      },
    );
    const drop = await web.checklist.saveChecklist(c.draft.id, lines('Scaffolding is safe')).then(
      () => 'reported as saved',
      (e) => `reported: ${e.message}`,
    );
    backend.clearFailures();
    const afterDrop = await count();
    return {
      open: afterLong < before || afterDrop < 3,
      evidence: `one line too long: ${long}, ${before} lines became ${afterLong}; signal lost half way: ${drop}, 3 lines became ${afterDrop}`,
    };
  },
  async F23({ w, backend }) {
    const c = await w.company('Yarrow');
    const count = () =>
      w.row(
        'select (select count(*) from public.inspections where workspace_id=$1)::int as i, (select count(*) from public.photos p join public.inspections i on i.id=p.inspection_id where i.workspace_id=$1)::int as p, (select count(*) from public.comments m join public.inspections i on i.id=m.inspection_id where i.workspace_id=$1)::int as c',
        [c.workspace.id],
      );
    const say = (x) => `${x.i} inspections, ${x.p} photos, ${x.c} comments`;
    const before = await count();
    const r = await backend.call('remove-member', {
      as: c.owner,
      body: { workspace_id: c.workspace.id, user_id: c.worker.id },
    });
    const after = await count();
    let outright;
    try {
      await w.rows('delete from auth.users where id in ($1,$2)', [c.worker.id, c.manager.id]);
      const later = await count();
      outright = ['i', 'p', 'c'].some((k) => later[k] < before[k]) ? `LOST: ${say(later)}` : 'kept';
    } catch (e) {
      outright = `refused (${e.message})`;
    }
    return {
      open: after.i < before.i || after.p < before.p || after.c < before.c,
      outright,
      evidence: `owner removes the worker who left (${r.status}): ${say(before)} became ${say(after)}; if a login is deleted by hand in the dashboard: ${outright}`,
    };
  },
  async F24({ w, web, signIn }) {
    const c = await w.company('Aspen');
    await signIn(c.worker);
    for (const text of ['first photo: the crack', 'second photo: the scaffold'])
      await web.photos.uploadPhoto(c.draft, new File([text], 'image.jpg', { type: 'image/jpeg' }));
    const list = (await web.photos.listPhotos(c.draft.id)).filter((p) => p.storage_path !== c.draft.photo.storage_path);
    const texts = await Promise.all(list.map(async (p) => (await fetch(p.url)).text()));
    return {
      open: !texts.includes('first photo: the crack') || !texts.includes('second photo: the scaffold'),
      evidence: `two camera photos, both named image.jpg: ${list.length} rows, showing ${JSON.stringify(texts)}`,
    };
  },
};
