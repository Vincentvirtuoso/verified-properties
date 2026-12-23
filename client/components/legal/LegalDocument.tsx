
import type {
  LegalBlock,
  LegalDocumentContent,
} from "@/types/content";
import TableOfContents from "./TableOfContents";

function LegalBlockRenderer({ block }: { block: LegalBlock }) {
  switch (block.type) {
    case "paragraph":
      return (
        <p className="leading-8 text-muted">
          {block.content}
        </p>
      );

    case "subheading":
      return (
        <h3 className="pt-3 text-lg font-semibold text-foreground">
          {block.content}
        </h3>
      );

    case "list":
      return (
        <ul className="list-disc space-y-2 pl-6 leading-7 text-muted">
          {block.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );

    default:
      return null;
  }
}

export default function LegalDocument({
  content,
}: {
  content: LegalDocumentContent;
}) {
  const formattedDate = new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${content.lastUpdated}T00:00:00`));

  return (
    <div className="bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto max-w-7xl px-5 py-16 md:px-8 md:py-20">
          <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-primary">
            Legal
          </p>

          <h1 className="text-4xl font-bold tracking-tight text-foreground md:text-5xl">
            {content.title}
          </h1>

          <p className="mt-5 text-sm text-muted">
            Last updated: {formattedDate}
          </p>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-14 md:grid-cols-[240px_minmax(0,1fr)] md:px-8 md:py-20">
        <aside className="hidden md:block">
          <div className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto pr-3">
            <TableOfContents sections={content.sections} />
          </div>
        </aside>

        <article className="min-w-0 max-w-3xl">
          {content.introduction && (
            <p className="mb-10 text-lg leading-8 text-muted">
              {content.introduction}
            </p>
          )}

          <div className="space-y-12">
            {content.sections.map((section, index) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-28 space-y-5"
              >
                <h2 className="text-xl font-bold text-foreground md:text-2xl">
                  <span className="mr-2 text-primary">
                    {index + 1}.
                  </span>
                  {section.title}
                </h2>

                <div className="space-y-4">
                  {section.blocks.map((block, blockIndex) => (
                    <LegalBlockRenderer
                      key={`${section.id}-${blockIndex}`}
                      block={block}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}
