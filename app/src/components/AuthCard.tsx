import type { ReactNode } from "react";
import { ClipboardCheck } from "lucide-react";

export function AuthCard({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-12">
      <ClipboardCheck className="mb-6 size-9 text-brand" />
      <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
      {children}
      {footer && <p className="mt-6 text-sm text-stone-600">{footer}</p>}
    </div>
  );
}
