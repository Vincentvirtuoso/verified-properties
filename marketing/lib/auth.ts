import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { MARKETING_COOKIE_NAME } from "@/lib/marketing-cookie";

export async function createMarketingServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: MARKETING_COOKIE_NAME },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            for (const { name, value, options } of list) {
              cookieStore.set(name, value, options);
            }
          } catch {}
        },
      },
    },
  );
}

export async function getCurrentUser(): Promise<User | null> {
  const supabase = await createMarketingServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
}

export type MarketingAccess = {
  user: User;
  isPartner: boolean;
  isManagement: boolean;
};

export async function getMarketingAccess(): Promise<MarketingAccess | null> {
  const supabase = await createMarketingServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const [partner, management] = await Promise.all([
    supabase.rpc("has_marketing_role", { _role: "partner" }),
    supabase.rpc("has_marketing_role", { _role: "management" }),
  ]);

  return {
    user: data.user,
    isPartner: partner.data === true,
    isManagement: management.data === true,
  };
}
