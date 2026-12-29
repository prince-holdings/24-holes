export type PaidPlan = "starter" | "business";

// Price ids from the Stripe dashboard
// TODO: yearly prices
export const plans: { id: PaidPlan; name: string; price: string; priceId: string; includes: string }[] = [
  {
    id: "starter",
    name: "Starter",
    price: "$29 a month",
    priceId: "price_example_starter",
    includes: "10 people on the team, 100 AI summaries a month",
  },
  {
    id: "business",
    name: "Business",
    price: "$99 a month",
    priceId: "price_example_business",
    includes: "50 people on the team, 1,000 AI summaries a month",
  },
];

export const planNames: Record<string, string> = { free: "Free", starter: "Starter", business: "Business" };
