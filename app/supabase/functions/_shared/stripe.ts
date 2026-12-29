import Stripe from "npm:stripe@23.1.0";

export const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, {
  httpClient: Stripe.createFetchHttpClient(),
});

export type { Stripe };
