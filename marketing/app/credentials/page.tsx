import { Pending } from "@/components/Pending";

export const metadata = {
  title: "Credentials",
  description: "Registration details for Verified Properties.",
  alternates: { canonical: "/credentials" },
};

export default function CredentialsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-3xl font-semibold">Credentials</h1>

      <dl className="mt-10 divide-y divide-border text-sm">
        <div className="grid gap-2 py-4 sm:grid-cols-3">
          <dt className="font-medium">Registration number</dt>
          <dd className="sm:col-span-2">RC 7989610</dd>
        </div>
        <div className="grid gap-2 py-4 sm:grid-cols-3">
          <dt className="font-medium">Registry</dt>
          <dd className="sm:col-span-2">
            Corporate Affairs Commission (CAC), Nigeria
          </dd>
        </div>
        <div className="grid gap-2 py-4 sm:grid-cols-3">
          <dt className="font-medium">Registered name</dt>
          <dd className="sm:col-span-2">
            <Pending>registered name, counsel to confirm</Pending>
          </dd>
        </div>
        <div className="grid gap-2 py-4 sm:grid-cols-3">
          <dt className="font-medium">Real estate association</dt>
          <dd className="sm:col-span-2">
            <Pending>REDAN wording, CEO to decide</Pending>
          </dd>
        </div>
      </dl>
    </main>
  );
}
