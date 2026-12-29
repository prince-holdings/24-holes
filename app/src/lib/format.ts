import type { Role } from "@/hooks/useWorkspace";

const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

// "2026-11-03" as local time, otherwise it shows the day before in some time zones
export function formatDate(value: string | null) {
  if (!value) return "";
  const [year, month, date] = value.slice(0, 10).split("-").map(Number);
  return day.format(new Date(year, month - 1, date));
}

export function formatDateTime(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "?";
}

export const roleNames: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  worker: "Field worker",
  client: "Client",
};

export function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error && error.message) return String(error.message);
  return "Something went wrong. Please try again.";
}
