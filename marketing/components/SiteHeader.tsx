"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import { FiChevronDown, FiArrowUpRight, FiMenu, FiX } from "react-icons/fi";
import { clientPropertiesUrl } from "@/lib/urls";
import { CONSULTANT_REQUESTS_LIVE } from "@/lib/features";
import { Brandmark } from "./common/BrandMark";
import { Button } from "@affilhomes/shared/ui";
import { AccountLink } from "./AccountLink";

type NavItem = {
  href: string;
  label: string;
  description?: string;
};

const COMPANY_LINKS: NavItem[] = [
  {
    href: "/about",
    label: "About us",
    description: "The company and its approach",
  },
  {
    href: "/credentials",
    label: "Credentials",
    description: "Registration and company details",
  },
  { href: "/contact", label: "Contact", description: "Speak with our team" },
];

const SERVICE_LINKS: NavItem[] = [
  {
    href: "/services",
    label: "Our services",
    description: "How we support property decisions",
  },
  ...(CONSULTANT_REQUESTS_LIVE
    ? [
        {
          href: "/legal-consultants",
          label: "Legal consultants",
          description: "Legal support for property transactions",
        },
      ]
    : []),
];

// Shared motion settings. With reduced motion on, everything still changes state, but nothing moves.
function useMotionSettings() {
  const reduce = useReducedMotion() ?? false;
  return {
    reduce,
    fast: reduce ? 0 : 0.18,
    slide: reduce ? {} : { y: -8 },
    listStagger: reduce ? 0 : 0.035,
  };
}

const itemVariants = (reduce: boolean): Variants => ({
  hidden: reduce ? { opacity: 0 } : { opacity: 0, x: -6 },
  visible: { opacity: 1, x: 0 },
});

