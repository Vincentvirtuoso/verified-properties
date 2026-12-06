import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const ADMIN_COOKIE_NAME = "sb-admin-auth-token";

/** Creates a request-scoped Supabase client using the admin app's auth cookie. */
export async function createAdminServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: ADMIN_COOKIE_NAME },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Server Components cannot write cookies; route handlers can.
          }
        },
      },
    },
  );
}
