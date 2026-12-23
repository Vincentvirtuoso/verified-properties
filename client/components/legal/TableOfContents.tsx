
import type { LegalSection } from "@/types/content";

export default function TableOfContents({
  sections,
}: {
  sections: LegalSection[];
}) {
  return (
    <nav aria-label="Privacy policy contents">
      <p className="mb-4 text-sm font-semibold text-foreground">
        On this page
      </p>

      <ol className="space-y-3">
        {sections.map((section, index) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              className="text-sm leading-6 text-muted transition-colors hover:text-primary"
            >
              <span className="mr-2 tabular-nums text-muted/70">
                {String(index + 1).padStart(2, "0")}.
              </span>
              {section.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
