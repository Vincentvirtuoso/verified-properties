import { Pending } from "@/components/Pending";

export const metadata = {
  title: "Contact",
  description: "How to contact Verified Properties.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE;

  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-3xl font-semibold">Contact</h1>
      <p className="mt-4 text-muted">
        For questions about listings or your account, contact us using the
        details below.
      </p>

      <dl className="mt-10 space-y-6">
        <div>
          <dt className="text-sm font-medium">Email</dt>
          <dd className="mt-1">
            {email ? (
              <a href={`mailto:${email}`} className="underline">
                {email}
              </a>
            ) : (
              <Pending>email address</Pending>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-sm font-medium">Phone</dt>
          <dd className="mt-1">{phone ?? <Pending>phone number</Pending>}</dd>
        </div>
        <div>
          <dt className="text-sm font-medium">Office</dt>
          <dd className="mt-1">
            <Pending>office address, to confirm</Pending>
          </dd>
        </div>
      </dl>
    </main>
  );
}
