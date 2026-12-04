import { Button } from "@affilhomes/shared/ui/Button";
import { LuHouse, LuMail } from "react-icons/lu";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4 py-16">
      <div className="max-w-md text-center">
        <p
          aria-hidden="true"
          className="text-8xl font-bold text-subtle sm:text-9xl"
        >
          404
        </p>

        <h1 className="mt-4 text-2xl font-bold text-foreground">
          We couldn’t find that page
        </h1>

        <p className="mt-3 text-muted">
          The address may be incorrect, the page may have moved, or it may only
          be available to signed-in partners and management. If you expect
          access to this page, check that you are signed in with the account you
          were invited with.
        </p>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button variant="secondary" href="/" fullWidth>
            <LuHouse className="mr-2 h-4 w-4" aria-hidden="true" />
            Go home
          </Button>
          <Button variant="outline" href="/contact" fullWidth>
            <LuMail className="mr-2 h-4 w-4" aria-hidden="true" />
            Contact us
          </Button>
        </div>
      </div>
    </main>
  );
}
