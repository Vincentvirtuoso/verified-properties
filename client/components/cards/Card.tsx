export function Card({
  title,
  badge,
  tone,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  tone?: "danger";
  children: React.ReactNode;
}) {
  return (
    <section
      className={`space-y-4 rounded-2xl border p-5 ${
        tone === "danger"
          ? "border-destructive/40 bg-destructive/5"
          : "border-border bg-card"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          className={`font-semibold ${
            tone === "danger" ? "text-destructive" : "text-foreground"
          }`}
        >
          {title}
        </h2>
        {badge}
      </div>
      {children}
    </section>
  );
}
