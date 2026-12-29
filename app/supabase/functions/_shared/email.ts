import { HttpError } from "./http.ts";

export async function sendEmail(to: string, subject: string, text: string) {
  const res = await fetch(Deno.env.get("EMAIL_API_URL")!, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("EMAIL_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: Deno.env.get("EMAIL_FROM"), to, subject, text }),
  });
  if (!res.ok) {
    console.error("Email failed", res.status, await res.text());
    throw new HttpError(502, "The email could not be sent. Please try again.");
  }
}
