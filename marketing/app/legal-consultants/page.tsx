import { clientPropertiesUrl } from "@/lib/urls";

export const metadata = {
  title: "Legal consultants for property transactions",
  description:
    "How to request a legal consultant for a property transaction on Affilhomes, and what happens after you request one.",
  alternates: { canonical: "/legal-consultants" },
};

export default function LegalConsultantsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold">
        Legal consultants for property transactions
      </h1>

      <p className="mt-4 text-neutral-700">
        Consultants are requested from a property enquiry in your Affilhomes
        account.
      </p>

      <a
        href={clientPropertiesUrl()}
        className="mt-8 inline-block rounded bg-black px-4 py-2 text-sm text-white"
      >
        Find a property
      </a>
    </main>
  );
}
