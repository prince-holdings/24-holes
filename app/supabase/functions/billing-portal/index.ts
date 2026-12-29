import { appUrl, HttpError, json, serve } from "../_shared/http.ts";
import { adminClient, getCaller, requireRole } from "../_shared/supabase.ts";
import { stripe } from "../_shared/stripe.ts";

// Stripe customer portal (change plan, update card, cancel)
serve(async (req) => {
  const caller = await getCaller(req);
  const { workspace_id } = await req.json();
  await requireRole(caller, workspace_id, ["owner"]);

  const { data: current } = await adminClient()
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("workspace_id", workspace_id)
    .maybeSingle()
    .throwOnError();
  if (!current?.stripe_customer_id) throw new HttpError(400, "There is no plan to manage yet");

  const session = await stripe.billingPortal.sessions.create({
    customer: current.stripe_customer_id,
    return_url: `${appUrl}/admin`,
  });

  return json({ url: session.url });
});
