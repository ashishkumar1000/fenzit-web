import { TextInput } from "../../../../components/ui/TextInput";
import { MinVersionGlyph, TabMobileGlyph } from "../configGlyphs";
import type { LastChange } from "../configApi";
import { STORE_HOSTS, type ConfigDraft, type FieldKey } from "../configRules";
import { MessageField } from "../MessageField";
import { AuditLine } from "./AuditLine";
import { PlatformSwitch, type Platform } from "./PlatformSwitch";
import { SettingsCard } from "./SettingsCard";
import styles from "./LifecycleCard.module.css";

export interface FieldApi {
  values: ConfigDraft;
  errorFor: (key: FieldKey) => string | undefined;
  onChange: (key: FieldKey, value: string) => void;
}

const KEYS = {
  android: { min: "android.minVersion", url: "android.storeUrl", msg: "android.message" },
  ios: { min: "ios.minVersion", url: "ios.storeUrl", msg: "ios.message" },
} as const;

/**
 * Force-update rule per platform. Both platforms post in the one form; the
 * one not on screen rides along as hidden inputs so a save never clears it.
 */
export function LifecycleCard({
  fields,
  platform,
  onPlatform,
  live,
  lastChange,
}: {
  fields: FieldApi;
  platform: Platform;
  onPlatform: (p: Platform) => void;
  live: string | null | undefined;
  lastChange: LastChange | null;
}) {
  const k = KEYS[platform];
  const other = KEYS[platform === "android" ? "ios" : "android"];
  const hasError = (p: Platform) =>
    [KEYS[p].min, KEYS[p].url, KEYS[p].msg].some((key) => fields.errorFor(key) !== undefined);
  const url = fields.values[k.url].trim();
  const testable = /^https:\/\//.test(url);

  return (
    <SettingsCard
      id="lifecycle-title"
      title="Mobile app lifecycle"
      subtitle="Who must update before they can use the app, and what they are told."
      glyph={<TabMobileGlyph size={26} />}
      aside={
        <PlatformSwitch
          value={platform}
          onChange={onPlatform}
          errors={{ android: hasError("android"), ios: hasError("ios") }}
        />
      }
      audit={<AuditLine change={lastChange} />}
      index={0}
    >
      {[other.min, other.url, other.msg].map((key) => (
        <input key={key} type="hidden" name={key} value={fields.values[key]} />
      ))}

      <div className={styles.policy}>
        <MinVersionGlyph size={22} />
        <p className={styles.policyText}>
          <strong>Hard block.</strong> An installed app older than the minimum version stops at a
          full-screen update screen with a link to the store.
        </p>
      </div>

      <div className={styles.grid} key={platform}>
        <div className={styles.versionCol}>
          <TextInput
            id={`config-${platform}-min-version`}
            name={k.min}
            label="Minimum version"
            variant="floating"
            value={fields.values[k.min]}
            onChange={(v) => fields.onChange(k.min, v)}
            hint="Three numbers with dots, like 1.4.0."
            error={fields.errorFor(k.min)}
            trailing={platform === "android" ? <LivePill live={live} /> : undefined}
          />
          <TextInput
            id={`config-${platform}-store-url`}
            name={k.url}
            label="Store link"
            variant="floating"
            type="url"
            value={fields.values[k.url]}
            onChange={(v) => fields.onChange(k.url, v)}
            hint={`Must be a secure link on ${STORE_HOSTS[platform]}.`}
            error={fields.errorFor(k.url)}
            trailing={
              testable ? (
                <a className={styles.test} href={url} target="_blank" rel="noopener noreferrer">
                  Test link
                </a>
              ) : undefined
            }
          />
        </div>
        <MessageField
          id={`config-${platform}-message`}
          name={k.msg}
          label="Update message"
          value={fields.values[k.msg]}
          onChange={(v) => fields.onChange(k.msg, v)}
          error={fields.errorFor(k.msg)}
        />
      </div>
    </SettingsCard>
  );
}

function LivePill({ live }: { live: string | null | undefined }) {
  if (typeof live === "string" && live !== "") {
    return (
      <span className={styles.live} title="The version users can install from Google Play now">
        <span className={styles.liveDot} />
        Live {live}
      </span>
    );
  }
  return (
    <span className={styles.liveUnknown}>{live === null ? "Live: can't check" : "Live: —"}</span>
  );
}
