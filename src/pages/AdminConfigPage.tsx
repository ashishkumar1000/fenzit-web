// eslint-disable-next-line no-restricted-imports -- the effect announces action outcomes through the toast layer once; no server reads here
import { useEffect, useRef, useState } from "react";
import {
  Link,
  useActionData,
  useLoaderData,
  useNavigation,
  useRevalidator,
  useLocation,
} from "react-router";
import { Button } from "../components/ui/Button";
import { pushToast } from "../components/ui/toastStore";
import { ConfigLockedArt } from "../features/admin/components/ConfigLockedArt";
import { FailedSplit } from "../features/admin/components/FailedSplit";
import { SectionUnavailableArt } from "../features/admin/components/SectionUnavailableArt";
import { ConfigForm, type ConfigHandoff } from "../features/admin/config/ConfigForm";
import { ConfigTabs } from "../features/admin/config/ConfigTabs";
import { ConfigSkeleton } from "../features/admin/config/ConfigSkeleton";
import type {
  AdminConfigActionData,
  adminConfigLoader,
  ConfigTab,
} from "../features/admin/config/configLoaders";
import { tabFromUrl } from "../features/admin/config/configLoaders";
import { PlayTab } from "../features/admin/config/play/PlayTab";
import { ReviewsTab } from "../features/admin/config/reviews/ReviewsTab";
import { BannerArt } from "../features/admin/config/configGlyphs";
import styles from "./AdminConfigPage.module.css";

/**
 * Staff-only App settings: Mobile apps · Play Console · Reviews · Support.
 * Each tab is its own address (`?tab=`) and loads only its data. The BE
 * checks the caller on every read and write. The page renders its own h1 in
 * both its normal and its forbidden state; the layout adds none for it.
 */
export function AdminConfigPage() {
  const data = useLoaderData<typeof adminConfigLoader>();
  const result = useActionData<AdminConfigActionData>();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const location = useLocation();
  const [configHandoff, setConfigHandoff] = useState<ConfigHandoff | null>(null);
  const redirectObserved = useRef(false);
  const handleHandoff = (next: ConfigHandoff | null) => {
    if (next !== null) redirectObserved.current = false;
    setConfigHandoff(next);
  };

  // A validation redirect hands the draft to the target tab's form once, then clears it.
  // Wait until that navigation actually starts/settles, then drop the handoff if the
  // target load failed or the admin went elsewhere; it must never resurrect later.
  useEffect(() => {
    if (configHandoff === null) return;
    if (navigation.state !== "idle") {
      redirectObserved.current = true;
      return;
    }
    if (location.key === configHandoff.fromKey && !redirectObserved.current) return;
    const currentTab = tabFromUrl(new URL(location.pathname + location.search, "http://x"));
    if (
      currentTab !== configHandoff.toTab ||
      data.state === "failed" ||
      data.state === "forbidden" ||
      (data.state === "ok" && data.tab === configHandoff.toTab)
    ) {
      setConfigHandoff(null);
    }
  }, [configHandoff, data, location, navigation.state]);

  // A tab switch is a navigation to the same page with a new ?tab=; show the
  // target tab's skeleton while it loads instead of the old tab's content.
  const pendingTab =
    navigation.state === "loading" && navigation.location.pathname === location.pathname
      ? tabFromUrl(new URL(navigation.location.pathname + navigation.location.search, "http://x"))
      : null;
  const shownTab: ConfigTab = data.state === "forbidden" ? "mobile" : (pendingTab ?? data.tab);
  const switching = pendingTab !== null && data.state !== "forbidden" && pendingTab !== data.tab;

  useAnnounce(result);

  if (data.state === "forbidden") {
    return (
      <section className={styles.page} aria-labelledby="config-forbidden-title">
        <div className={styles.forbidden}>
          <div className={styles.forbiddenArt}>
            <ConfigLockedArt />
          </div>
          <div className={styles.forbiddenBody}>
            <h1 id="config-forbidden-title" className={styles.forbiddenTitle}>
              You do not have access to this page
            </h1>
            <p className={styles.helper}>Only Fenzit staff can change app settings.</p>
            <Link to="/admin" className={styles.backLink}>
              Back to overview
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const busy = navigation.state !== "idle" || revalidator.state !== "idle";
  const saving =
    navigation.state === "submitting" && navigation.formMethod?.toLowerCase() === "put";
  const serverErrors =
    result !== undefined &&
    "kind" in result &&
    result.kind === "config" &&
    result.state === "invalid"
      ? result.fieldErrors
      : {};

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <BannerArt className={styles.art} />
        <p className={styles.eyebrow}>Fenzit staff</p>
        <h1 className={styles.title}>App settings</h1>
        <p className={styles.helper}>
          Control the mobile apps, watch Google Play, answer reviews and keep support details right.
          Installed apps pick up setting changes on their next launch.
        </p>
      </header>

      <ConfigTabs current={shownTab} />

      <div className={styles.panel} key={shownTab} aria-busy={switching}>
        {switching ? (
          <ConfigSkeleton tab={shownTab} />
        ) : data.state === "failed" ? (
          <div className={styles.failed} role="alert">
            <FailedSplit art={<SectionUnavailableArt />}>
              <div className={styles.failedCopy}>
                <p className={styles.failedTitle}>We could not load this tab.</p>
                <p className={styles.helper}>Check your connection and try again.</p>
                <div>
                  <Button
                    variant="secondary"
                    onClick={() => revalidator.revalidate()}
                    disabled={busy}
                  >
                    {busy ? "Trying again…" : "Try again"}
                  </Button>
                </div>
              </div>
            </FailedSplit>
          </div>
        ) : data.tab === "play" ? (
          <PlayTab overview={data.overview} vitals={data.vitals} />
        ) : data.tab === "reviews" ? (
          <ReviewsTab reviews={data.reviews} filters={data.filters} />
        ) : (
          <ConfigForm
            key={JSON.stringify(data.config)}
            tab={data.tab}
            config={data.config}
            countries={data.tab === "support" ? data.countries : []}
            serverErrors={serverErrors}
            saving={saving}
            handoff={configHandoff}
            onHandoff={handleHandoff}
          />
        )}
      </div>
    </div>
  );
}

/** Config saves land in the toast layer once per result (fetcher results show in place). */
function useAnnounce(result: AdminConfigActionData | undefined) {
  const announced = useRef<AdminConfigActionData | undefined>(undefined);
  useEffect(() => {
    if (result === undefined || announced.current === result) return;
    announced.current = result;
    if (!("kind" in result)) {
      pushToast("Only Fenzit staff can change these settings.", "error");
      return;
    }
    if (result.kind !== "config") return;
    if (result.state === "saved") {
      pushToast("Saved. Installed apps pick this up on their next launch.", "success");
    } else if (result.state === "error") {
      pushToast(result.message, "error");
    }
  }, [result]);
}
