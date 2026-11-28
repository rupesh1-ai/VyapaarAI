import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

console.log("Supabase URL:", supabaseUrl);
console.log(
  "Supabase key loaded:",
  supabaseAnonKey ? "YES" : "NO"
);

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Supabase URL or API key is missing.");
}

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
);