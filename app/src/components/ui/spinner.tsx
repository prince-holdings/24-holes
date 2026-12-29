import { LoaderCircle } from "lucide-react";

export function PageSpinner() {
  return (
    <div className="flex min-h-64 items-center justify-center">
      <LoaderCircle className="size-6 animate-spin text-stone-400" aria-label="Loading" />
    </div>
  );
}
