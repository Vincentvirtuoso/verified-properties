
import type { AboutContent } from "@/types/content";
import { AboutSection } from "./AboutSection";

export default function AboutPage({
  content,
}: {
  content: AboutContent;
}) {
  return (
    <div className="bg-background">
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-7xl px-5 py-20 md:px-8 md:py-28">
          <p className="mb-5 text-sm font-semibold uppercase tracking-widest text-primary">
            About Verified Properties
          </p>

          <h1 className="max-w-4xl text-4xl font-bold leading-tight tracking-tight text-foreground md:text-6xl">
            {content.title}
          </h1>

          <div className="mt-8 max-w-3xl space-y-4">
            {content.introduction.map((paragraph, index) => (
              <p
                key={index}
                className="text-base leading-8 text-muted md:text-lg"
              >
                {paragraph}
              </p>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-20 px-5 py-20 md:px-8">
        <div className="grid gap-12 md:grid-cols-2">
          <AboutSection
            eyebrow="Our mission"
            title="Why we exist"
            description={content.mission}
          />

          <AboutSection
            eyebrow="Our vision"
            title="Where we're going"
            description={content.vision}
          />
        </div>

        <section>
          <div className="mb-10 max-w-2xl">
            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-primary">
              What we do
            </p>
            <h2 className="text-3xl font-bold text-foreground md:text-4xl">
              Making property transactions simpler
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {content.whatWeDo.map((item, index) => (
              <article
                key={item.id}
                className="rounded-2xl border border-border bg-card p-7"
              >
                <span className="mb-5 block text-sm font-semibold text-primary">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="mb-3 text-xl font-semibold text-foreground">
                  {item.title}
                </h3>
                <p className="leading-7 text-muted">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-10 max-w-2xl">
            <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-primary">
              Our values
            </p>
            <h2 className="text-3xl font-bold text-foreground md:text-4xl">
              The principles behind our work
            </h2>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {content.coreValues.map((value) => (
              <article key={value.id} className="border-t border-border pt-5">
                <h3 className="mb-2 text-lg font-semibold text-foreground">
                  {value.title}
                </h3>
                <p className="leading-7 text-muted">
                  {value.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-3xl bg-primary px-7 py-12 text-white md:px-12 md:py-16">
          <p className="max-w-3xl text-2xl font-semibold leading-relaxed md:text-3xl">
            {content.tagline}
          </p>
          <p className="mt-5 text-sm text-white/80">
            Powered by Affilhomes.
          </p>
        </section>
      </div>
    </div>
  );
}
