"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { z } from "zod";
import { motion } from "framer-motion";
import { RiSendPlane2Line, RiCheckLine } from "react-icons/ri";
import { LuPhoneCall } from "react-icons/lu";

import { useAuth } from "@/contexts/AuthContext";
import {
  createEnquiry,
  findActiveEnquiry,
} from "@affilhomes/shared/supabase/enquiries";
import { normalizeNigerianPhone } from "@/utils";
import { AiCallCard } from "../enquiries/AiCallCard";

interface ContactFormProps {
  propertyId: string;
  propertyTitle: string;
  /** Listing owner; owners can't enquire on their own listing. */
  ownerId?: string;
  /** Company that owns the listing, if any. Members of that company can't enquire. */
  listingCompanyId?: string;
}

const enquirySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Please enter your name")
    .max(100, "Name is too long"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{7,20}$/, "Please enter a valid phone number"),
  message: z
    .string()
    .trim()
    .min(1, "Please enter a message")
    .max(2000, "Message is too long"),
});

type ContactState =
  | "own-listing"
  | "unverified-email"
  | "needs-phone"
  | "call-ready";

function getContactState(args: {
  isOwnListing: boolean;
  emailVerified: boolean;
  phoneVerifiedAsEntered: boolean;
}): ContactState {
  if (args.isOwnListing) return "own-listing";
  if (!args.emailVerified) return "unverified-email";
  if (!args.phoneVerifiedAsEntered) return "needs-phone";
  return "call-ready";
}

const PRE_SEND_SUBTITLE: Record<ContactState, string> = {
  "own-listing": "This is your listing, so you can't enquire about it.",
  "unverified-email": "Verify your email to send an enquiry.",
  "needs-phone":
    "Send your message now. Verify your phone to also get a call from our virtual assistant.",
  "call-ready":
    "After you send, our virtual assistant will call the number you entered to answer questions about this property.",
};

const SENT_CALLED =
  "Our virtual assistant is calling the number you gave. If you miss the call, you can talk to the assistant below.";

const SENT_NOT_CALLED =
  "The agent has your message and will reply in your enquiries.";

const SENT_VERIFY_PHONE =
  "Verify your phone to get a call from our virtual assistant next time.";

