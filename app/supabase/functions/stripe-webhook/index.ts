import { HttpError, json, serve } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";
import { stripe, type Stripe } from "../_shared/stripe.ts";

const db = adminClient();

async function saveSubscription(subscription: Stripe.Subscription, event: Stripe.Event) {
  const { workspace_id, plan } = subscription.metadata;
  if (!workspace_id || !plan) return;

  const periodEnd = subscription.items.data[0]?.current_period_end;
  await db
    .rpc("apply_subscription", {
      p_workspace_id: workspace_id,
      p_plan: plan,
      p_status: subscription.status,
      p_customer_id: String(subscription.customer),
      p_subscription_id: subscription.id,
      p_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      p_event_at: new Date(event.created * 1000).toISOString(),
    })
    .throwOnError();
}

serve(async (req) => {
  const body = await req.text();
  const signature = req.headers.get("stripe-signature");
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");

  let event: Stripe.Event;
  if (signature && secret) {
    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, secret);
    } catch {
      throw new HttpError(400, "Bad signature");
    }
  } else {
    // No signature when testing locally
    event = JSON.parse(body);
  }

  // Skip events we've already processed
  const { error: seen } = await db.from("stripe_events").insert({ id: event.id, type: event.type });
  if (seen?.code === "23505") return json({ received: true });
  if (seen) throw seen;

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.subscription) {
        await saveSubscription(await stripe.subscriptions.retrieve(String(session.subscription)), event);
      }
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await saveSubscription(event.data.object, event);
      break;
  }

  return json({ received: true });
});
