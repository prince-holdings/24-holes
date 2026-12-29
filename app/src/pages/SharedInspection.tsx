import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { SummaryCard } from "@/components/SummaryCard";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { PageSpinner } from "@/components/ui/spinner";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";
import { callFunction } from "@/lib/functions";

interface SharedReport {
  title: string;
  inspected_on: string;
  notes: string | null;
  summary: string | null;
  site: { name: string; address: string | null };
  company: { name: string; logo_path: string | null };
  items: { id: string; label: string; result: string | null; note: string | null }[];
  photos: { id: string; caption: string | null; url?: string }[];
}

const resultNames: Record<string, string> = { pass: "Pass", fail: "Fail", na: "N/A" };

export default function SharedInspection() {
  const { token = "" } = useParams();

  const { data: report, error, isPending } = useQuery({
    queryKey: ["shared", token],
    retry: false,
    queryFn: async () => {
      const { data: link } = await supabase
        .from("share_links")
        .select("expires_at, revoked_at")
        .eq("token", token)
        .maybeSingle();
      if (!link) throw new Error("This link doesn't exist. Check that you copied all of it.");
      if (link.revoked_at) throw new Error("This link has been turned off. Ask the company for a new one.");
      if (new Date(link.expires_at) < new Date()) throw new Error("This link has expired. Ask the company for a new one.");

      return callFunction<SharedReport>("shared-inspection", { token });
    },
  });

  if (isPending) return <PageSpinner />;
  if (!report) return <Notice title="We can't open this report">{error?.message}</Notice>;

  const logo =
    report.company.logo_path && supabase.storage.from("logos").getPublicUrl(report.company.logo_path).data.publicUrl;

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      {/* Company and title */}
      <header className="flex items-start justify-between gap-6">
        <div>
          <p className="text-sm text-stone-500">{report.company.name}</p>
          <h1 className="text-2xl font-semibold">{report.title}</h1>
          <p className="mt-1 text-sm text-stone-500">
            {[report.site.name, report.site.address].filter(Boolean).join(", ")}
            <br />
            {formatDate(report.inspected_on)}
          </p>
        </div>
        {logo && <img src={logo} alt={report.company.name} className="h-14 max-w-48 object-contain" />}
      </header>

      <SummaryCard summary={report.summary} />

      {report.notes && (
        <Card title="Notes">
          <p className="text-sm whitespace-pre-wrap">{report.notes}</p>
        </Card>
      )}

      {report.items.length > 0 && (
        <Card title="Checklist">
          <ul className="divide-y divide-stone-100 text-sm">
            {report.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-4 py-2.5">
                <span>
                  {item.label}
                  {item.note && <span className="block text-stone-500">{item.note}</span>}
                </span>
                <span className="font-medium">{item.result ? resultNames[item.result] : "Not checked"}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {report.photos.length > 0 && (
        <Card title="Photos">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {report.photos.map((photo) => (
              <figure key={photo.id}>
                <img src={photo.url} alt={photo.caption ?? "Site photo"} className="aspect-square w-full rounded-md object-cover" />
                {photo.caption && <figcaption className="mt-1 text-xs text-stone-600">{photo.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </Card>
      )}
    </main>
  );
}
