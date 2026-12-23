
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createSupportTicket } from "@affilhomes/shared/supabase";

import {
  FaWhatsapp,
  FaEnvelope,
  FaPhoneAlt,
  FaRegPaperPlane,
} from "react-icons/fa";

import {
  FiUser,
  FiMail,
  FiHelpCircle,
  FiSearch,
  FiFileText,
  FiMonitor,
  FiHome,
  FiShield,
  FiMessageSquare,
} from "react-icons/fi";

import { Field } from "@affilhomes/shared/ui/Field";
import { Textarea } from "@affilhomes/shared/ui/Textarea";

import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@affilhomes/shared/ui/Accordion";

import { Button } from "@affilhomes/shared/ui/Button";
import Image from "next/image";
import { cn } from "@/lib/utils";

// -----------------------------------------------------------------------------
// Contact information
// -----------------------------------------------------------------------------

const CONTACT = {
  phone: "0707 766 555 7391",
  internationalPhone: "+2347077665557391",
  whatsapp: "https://wa.me/2347077665557391",
  email: "affilhomesltd@gmail.com",
  address: "8a, Dar-Es-Salam, Wuse 2, Abuja",
};

// -----------------------------------------------------------------------------
// Contact channels
// -----------------------------------------------------------------------------

const contactChannels = [
  {
    label: "WhatsApp",
    href: CONTACT.whatsapp,
    icon: FaWhatsapp,
    color: "bg-emerald-500 hover:bg-emerald-600 text-white",
    external: true,
  },
  {
    label: "Email Us",
    href: `mailto:${CONTACT.email}`,
    icon: FaEnvelope,
    color: "bg-blue-600 hover:bg-blue-700 text-white",
    external: false,
  },
  {
    label: "Call Us",
    href: `tel:${CONTACT.internationalPhone}`,
    icon: FaPhoneAlt,
    color: "bg-muted/30 text-muted hover:bg-muted/50",
    external: false,
  },
];

// -----------------------------------------------------------------------------
// Support categories
// -----------------------------------------------------------------------------

const supportServices = [
  {
    title: "Property Search Assistance",
    description:
      "Need help finding a property? Our support team can guide you on how to navigate the marketplace and explore available property listings.",
    icon: FiSearch,
  },
  {
    title: "Transaction Follow-Up",
    description:
      "Having difficulties tracking your property transaction? We can assist you with accessing your saved transaction records and understanding the follow-up process.",
    icon: FiFileText,
  },
  {
    title: "Account and Technical Support",
    description:
      "Experiencing difficulties accessing your account, using marketplace features or navigating the platform? Contact us for assistance.",
    icon: FiMonitor,
  },
  {
    title: "Property Listing and Agent Support",
    description:
      "Are you a real estate agent, property owner or developer? Contact us for assistance with property listings, onboarding and marketplace participation.",
    icon: FiHome,
  },
  {
    title: "Legal Guidance Enquiries",
    description:
      "Need clarification about property documentation, agreements or transaction procedures? We can direct you to the appropriate legal guidance and support available through our platform.",
    icon: FiShield,
  },
  {
    title: "Complaints and Feedback",
    description:
      "We value your feedback. If you experience an issue with a listing, agent, property transaction or our services, please report it to our support team for review.",
    icon: FiMessageSquare,
  },
];

// -----------------------------------------------------------------------------
// Frequently asked questions
// -----------------------------------------------------------------------------