export default function ContactForm({
  propertyId,
  propertyTitle,
  ownerId,
  listingCompanyId,
}: ContactFormProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const [sent, setSent] = useState(false);
  const [sentWithCall, setSentWithCall] = useState(false);
  const [sentNeedsPhone, setSentNeedsPhone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enquiryId, setEnquiryId] = useState<string | null>(null);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const [touched, setTouched] = useState({ name: false, phone: false });
  const [form, setForm] = useState<{
    name: string | null;
    phone: string | null;
    message: string;
  }>({
    // null = not edited yet, so the signed-in user's profile is used.
    name: null,
    phone: null,
    message: `Hi, I'm interested in "${propertyTitle}". Please contact me.`,
  });

  const checkKey = user?._id ? `${user._id}:${propertyId}` : null;
  const checking = isLoading || (!!checkKey && checkedFor !== checkKey);

  useEffect(() => {
    if (!checkKey || !user?._id) return;
    let cancelled = false;

    findActiveEnquiry(propertyId, user._id)
      .then((id) => {
        if (!cancelled) setEnquiryId(id);
      })
      .catch(() => {}) // if the check fails, fall back to showing the form
      .finally(() => {
        if (!cancelled) setCheckedFor(checkKey);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkKey]);

  useEffect(() => {
    if (isLoading || !user) return;

    setForm((prev) => ({
      ...prev,
      name: touched.name ? prev.name : (user.name ?? prev.name),
      phone: touched.phone ? prev.phone : (user.phone ?? prev.phone),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isLoading]);

  const values = {
    name: form.name ?? user?.name ?? "",
    phone: form.phone ?? user?.phone ?? "",
    message: form.message,
  };

  const emailVerified = !!user?.isEmailVerified;
  const normalizedEntered = normalizeNigerianPhone(values.phone);
  const phoneVerifiedAsEntered =
    !!user?.isPhoneVerified &&
    normalizedEntered !== null &&
    normalizedEntered === normalizeNigerianPhone(user.phone);

  const isOwnListing =
    !!user &&
    (user._id === ownerId ||
      (!!listingCompanyId && user.companyId?._id === listingCompanyId));

  const contactState = getContactState({
    isOwnListing,
    emailVerified,
    phoneVerifiedAsEntered,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      router.push(`/login?callbackUrl=${encodeURIComponent(pathname)}`);
      return;
    }

    if (!emailVerified) {
      setError("Please verify your email before sending an enquiry.");
      return;
    }

    const parsed = enquirySchema.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the form");
      return;
    }

    setSubmitting(true);
    try {
      const { id, callQueued } = await createEnquiry({
        propertyId,
        ...parsed.data,
      });
      setEnquiryId(id);
      setSentWithCall(callQueued);
      setSentNeedsPhone(!phoneVerifiedAsEntered);
      setSent(true);
    } catch {
      setError("We couldn't send your enquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const subtitle =
    enquiryId && !sent
      ? "You already have an enquiry open for this property."
      : PRE_SEND_SUBTITLE[contactState];

  return (
    <motion.div
      className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.25 }}
    >
      <div className="p-5">
        <div className="mb-4">
          <p className="text-sm font-bold text-foreground">Send Enquiry</p>
          <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
            <LuPhoneCall className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>{subtitle}</span>
          </p>
        </div>

        {contactState === "own-listing" ? (
          <p className="text-sm text-muted">
            This is your listing, so you can't enquire about it.
          </p>
        ) : checking ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-4 w-2/3 animate-pulse rounded bg-muted/30" />
            <div className="h-10 w-full animate-pulse rounded-xl bg-muted/30" />
          </div>
        ) : sent ? (
          <div className="space-y-3 text-sm">
            <p className="flex items-center gap-2 font-semibold text-foreground">
              <RiCheckLine className="h-4 w-4 text-success" /> Enquiry sent
            </p>
            <p className="text-muted">
              {sentWithCall ? SENT_CALLED : SENT_NOT_CALLED}
              {!sentWithCall && sentNeedsPhone && (
                <>
                  {" "}
                  {SENT_VERIFY_PHONE}
                </>
              )}
            </p>

            {sentWithCall && enquiryId && <AiCallCard enquiryId={enquiryId} />}

            {!sentWithCall && sentNeedsPhone && (
              <Link
                href="/verification"
                className="inline-block font-semibold text-primary hover:underline"
              >
                Verify my phone
              </Link>
            )}

            <Link
              href={enquiryId ? `/enquiries?enquiry=${enquiryId}` : "/enquiries"}
              className="inline-block font-semibold text-primary hover:underline"
            >
              View my enquiries
            </Link>
          </div>
        ) : enquiryId ? (
          <div className="space-y-3 text-sm">
            <p className="flex items-center gap-2 font-semibold text-foreground">
              <RiCheckLine className="h-4 w-4 text-success" /> You've already
              sent an enquiry
            </p>
            <p className="text-muted">
              The agent has your message. Pick up the conversation where you
              left off.
            </p>
            <AiCallCard enquiryId={enquiryId} />
            <Link
              href={`/enquiries?enquiry=${enquiryId}`}
              className="flex w-full items-center justify-center rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Continue enquiry
            </Link>
          </div>
        ) : !emailVerified && user ? (
          <div className="space-y-3 text-sm">
            <p className="text-muted">
              Your email needs to be verified before you can send an enquiry.
            </p>
            <Link
              href="/verification"
              className="inline-block font-semibold text-primary hover:underline"
            >
              Verify my email
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">
                Your Name
              </label>
              <input
                type="text"
                required
                value={values.name}
                onChange={(e) => {
                  setTouched((t) => ({ ...t, name: true }));
                  setForm({ ...form, name: e.target.value });
                }}
                placeholder="John Doe"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground transition-all placeholder:text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">
                Phone Number
              </label>
              <input
                type="tel"
                required
                value={values.phone}
                onChange={(e) => {
                  setTouched((t) => ({ ...t, phone: true }));
                  setForm({ ...form, phone: e.target.value });
                }}
                placeholder="+234 800 000 0000"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground transition-all placeholder:text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring"
              />
              {contactState === "needs-phone" && (
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  <Link
                    href="/verification"
                    className="font-semibold text-primary hover:underline"
                  >
                    Verify this number
                  </Link>{" "}
                  to get a call from our virtual assistant about this property.
                  Calls go to Nigerian numbers only.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">
                Message
              </label>
              <textarea
                rows={4}
                maxLength={2000}
                value={values.message}
                onChange={(e) => {
                  setTouched((t) => ({ ...t, message: true }));
                  setForm({ ...form, message: e.target.value });
                }}
                className="w-full resize-none rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground transition-all placeholder:text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <motion.button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:bg-primary/90 disabled:opacity-60"
              whileTap={{ scale: 0.98 }}
            >
              <RiSendPlane2Line size={16} />
              {submitting
                ? "Sending..."
                : user
                  ? "Send Message"
                  : "Sign in to send"}
            </motion.button>
          </form>
        )}
      </div>
    </motion.div>
  );
}