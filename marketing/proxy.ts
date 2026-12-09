import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

const MARKETING_COOKIE_NAME = "sb-marketing-auth-token";

const PROTECTED_PREFIXES = ["/partners", "/strategy"];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
}

type UserResult = { user: User | null; unavailable: boolean };

async function getUserSafely(supabase: SupabaseClient): Promise<UserResult> {
  try {
    const result = await Promise.race([
      supabase.auth.getUser(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("auth timeout")), 3000),
      ),
    ]);
    if (result.error) return { user: null, unavailable: false };
    return { user: result.data.user, unavailable: false };
  } catch {
    return { user: null, unavailable: true };
  }
}

export default async function proxy(req: NextRequest) {
  if (!isProtected(req.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const res = NextResponse.next();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: MARKETING_COOKIE_NAME },
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value, options } of list) {
            res.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  const { user, unavailable } = await getUserSafely(supabase);

  if (unavailable) {
    return new NextResponse(
      "Sign-in is temporarily unavailable. Please refresh.",
      {
        status: 503,
      },
    );
  }

  if (!user) {
    const url = req.nextUrl.clone();
    url.pathname = "/sign-in";
    url.search = "";
    url.searchParams.set("next", req.nextUrl.pathname);
    const redirect = NextResponse.redirect(url);
    for (const cookie of res.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  return res;
}

export const config = {
  matcher: ["/partners/:path*", "/strategy/:path*", "/firm/:path*"],
};
