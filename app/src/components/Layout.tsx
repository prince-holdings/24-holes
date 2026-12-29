import { NavLink, Outlet } from "react-router-dom";
import clsx from "clsx";
import { SignOutButton } from "@/components/SignOutButton";
import { useWorkspace, WorkspaceProvider } from "@/hooks/useWorkspace";

function Header() {
  const { workspace, role, isStaff, isManager, others, switchTo } = useWorkspace();

  const links = [
    { to: "/", label: "Inspections", show: true },
    { to: "/sites", label: "Sites", show: isStaff },
    { to: "/team", label: "Team", show: isManager },
    { to: "/admin", label: "Admin", show: role === "owner" },
    { to: "/account", label: "Account", show: true },
  ];

  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        {others.length > 0 ? (
          <select
            value={workspace.id}
            onChange={(event) => switchTo(event.target.value)}
            aria-label="Workspace"
            className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm font-semibold"
          >
            {[workspace, ...others].map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="font-semibold">{workspace.name}</span>
        )}
        <nav className="flex flex-1 flex-wrap gap-1">
          {links
            .filter((link) => link.show)
            .map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                className={({ isActive }) =>
                  clsx(
                    "rounded-md px-3 py-1.5 text-sm",
                    isActive ? "bg-stone-100 font-medium" : "text-stone-600 hover:text-stone-900",
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
        </nav>
        <SignOutButton />
      </div>
    </header>
  );
}

function Page() {
  const { workspace } = useWorkspace();
  // Remount pages when switching workspace
  return (
    <main key={workspace.id} className="mx-auto max-w-6xl px-4 py-8">
      <Outlet />
    </main>
  );
}

export function Layout() {
  return (
    <WorkspaceProvider>
      <Header />
      <Page />
    </WorkspaceProvider>
  );
}