const faqs = [
  {
    question: "How do I list a property?",
    answer:
      "Once you're logged in as an Agent (realtor/landlord), click 'List a Property' from your dashboard, fill in the property details, upload images, and publish. Your listing will appear after verification.",
  },
  {
    question: "What is a Boost and how does it work?",
    answer:
      "Boosting moves your standard listing closer to the featured tier. It costs ₦1,000 per property per 30 days. You can boost any active listing from the 'My Listings' page.",
  },
  {
    question: "How do I verify my agent profile?",
    answer:
      "Go to your Profile → Verification tab. Upload the required documents (profile picture, government ID, professional certificate, utility bill). Our team reviews within 2–3 business days.",
  },
  {
    question: "Can I switch between Viewer, Agent, and Company roles?",
    answer:
      "Yes – you can switch between any roles you've onboarded. Viewer is default, Agent requires agent package, Company requires partnership package. Company role is locked and cannot be combined with others.",
  },
  {
    question: "How do I register a Company?",
    answer:
      "From the User Menu in navbar, choose 'Register Company'. You'll need to provide CAC certificate, company logo, proof of address, and contact details. After verification, you get a featured tier and team management.",
  },
  {
    question: "What is the difference between featured and standard tier?",
    answer:
      "Featured tier (Company listings) appear at the top of search results. Standard tier (Agent listings) appear below, but can be boosted to get closer to featured placement.",
  },
];

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export default function SupportClient() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateEmail = (email: string) => {
    const regex = /^[^\s@]+@([^\s@.,]+\.)+[^\s@.,]{2,}$/;
    return regex.test(email);
  };

  const handleInputChange = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));

    if (errors[key]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};

    if (!form.name.trim()) {
      newErrors.name = "Please provide your full name.";
    }

    if (!form.email.trim()) {
      newErrors.email = "A valid contact email address is required.";
    } else if (!validateEmail(form.email)) {
      newErrors.email =
        "Please enter a valid email address (e.g., name@example.com).";
    }

    if (!form.message.trim()) {
      newErrors.message = "Please write a brief description of the issue.";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    try {
      await createSupportTicket(form);

      alert(
        "Support request sent successfully! Our team will respond shortly.",
      );

      setForm({
        name: "",
        email: "",
        subject: "",
        message: "",
      });
    } catch {
      alert("Something went wrong. Please try again later.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Prefill the subject when coming from a "Contact support" link.
  useEffect(() => {
    const subject = new URLSearchParams(window.location.search).get("subject");

    if (!subject) return;

    setForm((prev) =>
      prev.subject ? prev : { ...prev, subject: subject.slice(0, 200) },
    );
  }, []);

  return (
    <div className="bg-background text-foreground">
      {/* ------------------------------------------------------------------ */}
      {/* Hero */}
      {/* ------------------------------------------------------------------ */}

      <section className="relative overflow-hidden border-b border-border bg-linear-to-b from-muted/30 to-background py-12 lg:py-16">
        <div className="mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7 xl:col-span-6">
              <p className="text-sm font-semibold uppercase tracking-widest text-primary">
                Affilhomes Customer Support
              </p>

              <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                How Can We Help You?
              </h1>

              <p className="max-w-xl text-lg leading-relaxed text-muted">
                At Affilhomes, we believe that excellent customer service is an
                essential part of a trustworthy real estate experience.
              </p>

              <p className="max-w-xl leading-relaxed text-muted">
                Our customer support team is committed to helping you navigate
                our marketplace, find property opportunities and keep track of
                your transactions. We are here to make your experience easier,
                clearer and more convenient.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  href="#message-section"
                  className="rounded-lg px-6 py-3 text-sm font-semibold"
                >
                  Send us a Message
                </Button>

                {contactChannels.map((channel) => {
                  const ChannelIcon = channel.icon;

                  return (
                    <a
                      key={channel.label}
                      href={channel.href}
                      target={channel.external ? "_blank" : undefined}
                      rel={
                        channel.external
                          ? "noopener noreferrer"
                          : undefined
                      }
                      className={cn(
                        "inline-flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium transition-colors",
                        channel.color,
                      )}
                      title={channel.label}
                    >
                      <ChannelIcon size={16} />
                      <span>{channel.label}</span>
                    </a>
                  );
                })}
              </div>
            </div>

            <div className="hidden lg:col-span-5 lg:block xl:col-span-6">
              <div className="relative min-h-120 w-full">
                <Image
                  src="/illustrations/support_illustration.png"
                  className="object-contain"
                  alt="Affilhomes customer support illustration"
                  fill
                  sizes="(max-width: 1024px) 90vw, 60vw"
                  priority
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Support categories */}
      {/* ------------------------------------------------------------------ */}

      <section className="border-b border-border">
        <div className="container mx-auto px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-3">
            <p className="text-sm font-semibold uppercase tracking-widest text-primary">
              Support Services
            </p>

            <h2 className="text-2xl font-bold text-foreground sm:text-3xl">
              What Can We Help You With?
            </h2>

            <p className="leading-7 text-muted">
              Whatever stage of your real estate journey you're at, we're here
              to help you get the assistance you need.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {supportServices.map((service, index) => {
              const ServiceIcon = service.icon;

              return (
                <article
                  key={service.title}
                  className="rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
                >
                  <div className="mb-5 flex items-center justify-between">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <ServiceIcon size={21} />
                    </span>

                    <span className="text-sm font-semibold tabular-nums text-muted/60">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <h3 className="mb-3 text-lg font-semibold text-foreground">
                    {service.title}
                  </h3>

                  <p className="text-sm leading-7 text-muted">
                    {service.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Contact form and contact information */}
      {/* ------------------------------------------------------------------ */}

      <main className="container mx-auto px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-2xl space-y-3">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">
            Get in Touch
          </p>

          <h2 className="text-2xl font-bold text-foreground sm:text-3xl">
            We're Ready to Listen
          </h2>

          <p className="leading-7 text-muted">
            Tell us what you need help with. You can submit a support ticket or
            contact our team directly through any of the channels below.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Support ticket form */}

          <section
            id="message-section"
            className="scroll-mt-24 lg:col-span-7"
          >
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
              <div className="mb-6 space-y-2">
                <h2 className="text-xl font-bold text-foreground">
                  Open a Support Ticket
                </h2>

                <p className="text-sm leading-6 text-muted">
                  Fill in the details below and our team will respond through
                  your email address.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <Field
                  label="Full Name"
                  name="name"
                  type="text"
                  placeholder="John Doe"
                  icon={FiUser}
                  value={form.name}
                  onChange={(e) => handleInputChange("name", e.target.value)}
                  error={errors.name}
                  required
                />

                <Field
                  label="Email Address"
                  name="email"
                  type="email"
                  placeholder="john@example.com"
                  icon={FiMail}
                  value={form.email}
                  onChange={(e) => handleInputChange("email", e.target.value)}
                  error={errors.email}
                  required
                />

                <Field
                  label="Subject (Optional)"
                  name="subject"
                  type="text"
                  placeholder="e.g., Profile Verification Delay"
                  value={form.subject}
                  onChange={(e) =>
                    handleInputChange("subject", e.target.value)
                  }
                />

                <Textarea
                  label="How can we help you?"
                  name="message"
                  placeholder="Provide as much background detail here as possible..."
                  value={form.message}
                  onChange={(val) => handleInputChange("message", val)}
                  error={errors.message}
                  maxLength={1000}
                  required
                />

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full gap-2"
                  leftIcon={
                    <FaRegPaperPlane
                      size={14}
                      className={cn(isSubmitting && "animate-pulse")}
                    />
                  }
                >
                  {isSubmitting ? "Submitting Request..." : "Submit Ticket"}
                </Button>
              </form>

              <p className="mt-5 text-xs leading-6 text-muted">
                By submitting this form, you agree that Affilhomes may use the
                information you provide to respond to your support request.
                See our{" "}
                <a
                  href="/privacy"
                  className="font-medium text-primary hover:underline"
                >
                  Privacy Policy
                </a>
                .
              </p>
            </div>
          </section>

          {/* Contact information */}

          <aside className="space-y-6 lg:col-span-5">
            <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
              <h2 className="text-xl font-bold text-foreground">
                Contact Our Team
              </h2>

              <p className="mt-2 text-sm leading-7 text-muted">
                Prefer speaking with someone directly? Reach us through any
                of the following channels.
              </p>

              <div className="mt-7 space-y-5">
                <a
                  href={CONTACT.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-4"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
                    <FaWhatsapp size={20} />
                  </span>

                  <span className="min-w-0">
                    <span className="block text-sm text-muted">WhatsApp</span>
                    <span className="block font-semibold text-foreground transition-colors group-hover:text-primary">
                      {CONTACT.phone}
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      Chat with our support team
                    </span>
                  </span>
                </a>

                <a
                  href={`mailto:${CONTACT.email}`}
                  className="group flex items-start gap-4"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600">
                    <FaEnvelope size={19} />
                  </span>

                  <span className="min-w-0">
                    <span className="block text-sm text-muted">Email</span>
                    <span className="block break-all font-semibold text-foreground transition-colors group-hover:text-primary">
                      {CONTACT.email}
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      Send us your enquiry
                    </span>
                  </span>
                </a>

                <a
                  href={`tel:${CONTACT.internationalPhone}`}
                  className="group flex items-start gap-4"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <FaPhoneAlt size={18} />
                  </span>

                  <span className="min-w-0">
                    <span className="block text-sm text-muted">Phone</span>
                    <span className="block font-semibold text-foreground transition-colors group-hover:text-primary">
                      {CONTACT.phone}
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      Call our support team
                    </span>
                  </span>
                </a>
              </div>

              <div className="mt-7 border-t border-border pt-6">
                <p className="text-sm font-semibold text-foreground">
                  Office Address
                </p>

                <p className="mt-2 text-sm leading-7 text-muted">
                  {CONTACT.address}
                </p>
              </div>
            </section>

 <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
              <h3 className="text-lg font-bold text-foreground">
                Before You Contact Us
              </h3>

              <p className="mt-2 text-sm leading-7 text-muted">
                To help us understand your concern and provide appropriate
                assistance, kindly provide:
              </p>

              <ul className="mt-4 space-y-3 text-sm text-muted">
                {[
                  "Your full name.",
                  "Your registered phone number or email.",
                  "Your transaction reference, where applicable.",
                  "A brief explanation of the issue.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span className="leading-6">{item}</span>
                  </li>
                ))}
              </ul>
            </section>

  <div className="rounded-2xl bg-primary/5 p-6">
              <p className="text-sm leading-7 text-muted">
                <strong className="text-foreground">
                  Our Commitment:
                </strong>{" "}
                Every enquiry matters. We are committed to treating customers
                with professionalism, respect and transparency.
              </p>
            </div>
          </aside>
        </div>
      </main>

 <section className="border-t border-border bg-card/40">
        <div className="container mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-8 space-y-3">
            <p className="text-sm font-semibold uppercase tracking-widest text-primary">
              Need More Information?
            </p>

            <h2 className="flex items-center gap-3 text-2xl font-bold text-foreground sm:text-3xl">
              <FiHelpCircle className="shrink-0 text-primary" size={26} />
              Frequently Asked Questions
            </h2>

            <p className="text-sm leading-7 text-muted">
              Review answers to common questions about using Verified
              Properties before contacting our support team.
            </p>
          </div>

          <Accordion>
            {faqs.map((item, index) => (
              <AccordionItem key={index} value={`faq-item-${index}`}>
                <AccordionTrigger>{item.question}</AccordionTrigger>

                <AccordionContent>
                  <p className="text-sm leading-7 text-muted">
                    {item.answer}
                  </p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>


<div className="mt-10 flex flex-col items-start justify-between gap-5 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:p-8">
            <div>
              <h3 className="text-lg font-bold text-foreground">
                Still need help?
              </h3>

              <p className="mt-1 text-sm leading-6 text-muted">
                Our support team is ready to assist you.
              </p>
            </div>

            <a
              href={CONTACT.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-emerald-500 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-600"
            >
              <FaWhatsapp size={17} />
              Chat on WhatsApp
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}