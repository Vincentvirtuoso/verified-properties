"use client";

import { useId, type ReactNode } from "react";
import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { LuArrowRight, LuSearchX } from "react-icons/lu";
import { Button } from "@affilhomes/shared/ui/Button";
import { PropertyCard } from "@/components/property/PropertyCard";
import type { PopulatedProperty } from "@affilhomes/shared/types";

type ShellProps = {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
};

export function HomeSection({
  id,
  title,
  description,
  icon,
  aside,
  children,
}: ShellProps) {
  const headingId = useId();

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="relative overflow-hidden py-10"
    >
      <div className="relative z-10 px-4 sm:px-6">
        <div className="relative mb-12 overflow-hidden rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end lg:gap-8">
            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:gap-6 sm:text-left">
              <div
                aria-hidden="true"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
              >
                {icon}
              </div>
              <div className="max-w-2xl">
                <h2
                  id={headingId}
                  className="text-2xl font-bold tracking-tight md:text-3xl"
                >
                  {title}
                </h2>
                <p className="mt-2 text-sm text-muted text-pretty sm:text-base">
                  {description}
                </p>
              </div>
            </div>
            {aside}
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

type BodyProps = {
  isLoading: boolean;
  error: string | null;
  properties: PopulatedProperty[];
  onRetry: () => void;
  emptyTitle: string;
  emptyMessage: string;
  viewAllHref: string;
  viewAllLabel: string;
};

export function SectionBody({
  isLoading,
  error,
  properties,
  onRetry,
  emptyTitle,
  emptyMessage,
  viewAllHref,
  viewAllLabel,
}: BodyProps) {
  const reduce = useReducedMotion();

  const container: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { duration: 0.3, staggerChildren: reduce ? 0 : 0.07 },
    },
  };
  const item: Variants = {
    hidden: { opacity: 0, y: reduce ? 0 : 14 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.4, ease: "easeOut" },
    },
  };

  if (isLoading) {
    return (
      <div
        aria-busy="true"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="aspect-4/5 animate-pulse rounded-3xl border border-border bg-muted/40"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-3xl border border-border bg-muted/20 py-20 text-center"
      >
        <p className="mb-4 font-semibold text-destructive">{error}</p>
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  if (properties.length === 0) {
    return (
      <div className="rounded-3xl border border-border bg-muted/20 py-20 text-center">
        <div
          aria-hidden="true"
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"
        >
          <LuSearchX className="text-xl" />
        </div>
        <h3 className="text-lg font-semibold">{emptyTitle}</h3>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted text-pretty">
          {emptyMessage}
        </p>
      </div>
    );
  }

  return (
    <>
      <motion.div
        variants={container}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {properties.slice(0, 4).map((property) => (
          <motion.div key={property._id} variants={item}>
            <PropertyCard {...property} />
          </motion.div>
        ))}
      </motion.div>

      <div className="mt-16 text-center">
        <Link
          href={viewAllHref}
          className="group inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 font-semibold text-foreground transition-all duration-300 hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {viewAllLabel}
          <LuArrowRight
            aria-hidden="true"
            className="transition-transform duration-200 group-hover:translate-x-1"
          />
        </Link>
      </div>
    </>
  );
}
