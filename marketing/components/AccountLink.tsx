"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { signOut } from "@/app/sign-in/actions";
import { MARKETING_COOKIE_NAME } from "@/lib/marketing-cookie";
import { Button } from "@affilhomes/shared/ui";

type Session =
  | { status: "loading" }
  | { status: "signed-out" }
  | {
      status: "signed-in";
      hasPartnerAccess: boolean;
      hasFirmAccess: boolean;
    };

// Re-checks on every route change, because the header stays mounted across
// client-side navigation (sign-in and sign-out both redirect that way).
function useSession(): Session {
  const pathname = usePathname();
  const [session, setSession] = useState<Session>({ status: "loading" });

  useEffect(() => {
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookieOptions: { name: MARKETING_COOKIE_NAME } },
    );

    let cancelled = false;

    async function load() {
      const { data } = await supabase.auth.getUser();

      if (!data.user) {
        if (!cancelled) setSession({ status: "signed-out" });
        return;
      }

      // Management also passes the partner check, as the database defines it.
      const [partner, firm] = await Promise.all([
        supabase.rpc("has_marketing_role", { _role: "partner" }),
        supabase.rpc("has_marketing_role", { _role: "firm" }),
      ]);

      if (!cancelled) {
        setSession({
          status: "signed-in",
          hasPartnerAccess: partner.data === true,
          hasFirmAccess: firm.data === true,
        });
      }
    }

    load();

    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      load();
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [pathname]);

  return session;
}

export function AccountLink({
  variant = "desktop",
  onNavigate,
}: {
  variant?: "desktop" | "mobile";
  onNavigate?: () => void;
}) {
  const session = useSession();
  const isDesktop = variant === "desktop";

  if (session.status === "loading") {
    return (
      <span
        aria-hidden="true"
        className={isDesktop ? "hidden w-32 lg:inline-block" : "block h-10"}
      />
    );
  }

  const linkClass = isDesktop
    ? "text-sm font-medium text-neutral-700 hover:text-primary dark:text-neutral-300"
    : "block rounded-md px-3 py-2.5 text-sm text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800";

  if (session.status === "signed-out") {
    return (
      <Link href="/sign-in" onClick={onNavigate} className={linkClass}>
        Partner sign-in
      </Link>
    );
  }

  return (
    <div className={isDesktop ? "flex items-center gap-5" : "space-y-1"}>
      {session.hasPartnerAccess && (
        <Link href="/partners" onClick={onNavigate} className={linkClass}>
          Partner area
        </Link>
      )}

      {session.hasFirmAccess && (
        <Link href="/firm" onClick={onNavigate} className={linkClass}>
          Firm workspace
        </Link>
      )}

      <form action={signOut}>
        <Button
          type="submit"
          variant="ghost"
          fullWidth
          className="justify-start text-sm px-4 bg-destructive/10 hover:bg-destructive/20 text-destructive"
        >
          Sign out
        </Button>
      </form>
    </div>
  );
}
