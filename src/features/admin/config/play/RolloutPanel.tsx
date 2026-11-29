import { useState } from "react";
import { EmptyRolloutGlyph } from "../configGlyphs";
import type { Envelope, RolloutAction, TrackRow } from "../playApi";
import { activeRollout, percent } from "../playFormat";
import { RolloutDialog, type RolloutPlan } from "./RolloutDialog";
import styles from "./RolloutPanel.module.css";

const PRESETS = [0.05, 0.1, 0.2, 0.5];

/**
 * Production rollout control. In progress: grow to a larger share, halt, or
 * release to everyone. Halted: resume at the same or a larger share, or
 * release to everyone. Controls are off (with the reason) while the tracks
 * data is missing, failed or stale — the BE checks only the version code.
 */
export function RolloutPanel({ tracks }: { tracks: Envelope<TrackRow[]> }) {
  const [plan, setPlan] = useState<RolloutPlan | null>(null);
  const [custom, setCustom] = useState("");
  const release = activeRollout(tracks.data);

  if (release === null) {
    return (
      <div className={styles.calm}>
        <EmptyRolloutGlyph size={110} className={styles.calmArt} />
        <div>
          <p className={styles.calmTitle}>No staged rollout in progress</p>
          <p className={styles.calmText}>
            The latest production release reached everyone. New releases from CI start at 20%, and
            their controls appear here.
          </p>
        </div>
      </div>
    );
  }

  const share = release.userFraction ?? 0;
  const halted = release.status === "halted";
  const version = release.versionCodes[0];
  const blockReason =
    version === undefined
      ? "This release has no build number, so it can't be changed here."
      : tracks.error !== null || tracks.stale
        ? "Release data is out of date. Refresh the releases before changing the rollout."
        : null;
  const name = release.name ?? `build ${version ?? "?"}`;
  const presets = PRESETS.filter((p) => (halted ? p >= share : p > share));
  const customValue = Number(custom);
  const customOk =
    /^\d{1,2}$/.test(custom) &&
    customValue >= 1 &&
    customValue <= 99 &&
    (halted ? customValue / 100 >= share : customValue / 100 > share);

  const open = (action: RolloutAction, to: number | null) => {
    if (version === undefined) return;
    setPlan({ action, from: share, to, versionCode: version, name, halted });
  };
  const grow = (to: number) => open(halted ? "resume" : "set_fraction", to);

  return (
    <div className={halted ? styles.panelHalted : styles.panel}>
      <div className={styles.top}>
        <div>
          <p className={styles.eyebrow}>{halted ? "Rollout halted" : "Staged rollout"}</p>
          <p className={styles.headline}>
            {name} is with <strong>{percent(share, 0)}</strong> of Play users
          </p>
        </div>
        <span className={styles.bigNumber} aria-hidden="true">
          {percent(share, 0)}
        </span>
      </div>

      <div
        className={styles.track}
        role="progressbar"
        aria-label="Share of users who get this release"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
      >
        <span className={styles.fill} style={{ ["--to" as string]: `${share * 100}%` }} />
        {PRESETS.map((p) => (
          <span key={p} className={styles.tick} style={{ left: `${p * 100}%` }} />
        ))}
      </div>

      {blockReason !== null ? (
        <p className={styles.blocked} id="rollout-blocked">
          {blockReason}
        </p>
      ) : (
        <div className={styles.controls}>
          <div
            className={styles.group}
            role="group"
            aria-label={halted ? "Resume at" : "Increase to"}
          >
            <span className={styles.groupLabel}>{halted ? "Resume at" : "Increase to"}</span>
            {presets.map((p) => (
              <button key={p} type="button" className={styles.chip} onClick={() => grow(p)}>
                {percent(p, 0)}
              </button>
            ))}
            <span className={styles.custom}>
              <input
                className={styles.customInput}
                inputMode="numeric"
                aria-label="Custom share, in percent"
                placeholder="Custom"
                value={custom}
                maxLength={2}
                onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))}
              />
              <span className={styles.customSuffix}>%</span>
              <button
                type="button"
                className={styles.chip}
                disabled={!customOk}
                onClick={() => grow(customValue / 100)}
              >
                Go
              </button>
            </span>
          </div>
          <div className={styles.actions}>
            {halted ? null : (
              <button type="button" className={styles.danger} onClick={() => open("halt", null)}>
                Halt rollout
              </button>
            )}
            <button type="button" className={styles.primary} onClick={() => open("complete", null)}>
              Release to everyone
            </button>
          </div>
        </div>
      )}

      {plan !== null ? <RolloutDialog plan={plan} onClose={() => setPlan(null)} /> : null}
    </div>
  );
}
