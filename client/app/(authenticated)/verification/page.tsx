"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { Role } from "@affilhomes/shared/types";
import {
  errorText,
  requestAgentVerification,
} from "@affilhomes/shared/supabase/admin";
import {
  fetchMyAppeals,
  fetchMyIdentityDocuments,
  fetchMySuspension,
  fetchMyVerificationFeedback,
  submitAppeal,
  uploadIdentityDocument,
  type IdDocType,
  type MyAppeal,
  type MyIdentityDocument,
  type VerificationFeedback,
} from "@affilhomes/shared/supabase";
import { Button } from "@affilhomes/shared/ui/Button";
import { Callout } from "@affilhomes/shared/ui/Callout";
import {
  AGENT_STATUS,
  IDENTITY_STATUS_LABEL,
  type AppealType,
  type Tone,
  AppealSection,
  Badge,
  ContactVerification,
  IdSection,
  NoteFromTeam,
  PrereqNotice,
  VerificationSkeleton,
  deriveIdentityStatus,
} from "@/components/verification";
import { Card } from "@/components/cards/Card";

export default function VerificationPage() {
  const { user, isLoading, refreshUser } = useAuth();
  const [docs, setDocs] = useState<MyIdentityDocument[] | null>(null);
  const [feedback, setFeedback] = useState<VerificationFeedback[]>([]);
  const [appeals, setAppeals] = useState<MyAppeal[]>([]);
  const [suspension, setSuspension] = useState<{
    subjectType: string;
    subjectId: string;
    reason: string;
  } | null>(null);
  const [docType, setDocType] = useState<IdDocType>("nin");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([
      fetchMyIdentityDocuments(),
      fetchMyVerificationFeedback().catch(() => []),
      fetchMyAppeals().catch(() => []),
      fetchMySuspension(),
    ])
      .then(([d, f, a, s]) => {
        if (cancelled) return;
        setDocs(d);
        setFeedback(f);
        setAppeals(a);
        setSuspension(s);
        setLoadError(null);
      })
      .catch(() => {
        if (!cancelled)
          setLoadError("We couldn't load your verification details.");
      });
    return () => {
      cancelled = true;
    };
  }, [user, tick]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  if (isLoading || (user && !docs && !loadError))
    return <VerificationSkeleton />;
  if (!user) return null;

  const reload = () => setTick((t) => t + 1);
  const isAgent = user.roles.includes(Role.Agent);
  const companyId =
    typeof user.companyId === "string" ? user.companyId : user.companyId?._id;
  const agentStatus = user.agentProfile?.verificationStatus ?? "unverified";
  const agentStatusInfo = AGENT_STATUS[agentStatus] ?? {
    label: agentStatus,
    tone: "neutral" as Tone,
  };
  const agentFeedback = feedback.find((f) => f.subjectType === "agent");
  const companyFeedback = feedback.find((f) => f.subjectType === "company");
  const docList = docs ?? [];

  // Identity verification state
  const identityStatus = deriveIdentityStatus(docList);
  const identityStatusInfo = IDENTITY_STATUS_LABEL[identityStatus];
  const hasApprovedId = docList.some((d) => d.status === "approved");
  // "usable" = shows in the list, and suppresses the upload form. Pending IDs
  // are usable for display, but NOT sufficient to request agent verification.
  const hasUsableId = docList.some(
    (d) => d.status === "pending" || d.status === "approved",
  );

  const hasOpenAppeal = (type: string, id: string) =>
    appeals.some(
      (a) =>
        a.subjectType === type && a.subjectId === id && a.status === "open",
    );

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setActionError(null);
    try {
      await uploadIdentityDocument(user._id, docType, file);
      setNotice("ID uploaded. Our team will review it.");
      reload();
    } catch (e) {
      setActionError(errorText(e, "Upload failed. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const requestReview = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await requestAgentVerification();
      await refreshUser();
      setNotice(
        "Verification requested. We'll let you know once it's reviewed.",
      );
    } catch (e) {
      setActionError(errorText(e, "Couldn't send your request."));
    } finally {
      setBusy(false);
    }
  };

  const appeal = async (type: AppealType, id: string, message: string) => {
    setBusy(true);
    setActionError(null);
    try {
      await submitAppeal(type, id, message);
      setNotice("Appeal sent. You'll see the reply here.");
      reload();
    } catch (e) {
      setActionError(errorText(e, "Couldn't send your appeal."));
    } finally {
      setBusy(false);
    }
  };

  const showPrereq =
    agentStatus !== "pending" && agentStatus !== "verified" && !hasApprovedId;

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Verification</h1>
        <p className="text-sm text-muted">
          Verified accounts can submit listings for review. Verification happens
          in two stages: first we confirm{" "}
          <span className="font-medium text-foreground">who you are</span>{" "}
          (government ID), then we confirm{" "}
          <span className="font-medium text-foreground">
            you can list properties
          </span>{" "}
          (agent verification).
        </p>
      </header>

      {suspension && (
        <Card tone="danger" title="Your account is suspended">
          <p className="text-sm text-muted">Reason: {suspension.reason}</p>
          <AppealSection
            open={hasOpenAppeal("suspension", suspension.subjectId)}
            busy={busy}
            label="Suspension"
            onSubmit={(msg) => appeal("suspension", suspension.subjectId, msg)}
          />
        </Card>
      )}

      {isAgent && (
        <>
          {/* Step 1 — identity */}
          <Card
            title="Identity verification"
            badge={
              <Badge tone={identityStatusInfo.tone}>
                {identityStatusInfo.label}
              </Badge>
            }
          >
            <p className="text-sm text-muted">
              Confirms who you are. Upload a government-issued ID such as a NIN,
              passport, or driver&apos;s license. Only our team can see it.
            </p>

            {identityStatus === "verified" && (
              <p className="text-sm text-emerald-700 dark:text-emerald-400">
                Your government ID is approved. You can proceed to agent
                verification.
              </p>
            )}

            <IdSection
              docs={docList}
              hasUsableId={hasUsableId}
              docType={docType}
              onDocTypeChange={setDocType}
              onUpload={upload}
              busy={busy}
            />
          </Card>

          {/* Step 2 — agent */}
          <Card
            title="Agent verification"
            badge={
              <Badge tone={agentStatusInfo.tone}>{agentStatusInfo.label}</Badge>
            }
          >
            <p className="text-sm text-muted">
              Confirms you&apos;re approved to act as an agent on AffilHomes and
              submit property listings. Requires an approved government ID from
              step 1.
            </p>

            {agentFeedback?.note && agentStatus !== "verified" && (
              <NoteFromTeam note={agentFeedback.note} />
            )}

            {agentStatus === "pending" && (
              <p className="text-sm text-muted">
                Thanks for submitting. Review usually takes a few business days.
              </p>
            )}

            {agentStatus === "verified" && (
              <p className="text-sm text-muted">
                You&apos;re verified as an agent. You can now submit listings.
              </p>
            )}

            {showPrereq && <PrereqNotice identityStatus={identityStatus} />}

            {!suspension &&
              (agentStatus === "unverified" || agentStatus === "rejected") && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    disabled={!hasApprovedId || busy}
                    isLoading={busy}
                    onClick={requestReview}
                  >
                    Request agent verification
                  </Button>
                  {!hasApprovedId && (
                    <span className="text-xs text-muted">
                      {identityStatus === "pending"
                        ? "Your ID is under review — you can request once it's approved."
                        : identityStatus === "rejected"
                          ? "Re-upload a valid ID to continue."
                          : "Get your government ID approved first."}
                    </span>
                  )}
                </div>
              )}

            {agentStatus === "rejected" && (
              <AppealSection
                open={hasOpenAppeal("verification", user._id)}
                busy={busy}
                label="Agent verification decision"
                onSubmit={(msg) => appeal("verification", user._id, msg)}
              />
            )}
          </Card>

          <ContactVerification user={user} refreshUser={refreshUser} />
        </>
      )}

      {companyId && (
        <Card title="Company verification">
          <p className="text-sm text-muted">
            We check your CAC certificate. You can follow the status on your{" "}
            <Link
              href="/company/dashboard"
              className="text-primary hover:underline"
            >
              company dashboard
            </Link>
            .
          </p>
          {companyFeedback?.note && (
            <NoteFromTeam note={companyFeedback.note} />
          )}
          {companyFeedback?.decision === "reject" && (
            <AppealSection
              open={hasOpenAppeal("verification", companyId)}
              busy={busy}
              label="Company verification decision"
              onSubmit={(msg) => appeal("verification", companyId, msg)}
            />
          )}
        </Card>
      )}

      {!isAgent && !companyId && (
        <Card title="Get verified">
          <p className="text-sm text-muted">
            Become an agent or register a company to get verified.
          </p>
          <div>
            <Button size="sm" href="/onboarding/become-an-agent">
              Get started
            </Button>
          </div>
        </Card>
      )}

      <Callout
        open={!!notice}
        onClose={() => setNotice(null)}
        variant="success"
        position="bottom-left"
        title="Done"
        icon={null}
      >
        {notice}
      </Callout>

      <Callout
        open={!!actionError}
        onClose={() => setActionError(null)}
        variant="danger"
        position="bottom-left"
        title="Something went wrong"
      >
        {actionError}
      </Callout>

      <Callout
        open={!!loadError}
        onClose={() => setLoadError(null)}
        variant="danger"
        position="bottom-right"
        title="Couldn't load verification status"
        actions={
          <Button size="sm" variant="outline" onClick={reload}>
            Try again
          </Button>
        }
      >
        {loadError}
      </Callout>
    </div>
  );
}
