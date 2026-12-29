import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Camera, MessageSquare, Plus, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { NewInspectionDialog } from "@/components/NewInspectionDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { LoadError } from "@/components/ui/load-error";
import { PageSpinner } from "@/components/ui/spinner";
import { useWorkspace } from "@/hooks/useWorkspace";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";

const PAGE = 25;
const tabs = [
  { value: "all", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "submitted", label: "Needs review" },
  { value: "released", label: "Released" },
];

function SearchResults({ query }: { query: string }) {
  const { workspace, role } = useWorkspace();
  const [sort, setSort] = useState("inspected_on");

  const { data = [], isPending, isError, refetch } = useQuery({
    queryKey: ["search", workspace.id, query, sort],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_inspections", {
        p_workspace_id: workspace.id,
        p_query: query,
        p_sort: sort,
        p_descending: sort !== "title",
      });
      if (error) throw error;
      return role === "client" ? data.filter((inspection) => inspection.status === "released") : data;
    },
  });

  if (isPending) return <PageSpinner />;
  if (isError) return <LoadError onRetry={refetch} />;
  return (
    <>
      <div className="mb-3 flex items-center justify-between text-sm text-stone-500">
        <span>{data.length === 100 ? "First 100 matches" : `${data.length} found`}</span>
        <Select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort by" className="w-40">
          <option value="inspected_on">Newest first</option>
          <option value="title">Title</option>
          <option value="status">Status</option>
        </Select>
      </div>
      <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200 bg-white">
        {data.map((inspection) => (
          <li key={inspection.id}>
            <Link to={`/inspections/${inspection.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-stone-50">
              <span className="font-medium">{inspection.title}</span>
              <span className="flex items-center gap-3 text-sm text-stone-500">
                {formatDate(inspection.inspected_on)}
                <StatusBadge status={inspection.status} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function InspectionList() {
  const { workspace, isStaff } = useWorkspace();
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(0);
  // Clients only see released inspections
  const status = isStaff ? tab : "released";

  const { data = [], isPending, isError, refetch } = useQuery({
    queryKey: ["inspections", workspace.id, status, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase
        .from("inspection_overview")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("inspected_on", { ascending: false })
        .order("id")
        .range(page * PAGE, page * PAGE + PAGE);
      if (status !== "all") query = query.eq("status", status);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  if (isPending) return <PageSpinner />;
  if (isError && data.length === 0) return <LoadError onRetry={refetch} />;
  return (
    <>
      {/* TODO: filter by site */}
      {isStaff && (
        <div className="mb-4 flex gap-1">
          {tabs.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setTab(option.value);
                setPage(0);
              }}
              className={clsx("rounded-md px-3 py-1.5 text-sm", tab === option.value ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100")}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      {data.length === 0 && (
        <p className="rounded-lg border border-dashed border-stone-300 px-5 py-12 text-center text-sm text-stone-500">
          {isStaff ? "No inspections here yet." : "Nothing has been released to you yet."}
        </p>
      )}
      <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200 bg-white">
        {data.slice(0, PAGE).map((inspection) => (
          <li key={inspection.id}>
            <Link to={`/inspections/${inspection.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-stone-50">
              <span>
                <span className="block font-medium">{inspection.title}</span>
                <span className="text-sm text-stone-500">
                  {inspection.site_name}, {formatDate(inspection.inspected_on)}
                  {inspection.assigned_name && `, ${inspection.assigned_name}`}
                </span>
              </span>
              <span className="flex items-center gap-4 text-sm text-stone-500">
                {!!inspection.failed_count && (
                  <span className="flex items-center gap-1 text-red-700">
                    <TriangleAlert className="size-4" /> {inspection.failed_count}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Camera className="size-4" /> {inspection.photo_count}
                </span>
                <span className="flex items-center gap-1">
                  <MessageSquare className="size-4" /> {inspection.comment_count}
                </span>
                <StatusBadge status={inspection.status ?? "draft"} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {(page > 0 || data.length > PAGE) && (
        <div className="mt-4 flex justify-between">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Newer
          </Button>
          <Button variant="outline" size="sm" disabled={data.length <= PAGE} onClick={() => setPage(page + 1)}>
            Older
          </Button>
        </div>
      )}
    </>
  );
}

export default function Dashboard() {
  const { isStaff } = useWorkspace();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Inspections</h1>
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles and notes" className="w-64" />
        {isStaff && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New inspection
          </Button>
        )}
      </div>
      {query.trim().length > 1 ? <SearchResults query={query.trim()} /> : <InspectionList />}
      <NewInspectionDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
