import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "./types";

export const supabaseUrl = env("SUPABASE_URL");

export const supabase = createClient<Database>(supabaseUrl, env("SUPABASE_ANON_KEY"), {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  },
});
