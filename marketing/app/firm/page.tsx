import type { Metadata } from "next";
import { Pending } from "@/components/Pending";
import {
  PageContainer,
  PageHero,
  SectionHeading,
} from "@/components/marketing/marketing-ui";
import {
  getPublishedFirmTerms,
  requireFirmAccess,
  type FirmRecord,
  type PublishedTerms,
} from "@/lib/firm";
import { acknowledgeFirmTerms } from "./actions";
import { Button, Checkbox } from "@affilhomes/shared/ui";

export const metadata: Metadata = {
  title: "Firm workspace",
  robots: { index: false, follow: false },
};

const STATUS_TEXT: Record<FirmRecord["status"], string> = {
  draft: "Not yet listed",
  listed: "Listed in the directory",
  suspended: "Suspended",
};

export default async function FirmPage() {
  const { firms } = await requireFirmAccess();
  const terms = await getPublishedFirmTerms();

  return (
    <main>
      <PageHero
        eyebrow="Firm workspace"
        title="Your firm on Verified Properties."
        description="Accept the Affilhomes terms, then your firm can be listed in the consultant directory once Affilhomes has verified it."
        breadcrumbs={[{ label: "Firm workspace" }]}
      />

      <section className="py-12 sm:py-16">
        <PageContainer>
          <div className="space-y-6">
            {firms.map((firm) => (
              <FirmPanel key={firm.id} firm={firm} terms={terms} />
            ))}
          </div>
        </PageContainer>
      </section>

      <section className="border-t border-border py-12 sm:py-16">
        <PageContainer>
          <SectionHeading
            eyebrow="Requests"
            title="Consultant requests."
            description="Requests from buyers appear here once the request service is available."
          />
          <div className="mt-8 rounded-2xl border border-dashed border-border p-8 text-center">
            <p className="text-sm text-muted">No requests to show yet.</p>
          </div>
        </PageContainer>
      </section>
    </main>
  );
}

function FirmPanel({
  firm,
  terms,
}: {
  firm: FirmRecord;
  terms: PublishedTerms | null;
}) {
  const accepted = firm.terms_acknowledged_at !== null;

  return (
    <article className="rounded-2xl border border-border bg-background p-6 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-xl font-semibold text-foreground">{firm.name}</h2>
        <p className="text-sm text-muted">{STATUS_TEXT[firm.status]}</p>
      </div>

      <div className="mt-6 border-t border-border pt-6">
        <h3 className="text-base font-semibold text-foreground">
          Affilhomes terms
        </h3>

        {accepted ? (
          <p className="mt-2 text-sm text-muted">
            Accepted on{" "}
            {new Date(firm.terms_acknowledged_at!).toLocaleDateString("en-NG", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}{" "}
            (version {firm.terms_version}).
          </p>
        ) : !terms ? (
          <p className="mt-2 text-sm text-muted">
            <Pending>no published version yet</Pending>
          </p>
        ) : (
          <form action={acknowledgeFirmTerms} className="mt-4 space-y-5">
            <input type="hidden" name="firmId" value={firm.id} />
            <input type="hidden" name="version" value={terms.version} />

            <div className="max-w-2xl space-y-3 text-sm leading-7 text-muted">
              {terms.body.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
            <Checkbox
              label={`I have read these terms and accept them on behalf of ${firm.name}.`}
              name="accept"
              required
            />

            <Button type="submit" size="sm">
              Accept terms
            </Button>
          </form>
        )}
      </div>

      {terms && !accepted && (
        <p className="mt-6 text-xs text-muted">
          Terms version {terms.version}.
        </p>
      )}
    </article>
  );
}
