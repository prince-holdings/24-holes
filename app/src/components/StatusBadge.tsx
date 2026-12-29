import clsx from "clsx";

const styles: Record<string, string> = {
  draft: "bg-stone-100 text-stone-700",
  submitted: "bg-amber-100 text-amber-800",
  released: "bg-emerald-100 text-emerald-800",
};
const labels: Record<string, string> = { draft: "Draft", submitted: "Needs review", released: "Released" };

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={clsx("rounded-full px-2.5 py-0.5 text-xs font-medium", styles[status] ?? styles.draft)}>
      {labels[status] ?? status}
    </span>
  );
}
