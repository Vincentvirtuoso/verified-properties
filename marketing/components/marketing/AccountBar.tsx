import { signOut } from "@/app/sign-in/actions";

export function AccountBar({
  email,
  roleLabel,
}: {
  email: string;
  roleLabel: string;
}) {
  return (
    <div className="border-b border-border bg-background sticky top-19">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm sm:px-8 lg:px-10">
        <p className="text-muted">
          Signed in as{" "}
          <span className="font-medium text-foreground">{email}</span>
          {" · "}
          {roleLabel}
        </p>

        <form action={signOut}>
          <button
            type="submit"
            className="font-semibold text-primary-700 hover:underline dark:text-primary-300"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
