
interface AboutSectionProps {
  eyebrow?: string;
  title: string;
  description: string;
  id?: string;
}

export function AboutSection({
  eyebrow,
  title,
  description,
  id,
}: AboutSectionProps) {
  return (
    <section id={id} className="space-y-3">
      {eyebrow && (
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">
          {eyebrow}
        </p>
      )}

      <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        {title}
      </h2>

      <p className="max-w-3xl leading-8 text-muted">
        {description}
      </p>
    </section>
  );
}
