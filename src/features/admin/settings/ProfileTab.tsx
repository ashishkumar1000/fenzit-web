import { useRef, useState } from "react";
import { Link, useFetcher } from "react-router";
import { Building2, CalendarDays, Lock, Pencil } from "lucide-react";
import { StatusBadge } from "../components/Badge";
import { humanize } from "../status";
import { fmtDay, fmtPhone } from "../format";
import type { Slice } from "../slice";
import type { ProfileActionResult } from "./profileAction";
import type { BusinessTypeOption } from "./profileApi";
import type { ProfileView } from "./settingsLoaders";
import { ProfileBrandCard } from "./ProfileBrandCard";
import { ProfileCompanyCard } from "./ProfileCompanyCard";
import { ProfileDetailsCard } from "./ProfileDetailsCard";
import { focusOnMount } from "./focusOnMount";
import styles from "./ProfileTab.module.css";

/** The person's own page: identity, editable details, locked facts, work, and
 *  — for an owner — the organisation's brand and company details. */
export function ProfileTab({
  profile,
  businessTypes,
}: {
  profile: ProfileView;
  businessTypes: Slice<BusinessTypeOption[]>;
}) {
  const isOwner = profile.role === "company_admin" && profile.company !== null;
  const employment = profile.employment;

  return (
    <div className={styles.tab}>
      <Hero profile={profile} />

      <ProfileDetailsCard
        key={[
          profile.name ?? "",
          profile.email ?? "",
          employment?.dateOfBirth ?? "",
          employment?.fatherName ?? "",
          employment?.motherName ?? "",
          employment?.spouseName ?? "",
          employment?.designation ?? "",
          employment?.department ?? "",
        ].join("|")}
        profile={profile}
      />

      <AccountFacts profile={profile} />

      {isOwner && profile.company !== null ? (
        <>
          <p className={styles.dividerCaption}>Organisation</p>
          <ProfileBrandCard
            key={profile.company.logoUrl === null ? "no-logo" : "has-logo"}
            companyName={profile.company.name}
            logoUrl={profile.company.logoUrl}
          />
          <ProfileCompanyCard
            key={[
              profile.company.name,
              profile.company.address ?? "",
              profile.company.upiVpa ?? "",
              profile.company.gstin ?? "",
              profile.company.stateCode,
              profile.company.selectedTypes.map((type) => type.code).join(","),
            ].join("|")}
            company={profile.company}
            businessTypes={businessTypes}
          />
        </>
      ) : null}
    </div>
  );
}

