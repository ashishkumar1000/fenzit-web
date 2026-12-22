import { useLoaderData, useNavigation, useRevalidator } from "react-router";
import type { adminInspectLoader } from "../features/admin/adminInspectLoader";
import { LookupFacts } from "../features/admin/components/LookupFacts";
import { InspectHeroArt } from "../features/admin/components/HeroArt";
import { LookupFailedNotice } from "../features/admin/components/LookupFailedNotice";
import { DossierView } from "../features/admin/DossierView";
import { BulkImportPanel } from "../features/admin/bulkImport/BulkImportPanel";
import { SearchForm } from "../features/admin/components/SearchForm";
import { SectionCard } from "../features/admin/components/SectionCard";
import { TableSkeleton } from "../features/admin/components/Table";
import { SkeletonSlot } from "../components/ui/Skeleton";
import frame from "../features/admin/components/BlueBanner.module.css";
import { StaffBand } from "../features/admin/components/StaffBand";
import styles from "./AdminInspectPage.module.css";

/** The Inspect section: search anyone, read everything. A lookup in flight
 *  stands its searching card in after the 300ms delay (a fast answer never
 *  flashes one) and holds it at least 500ms — loading is shown, never faked
 *  with old data. */
export function AdminInspectPage() {
  const data = useLoaderData<typeof adminInspectLoader>();
  const revalidator = useRevalidator();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle" || revalidator.state !== "idle";
  const hasQuery = data.state !== "idle";

  return (
    <div className={frame.frame}>
      <div className={styles.stack}>
        <StaffBand
          title="Inspect a person"
          subtitle="Search a phone number and see everything about that person in one place."
          art={data.state === "idle" ? <InspectHeroArt /> : undefined}
        >
          <SearchForm
            key={data.state === "found" || data.state === "not-found" ? data.phone : "idle"}
            action="/admin/inspect"
            countries={data.countries}
            defaultValue={data.state === "found" || data.state === "not-found" ? data.phone : ""}
            busy={busy}
          />
        </StaffBand>
        <SkeletonSlot
          show={busy && hasQuery}
          className={styles.stack}
          skeleton={
            <SectionCard title="Searching…" headingLevel={2}>
              <TableSkeleton rows={4} />
            </SectionCard>
          }
        >
          <>
            {data.state === "idle" ? (
              <section className={styles.idle} aria-labelledby="inspect-idle-title">
                <h2 id="inspect-idle-title" className={styles.idleTitle}>
                  What you will see
                </h2>
                <p className={styles.idleCopy}>
                  Only the exact number shows a person. Their details come up here.
                </p>
                <LookupFacts />
              </section>
            ) : null}
            {data.state === "not-found" ? (
              <div className={styles.notice} role="status">
                <p className={styles.noticeTitle}>No one has this number</p>
                <p className={styles.noticeCopy}>
                  No one has the number {data.phone}. Check each digit and try again.
                </p>
              </div>
            ) : null}
            {data.state === "invalid" ? (
              <div className={styles.notice} role="status">
                <p className={styles.noticeTitle}>That number does not look right</p>
                <p className={styles.noticeCopy}>
                  Check the country code and the number, then try again.
                </p>
              </div>
            ) : null}
            {data.state === "error" ? <LookupFailedNotice /> : null}
            {data.state === "found" ? (
              <>
                <DossierView d={data.dossier} picker={{ activeCompanyId: data.companyId }} />
                <BulkImportPanel
                  key={`${data.companyId ?? "none"}:${data.phone}`}
                  companyId={data.companyId}
                  countries={data.countries}
                />
              </>
            ) : null}
          </>
        </SkeletonSlot>
      </div>
    </div>
  );
}