function Dropdown({
  id,
  label,
  items,
  open,
  onToggle,
  onNavigate,
}: {
  id: string;
  label: string;
  items: NavItem[];
  open: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const { reduce, fast, slide, listStagger } = useMotionSettings();

  const panel: Variants = {
    hidden: { opacity: 0, ...slide },
    visible: { opacity: 1, y: 0 },
    exit: { opacity: 0, ...slide },
  };

  const list: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: listStagger,
        delayChildren: reduce ? 0 : 0.04,
      },
    },
  };

  return (
    <div className="relative">
      <button
        type="button"
        id={`${id}-trigger`}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={onToggle}
        className="inline-flex items-center gap-1.5 py-3 text-sm font-medium text-neutral-700 transition-colors hover:text-primary dark:text-neutral-300"
      >
        {label}
        <motion.span
          aria-hidden="true"
          className="inline-flex"
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: fast || 0.01 }}
        >
          <FiChevronDown className="h-4 w-4" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={`${id}-panel`}
            aria-labelledby={`${id}-trigger`}
            variants={panel}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={{ duration: fast || 0.01, ease: "easeOut" }}
            className="absolute left-0 top-full z-50 w-72 rounded-lg border border-border bg-background p-2 shadow-lg"
          >
            <motion.div variants={list} initial="hidden" animate="visible">
              {items.map((item) => (
                <motion.div key={item.href} variants={itemVariants(reduce)}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className="block rounded-md px-3 py-2.5 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <span className="block text-sm font-semibold text-foreground">
                      {item.label}
                    </span>
                    {item.description && (
                      <span className="mt-0.5 block text-xs text-muted">
                        {item.description}
                      </span>
                    )}
                  </Link>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function SiteHeader() {
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { reduce, fast, listStagger } = useMotionSettings();

  const headerRef = useRef<HTMLElement>(null);
  const desktopNavRef = useRef<HTMLElement>(null);

  // Close menus on outside clicks, outside focus, or Escape.
  useEffect(() => {
    function closeIfOutside(target: Node) {
      if (desktopNavRef.current && !desktopNavRef.current.contains(target)) {
        setOpenDropdown(null);
      }
      if (headerRef.current && !headerRef.current.contains(target)) {
        setMobileOpen(false);
      }
    }

    function handlePointerDown(event: PointerEvent) {
      closeIfOutside(event.target as Node);
    }

    function handleFocus(event: FocusEvent) {
      closeIfOutside(event.target as Node);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setMobileOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("focusin", handleFocus);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("focusin", handleFocus);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Stop the page scrolling behind the open mobile menu.
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  function closeNavigation() {
    setOpenDropdown(null);
    setMobileOpen(false);
  }

  const menuVariants: Variants = {
    closed: { opacity: 0, height: 0 },
    open: { opacity: 1, height: "auto" },
  };

  const mobileItem = itemVariants(reduce);
  const mobileList: Variants = {
    closed: {},
    open: {
      transition: {
        staggerChildren: listStagger,
        delayChildren: reduce ? 0 : 0.08,
      },
    },
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-border bg-background"
    >
      <div className="mx-auto flex h-19 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8 lg:px-10">
        <Brandmark
          href="/"
          aria-label="Verified Properties homepage"
          logoOnly
        />

        <nav
          ref={desktopNavRef}
          aria-label="Main navigation"
          className="hidden items-center gap-8 lg:flex"
        >
          <Dropdown
            id="services"
            label="Services"
            items={SERVICE_LINKS}
            open={openDropdown === "services"}
            onToggle={() =>
              setOpenDropdown((current) =>
                current === "services" ? null : "services",
              )
            }
            onNavigate={closeNavigation}
          />

          <Dropdown
            id="company"
            label="Company"
            items={COMPANY_LINKS}
            open={openDropdown === "company"}
            onToggle={() =>
              setOpenDropdown((current) =>
                current === "company" ? null : "company",
              )
            }
            onNavigate={closeNavigation}
          />

          <Link
            href="/privacy"
            className="text-sm font-medium text-neutral-700 hover:text-primary dark:text-neutral-300"
          >
            Privacy
          </Link>
          <Link
            href="/terms"
            className="text-sm font-medium text-neutral-700 hover:text-primary dark:text-neutral-300"
          >
            Terms
          </Link>
        </nav>

        <div className="hidden items-center gap-6 lg:flex">
          <AccountLink />
          <a
            target="_blank"
            rel="noopener noreferrer"
            href={clientPropertiesUrl()}
            className="whitespace-nowrap inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            View properties <FiArrowUpRight aria-hidden="true" />
          </a>
        </div>

        <button
          type="button"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMobileOpen((value) => !value)}
          className="flex h-10 w-10 items-center justify-center rounded-md border border-border text-foreground lg:hidden"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={mobileOpen ? "close" : "open"}
              className="flex"
              initial={{ opacity: 0, rotate: reduce ? 0 : -90 }}
              animate={{ opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, rotate: reduce ? 0 : 90 }}
              transition={{ duration: fast || 0.01 }}
            >
              {mobileOpen ? <FiX size={20} /> : <FiMenu size={20} />}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>

      <AnimatePresence initial={false}>
        {mobileOpen && (
          <motion.nav
            id="mobile-navigation"
            aria-label="Mobile navigation"
            variants={menuVariants}
            initial="closed"
            animate="open"
            exit="closed"
            transition={{ duration: fast || 0.01, ease: "easeOut" }}
            className="overflow-hidden border-t border-border bg-background lg:hidden"
          >
            <motion.div
              variants={mobileList}
              initial="closed"
              animate="open"
              className="max-h-[calc(100dvh-76px)] overflow-y-auto px-5 py-4"
            >
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                Services
              </p>
              {SERVICE_LINKS.map((item) => (
                <motion.div key={item.href} variants={mobileItem}>
                  <Link
                    href={item.href}
                    onClick={closeNavigation}
                    className="block rounded-md px-3 py-2.5 text-sm text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    {item.label}
                  </Link>
                </motion.div>
              ))}

              <div className="my-3 border-t border-border" />

              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                Company
              </p>
              {COMPANY_LINKS.map((item) => (
                <motion.div key={item.href} variants={mobileItem}>
                  <Link
                    href={item.href}
                    onClick={closeNavigation}
                    className="block rounded-md px-3 py-2.5 text-sm text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    {item.label}
                  </Link>
                </motion.div>
              ))}

              <div className="my-3 border-t border-border" />

              <motion.div variants={mobileItem}>
                <Link
                  href="/privacy"
                  onClick={closeNavigation}
                  className="block rounded-md px-3 py-2.5 text-sm text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Privacy policy
                </Link>
              </motion.div>
              <motion.div variants={mobileItem}>
                <Link
                  href="/terms"
                  onClick={closeNavigation}
                  className="block rounded-md px-3 py-2.5 text-sm text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Terms of service
                </Link>
              </motion.div>
              <motion.div variants={mobileItem}>
                <AccountLink variant="mobile" onNavigate={closeNavigation} />
              </motion.div>
              <motion.div variants={mobileItem} className="mt-3">
                <Button
                  href={clientPropertiesUrl()}
                  onClick={closeNavigation}
                  fullWidth
                >
                  View properties <FiArrowUpRight aria-hidden="true" />
                </Button>
              </motion.div>
            </motion.div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
