import type { ReactNode } from "react";

// Full page message
export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      {children && <div className="mt-2 text-sm text-stone-600">{children}</div>}
    </div>
  );
}
