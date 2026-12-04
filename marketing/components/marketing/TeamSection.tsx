import Image from "next/image";
import { TEAM, type TeamMember } from "@/lib/team";
import { Pending } from "@/components/Pending";
import { SectionHeading } from "@/components/marketing/marketing-ui";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function Portrait({ member }: { member: TeamMember }) {
  if (member.photo) {
    return (
      <div className="relative aspect-4/5 overflow-hidden bg-neutral-100 dark:bg-neutral-900">
        <Image
          src={member.photo}
          alt={member.name}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex aspect-4/5 items-center justify-center bg-muted/10 text-6xl font-semibold text-muted"
    >
      {initials(member.name)}
    </div>
  );
}

export function TeamSection() {
  return (
    <>
      <SectionHeading
        eyebrow="Our team"
        title="The people behind the platform."
        description="Meet the people working on property, marketing, technology and customer support."
      />

      {TEAM.length === 0 ? (
        <p className="mt-8 text-sm text-muted">
          <Pending>team members, once approved</Pending>
        </p>
      ) : (
        <ul className="mt-9 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {TEAM.map((member) => (
            <li
              key={member.name}
              className="flex flex-col overflow-hidden rounded-2xl border border-border bg-background"
            >
              <Portrait member={member} />

              <div className="flex flex-1 flex-col p-6">
                <h3 className="text-base font-semibold text-foreground">
                  {member.name}
                </h3>
                <p className="mt-1 text-sm font-medium text-primary-700 dark:text-primary-300">
                  {member.role}
                </p>
                {member.bio && (
                  <p className="mt-3 text-sm leading-6 text-muted">
                    {member.bio}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