function initialsOf(name: string | null): string {
  const parts = (name ?? "")
    .trim()
    .split(/\s+/)
    .filter((part) => part !== "");
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function Hero({ profile }: { profile: ProfileView }) {
  const fetcher = useFetcher<ProfileActionResult>();
  const inputRef = useRef<HTMLInputElement>(null);
  // Track the URL that failed, not a boolean: after a successful replace the
  // new URL renders even though the old one errored earlier.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const showImage = profile.avatarUrl !== null && brokenUrl !== profile.avatarUrl;
  const busy = fetcher.state !== "idle";
  const result = fetcher.data;
  const error =
    result?.kind === "profile" && result.state === "error" && result.section === "avatar"
      ? result.message
      : null;

  const pick = (file: File | undefined) => {
    if (file === undefined) return;
    const body = new FormData();
    body.set("intent", "profile-avatar");
    body.set("photo", file);
    void fetcher.submit(body, { method: "post", encType: "multipart/form-data" });
  };

  return (
    <section className={styles.hero} aria-labelledby="profile-name">
      <div className={styles.avatarWrap}>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg"
          className={styles.fileInput}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            pick(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
        <button
          type="button"
          className={styles.avatarButton}
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          aria-label={showImage ? "Change profile photo" : "Add profile photo"}
          aria-busy={busy ? true : undefined}
        >
          <span className={styles.avatar} aria-hidden="true">
            {showImage ? (
              <img
                src={profile.avatarUrl ?? ""}
                alt=""
                className={styles.avatarImage}
                onError={() => setBrokenUrl(profile.avatarUrl)}
              />
            ) : (
              <span className={styles.avatarBroken}>{initialsOf(profile.name)}</span>
            )}
            <span className={styles.avatarOverlay}>
              {busy ? (
                <span className={styles.overlayText}>Saving…</span>
              ) : (
                <>
                  <Pencil size={18} strokeWidth={1.75} />
                  <span className={styles.overlayText}>Change photo</span>
                </>
              )}
            </span>
            {!busy ? (
              <span className={styles.avatarBadge}>
                <Pencil size={12} strokeWidth={2} />
              </span>
            ) : null}
          </span>
        </button>
        <p className={styles.photoHelp}>PNG or JPG, up to 2 MB</p>
      </div>
      <div className={styles.heroText}>
        <h2 id="profile-name" className={styles.heroName}>
          {profile.name ?? "Your profile"}
        </h2>
        <span className={styles.heroMeta}>
          {profile.roleLabel}
          {profile.employeeCode !== null ? ` · ${profile.employeeCode}` : ""}
          {profile.status !== null ? <StatusBadge status={profile.status} /> : null}
        </span>
        {profile.company !== null ? (
          <span className={styles.heroCompany}>
            <Building2 size={14} strokeWidth={1.75} aria-hidden="true" />
            {profile.company.name}
          </span>
        ) : null}
        {error !== null ? (
          <p ref={focusOnMount} tabIndex={-1} className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className={styles.heroAside}>
        {profile.employment?.joinDate != null ? (
          <span className={styles.heroSince}>
            <CalendarDays size={14} strokeWidth={1.75} aria-hidden="true" />
            Member since {fmtDay(profile.employment.joinDate)}
          </span>
        ) : null}
        {profile.role === "company_admin" && profile.company !== null ? (
          <Link
            to={`/admin/company/employees/${profile.id}?tab=master`}
            className={styles.heroAction}
          >
            View employee record
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function AccountFacts({ profile }: { profile: ProfileView }) {
  const facts: Array<{ label: string; value: string; muted?: boolean }> = [
    {
      label: "Phone number",
      value: fmtPhone(profile.countryCode, profile.phoneNumber),
    },
    {
      label: "Employee code",
      value: profile.employeeCode ?? "Not added",
      muted: profile.employeeCode === null,
    },
    { label: "Role", value: profile.roleLabel },
    {
      label: "Status",
      value: profile.status === null ? "Not added" : humanize(profile.status),
      muted: profile.status === null,
    },
    {
      label: "Company",
      value: profile.company?.name ?? "Not added",
      muted: profile.company === null,
    },
  ];

  return (
    <section className={styles.card} aria-labelledby="profile-account-title">
      <div className={styles.cardHead}>
        <div className={styles.cardTitleRow}>
          <Lock size={16} strokeWidth={1.75} aria-hidden="true" />
          <h3 id="profile-account-title" className={styles.cardTitle}>
            Account details
          </h3>
        </div>
        {/* An owner IS the company admin, so the employee sentence would read
            as though someone else holds the pen. */}
        <p className={styles.cardHelp}>
          {profile.role === "company_admin"
            ? "You manage these in your employee record."
            : "Managed by your company admin."}
        </p>
      </div>
      <div className={styles.locked}>
        <p className={styles.lockedHead}>
          <Lock size={12} strokeWidth={2} aria-hidden="true" /> Read-only account record
        </p>
        {facts.map((fact) => (
          <div key={fact.label} className={styles.fact}>
            <span className={styles.factLabel}>{fact.label}</span>
            <span
              className={`${styles.factValue}${fact.muted === true ? ` ${styles.factValueMuted}` : ""}`}
            >
              {fact.value}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
