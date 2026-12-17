import { useState, type FormEvent } from "react";
import { Form, useBlocker, useLocation, useNavigate } from "react-router";
import { useUnsavedWarning } from "../../../hooks/useUnsavedWarning";
import type { CountryCode } from "../../../services/countryCodes";
import { UnsavedDialog } from "../../../components/ui/UnsavedDialog";
import type { AppRoadblockConfig } from "./configApi";
import {
  androidMinVersionRefusal,
  draftFromConfig,
  FIELD_KEYS,
  isDirty,
  validateDraft,
  type ConfigDraft,
  type FieldErrors,
  type FieldKey,
  type MinVersionRefusal,
} from "./configRules";
import { BannerCard } from "./form/BannerCard";
import { LifecycleCard, type FieldApi } from "./form/LifecycleCard";
import type { Platform } from "./form/PlatformSwitch";
import { SaveBar } from "./form/SaveBar";
import { SupportCard } from "./form/SupportCard";
import { MinVersionDialog } from "./MinVersionDialog";
import styles from "./ConfigForm.module.css";

/** Fields each tab shows; every other field rides as a hidden input so one PUT never clears it. */
const SHOWN: Record<"mobile" | "support", ReadonlyArray<FieldKey>> = {
  mobile: [
    "android.minVersion",
    "android.storeUrl",
    "android.message",
    "ios.minVersion",
    "ios.storeUrl",
    "ios.message",
    "app.maintenanceBanner",
    "app.apiTimeoutMs",
  ],
  support: ["support.email", "support.phone"],
};

/** The tab a field lives on, so a blocked save can send the user to it. */
function tabOf(key: FieldKey): "mobile" | "support" {
  return SHOWN.mobile.includes(key) ? "mobile" : "support";
}

/** Draft handed to the other tab when a save is blocked by an error that lives there. */
export type ConfigHandoff = {
  toTab: "mobile" | "support";
  draft: ConfigDraft;
  submitted: boolean;
  edited: FieldKey[];
  fromKey: string;
};

type ConfigNavigationState = { configValidationRedirect?: boolean };

function isValidationRedirect(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    (state as ConfigNavigationState).configValidationRedirect === true
  );
}

/**
 * The editable settings form for the Mobile apps and Support tabs. The draft
 * starts from the server's values and resets when the parent gives a new
 * config. Errors show after the first submit, then update as the user types.
 */
export function ConfigForm({
  tab,
  config,
  countries,
  serverErrors,
  saving,
  handoff = null,
  onHandoff,
}: {
  tab: "mobile" | "support";
  config: AppRoadblockConfig;
  countries: CountryCode[];
  serverErrors: FieldErrors;
  saving: boolean;
  handoff?: ConfigHandoff | null;
  onHandoff?: (handoff: ConfigHandoff | null) => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const handed = handoff !== null && handoff.toTab === tab ? handoff : null;
  const [draft, setDraft] = useState<ConfigDraft>(() =>
    handed !== null ? handed.draft : draftFromConfig(config),
  );
  const [submitted, setSubmitted] = useState(handed?.submitted ?? false);
  const [edited, setEdited] = useState<ReadonlySet<FieldKey>>(() => new Set(handed?.edited ?? []));
  const [refusal, setRefusal] = useState<MinVersionRefusal | null>(null);
  const [platform, setPlatform] = useState<Platform>(
    () => firstErrorPlatform(serverErrors) ?? "android",
  );

  const live = config.liveAndroidVersion ?? null;
  const clientErrors = validateDraft(draft, live, config.android.minVersion);
  const errorFor = (key: FieldKey): string | undefined => {
    if (submitted && clientErrors[key] !== undefined) return clientErrors[key];
    return edited.has(key) ? undefined : serverErrors[key];
  };
  const onChange = (key: FieldKey, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setEdited((prev) => new Set(prev).add(key));
  };
  const fields: FieldApi = { values: draft, errorFor, onChange };

  const dirty = isDirty(draft, config) && !saving;
  // Any move away (another tab or page) asks first; the save's own revalidation is not a navigation.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !isValidationRedirect(nextLocation.state) &&
      dirty &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  useUnsavedWarning(dirty);

  const visibleErrors = submitted
    ? SHOWN[tab].filter((k) => clientErrors[k] !== undefined).length
    : 0;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    setSubmitted(true);
    const minRefusal = androidMinVersionRefusal(draft, live, config.android.minVersion);
    if (minRefusal !== null && tab === "mobile") {
      event.preventDefault();
      setPlatform("android");
      setRefusal(minRefusal);
      return;
    }
    const keys = Object.keys(clientErrors) as FieldKey[];
    if (keys.length > 0) {
      event.preventDefault();
      // Every error sits on the other tab: move there so the reason is visible.
      if (!keys.some((k) => SHOWN[tab].includes(k))) {
        const target = tabOf(keys[0]);
        onHandoff?.({
          toTab: target,
          draft,
          submitted: true,
          edited: [...edited],
          fromKey: location.key,
        });
        navigate(
          { search: target === "mobile" ? "" : `?tab=${target}` },
          { state: { configValidationRedirect: true } satisfies ConfigNavigationState },
        );
        return;
      }
      const p = firstErrorPlatform(clientErrors);
      if (p !== null) setPlatform(p);
      return;
    }
    setEdited(new Set());
  };

  const discard = () => {
    setDraft(draftFromConfig(config));
    setEdited(new Set());
    setSubmitted(false);
  };

  return (
    <Form
      method="put"
      action={`${location.pathname}${location.search}`}
      className={styles.form}
      noValidate
      onSubmit={onSubmit}
    >
      <input type="hidden" name="intent" value="save-config" />
      <input type="hidden" name="storedTimeoutMs" value={config.app.apiTimeoutMs ?? ""} />
      {FIELD_KEYS.filter((k) => !SHOWN[tab].includes(k)).map((key) => (
        <input key={key} type="hidden" name={key} value={draft[key]} />
      ))}

      {tab === "mobile" ? (
        <>
          <LifecycleCard
            fields={fields}
            platform={platform}
            onPlatform={setPlatform}
            live={config.liveAndroidVersion}
            lastChange={newest(config.lastChange.android, config.lastChange.ios)}
          />
          <BannerCard fields={fields} lastChange={config.lastChange.app} />
        </>
      ) : (
        <SupportCard fields={fields} countries={countries} lastChange={config.lastChange.support} />
      )}

      {refusal !== null ? (
        <MinVersionDialog
          refusal={refusal}
          enteredValue={draft["android.minVersion"].trim()}
          onUseLive={(v) => {
            onChange("android.minVersion", v);
            setRefusal(null);
          }}
          onClose={() => setRefusal(null)}
        />
      ) : null}

      <SaveBar dirty={dirty} saving={saving} errorCount={visibleErrors} onDiscard={discard} />

      {blocker.state === "blocked" ? (
        <UnsavedDialog onStay={() => blocker.reset()} onLeave={() => blocker.proceed()} />
      ) : null}
    </Form>
  );
}

function firstErrorPlatform(errors: FieldErrors): Platform | null {
  const keys = Object.keys(errors);
  if (keys.some((k) => k.startsWith("android."))) return "android";
  if (keys.some((k) => k.startsWith("ios."))) return "ios";
  return null;
}

function newest<T extends { at: string } | null>(a: T, b: T): T {
  if (a === null) return b;
  if (b === null) return a;
  return a.at >= b.at ? a : b;
}
