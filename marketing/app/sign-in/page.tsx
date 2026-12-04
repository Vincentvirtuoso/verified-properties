import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SignInForm } from "./SignInForm";
import { devPasswordSignIn } from "./dev-actions";
import { Button, Field } from "@affilhomes/shared/ui";

export const metadata: Metadata = {
  title: "Partner sign-in",
  robots: { index: false, follow: false },
};

function safeNext(value: string | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//"))
    return "/partners";
  return value;
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const destination = safeNext(next);

  if (await getCurrentUser()) {
    redirect(destination);
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold">Partner sign-in</h1>
      <p className="mt-2 text-sm text-muted">
        Enter your email and we will send you a sign-in link.
      </p>

      {error === "invalid_link" && (
        <p className="mt-4 text-sm text-danger">
          That link has expired or is invalid. Request a new one.
        </p>
      )}

      <SignInForm next={destination} />

      {process.env.NODE_ENV === "development" &&
        process.env.DEV_PASSWORD_LOGIN === "true" && (
          <form
            action={devPasswordSignIn}
            className="mt-10 space-y-3 border-t border-border pt-6"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Development only
            </p>
            <input type="hidden" name="next" value={destination} />
            <Field
              name="email"
              type="email"
              required
              placeholder="Test Email"
            />
            <Field
              name="password"
              type="password"
              required
              placeholder="Test Password"
            />
            <Button
              type="submit"
              variant="outline"
              className="w-full rounded border px-3 py-2 text-sm"
            >
              Sign in (dev)
            </Button>
          </form>
        )}
    </main>
  );
}
