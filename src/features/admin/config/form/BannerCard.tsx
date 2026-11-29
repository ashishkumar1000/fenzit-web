import { TextInput } from "../../../../components/ui/TextInput";
import { BannerGlyph, TimeoutGlyph } from "../configGlyphs";
import type { LastChange } from "../configApi";
import { BANNER_MAX, TIMEOUT_MAX_SEC, TIMEOUT_MIN_SEC } from "../configRules";
import { AuditLine } from "./AuditLine";
import type { FieldApi } from "./LifecycleCard";
import { SettingsCard } from "./SettingsCard";
import styles from "./BannerCard.module.css";

/** In-app banner text (empty = hidden) with a live phone preview, and the API timeout. */
export function BannerCard({
  fields,
  lastChange,
}: {
  fields: FieldApi;
  lastChange: LastChange | null;
}) {
  const banner = fields.values["app.maintenanceBanner"];
  const shown = banner.trim();
  const bannerError = fields.errorFor("app.maintenanceBanner");
  return (
    <SettingsCard
      id="banner-title"
      title="In-app banner and network"
      subtitle="A short notice across the top of the app, and how long it waits for the server."
      glyph={<BannerGlyph size={26} />}
      audit={<AuditLine change={lastChange} />}
      index={1}
    >
      <div className={styles.grid}>
        <div className={styles.fields}>
          <div className={styles.field}>
            <TextInput
              id="config-banner"
              name="app.maintenanceBanner"
              label="Banner text"
              variant="floating"
              value={banner}
              maxLength={BANNER_MAX + 20}
              placeholder="Leave empty to hide the banner"
              onChange={(v) => fields.onChange("app.maintenanceBanner", v)}
              error={bannerError}
            />
            <span
              className={banner.length > BANNER_MAX ? styles.countOver : styles.count}
              aria-live="polite"
            >
              {shown === "" ? "Hidden in the app" : "Shown in the app"} · {banner.length} /{" "}
              {BANNER_MAX}
            </span>
          </div>
          <div className={styles.timeout}>
            <TimeoutGlyph size={24} />
            <TextInput
              id="config-timeout"
              name="app.apiTimeoutMs"
              label="Server wait time (seconds)"
              variant="floating"
              inputMode="numeric"
              value={fields.values["app.apiTimeoutMs"]}
              onChange={(v) => fields.onChange("app.apiTimeoutMs", v.replace(/[^\d]/g, ""))}
              hint={`From ${TIMEOUT_MIN_SEC} to ${TIMEOUT_MAX_SEC}. After this, the app shows a "try again" message.`}
              error={fields.errorFor("app.apiTimeoutMs")}
              maxLength={3}
            />
          </div>
        </div>

        <figure className={styles.phone} aria-label="Preview of the app with the banner">
          <div className={styles.notch} />
          <div className={shown === "" ? styles.stripHidden : styles.strip} aria-live="polite">
            {shown === "" ? "No banner" : shown}
          </div>
          <div className={styles.screen}>
            <span className={styles.ghostTitle} />
            <span className={styles.ghostLine} />
            <span className={styles.ghostLineShort} />
            <span className={styles.ghostCard} />
            <span className={styles.ghostCard} />
          </div>
          <figcaption className={styles.caption}>Live preview</figcaption>
        </figure>
      </div>
    </SettingsCard>
  );
}
