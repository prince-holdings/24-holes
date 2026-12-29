import { LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function SignOutButton() {
  return (
    <button
      type="button"
      // local scope also works offline
      onClick={() => supabase.auth.signOut({ scope: "local" })}
      className="inline-flex items-center gap-1.5 text-sm text-stone-600 hover:text-stone-900"
    >
      <LogOut className="size-4" /> Sign out
    </button>
  );
}
