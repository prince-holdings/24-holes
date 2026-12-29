import { appUrl, HttpError, json, serve } from "../_shared/http.ts";
import { adminClient, getCaller, requireRole } from "../_shared/supabase.ts";
import { stripe } from "../_shared/stripe.ts";

serve(async (req) => {
  const caller = await getCaller(req);
  const { workspace_id, plan, price_id } = await req.json();

  await requireRole(caller, workspace_id, ["owner"]);
  if (!["starter", "business"].includes(plan) || !price_id) throw new HttpError(400, "Pick a plan");

  // Get or create the Stripe customer
  const db = adminClient();
  const { data: current } = await db
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("workspace_id", workspace_id)
    .maybeSingle()
    .throwOnError();
  let customer = current?.stripe_customer_id;
  if (!customer) {
    const created = await stripe.customers.create({ email: caller.user.email, metadata: { workspace_id } });
    customer = created.id;
    await db.from("subscriptions").upsert({ workspace_id, stripe_customer_id: customer }).throwOnError();
  }

  // Check with Stripe directly, the webhook can be a few seconds behind
  const running = await stripe.subscriptions.list({ customer, limit: 1 });
  if (running.data.length > 0) {
    throw new HttpError(409, "You already have a plan. Use Manage billing to change it.");
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: price_id, quantity: 1 }],
    customer,
    client_reference_id: workspace_id,
    subscription_data: { metadata: { workspace_id, plan } },
    success_url: `${appUrl}/admin?billing=done`,
    cancel_url: `${appUrl}/admin`,
  });

  return json({ url: session.url });
});
