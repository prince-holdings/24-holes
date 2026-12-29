import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CreateWorkspace } from "@/components/CreateWorkspace";
import { SignOutButton } from "@/components/SignOutButton";
import { Notice } from "@/components/ui/notice";
import { PageSpinner } from "@/components/ui/spinner";
import { useUser } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

export type Role = "owner" | "manager" | "worker" | "client";

export interface Workspace {
  id: string;
  name: string;
  logo_path: string | null;
}

interface WorkspaceState {
  workspace: Workspace;
  role: Role;
  isStaff: boolean;
  isManager: boolean;
  others: Workspace[];
  switchTo: (id: string) => void;
}

const WorkspaceContext = createContext<WorkspaceState | null>(null);
const STORAGE_KEY = "inspections.workspace";

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const user = useUser();
  const [selected, setSelected] = useState(() => localStorage.getItem(STORAGE_KEY));
  const switchTo = useCallback((id: string) => {
    localStorage.setItem(STORAGE_KEY, id);
    setSelected(id);
  }, []);

  const { data: memberships, isPending } = useQuery({
    queryKey: ["memberships", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workspace_members")
        .select("role, deactivated_at, workspaces(id, name, logo_path)")
        .eq("user_id", user.id)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });

  if (isPending) return <PageSpinner />;
  // Only when there's nothing cached, a failed refetch keeps the old data
  if (!memberships) return <Notice title="We couldn't load your workspace">Check your connection and refresh the page.</Notice>;
  if (memberships.length === 0) return <CreateWorkspace />;

  const active = memberships.filter((membership) => !membership.deactivated_at);
  if (active.length === 0) {
    return (
      <Notice title="Your access is paused">
        <p className="mb-4">
          {memberships[0].workspaces.name} has paused your account. Ask your manager to turn it back on.
        </p>
        <SignOutButton />
      </Notice>
    );
  }

  const current = active.find((membership) => membership.workspaces.id === selected) ?? active[0];
  const role = current.role as Role;

  return (
    <WorkspaceContext.Provider
      value={{
        workspace: current.workspaces,
        role,
        isStaff: role !== "client",
        isManager: role === "owner" || role === "manager",
        others: active.filter((membership) => membership !== current).map((membership) => membership.workspaces),
        switchTo,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return value;
}

// Links can open a record from another workspace. Switch to that one first, so roles and lists match the record.
export function useWorkspaceOf(record: { workspace_id: string } | null | undefined) {
  const { workspace, others, switchTo } = useWorkspace();
  const id = record?.workspace_id;
  const elsewhere = id !== undefined && id !== workspace.id;
  const canSwitch = elsewhere && others.some((other) => other.id === id);

  useEffect(() => {
    if (canSwitch && id) switchTo(id);
  }, [canSwitch, id, switchTo]);

  return elsewhere ? (canSwitch ? "switching" : "none") : "ready";
}
