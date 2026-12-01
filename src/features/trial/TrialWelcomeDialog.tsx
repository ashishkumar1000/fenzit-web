// eslint-disable-next-line no-restricted-imports -- the mount effect records the one-time welcome as shown and refreshes the loader; UI lifecycle, not server data in an effect
import { useCallback, useEffect, useRef, useState } from "react";
import { useRevalidator } from "react-router";
import { ArrowRight, Check, CreditCard, Crown, Sparkles, Star, Users } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { readSession } from "../../services/session";
import { fmtIstDay } from "../admin/format";
import { markTrialWelcomeSeen } from "./trialApi";
import styles from "./TrialWelcomeDialog.module.css";

/**
 * The one-time celebratory welcome (approved Stitch design, 2026-12-01).
 * The console renders it only while the server says the owner has not seen it.
 * It records the sighting as soon as it opens — not on dismiss — so a
 * force-quit or a second device cannot bring it back. The parent keeps it
 * mounted through the loader refresh; the snapshot lives there.
 */
export function TrialWelcomeDialog({
  endsAt,
  onDismiss,
}: {
  endsAt: string;
  onDismiss: () => void;
}) {
  const revalidator = useRevalidator();
  const [saveFailed, setSaveFailed] = useState(false);
  const marked = useRef(false);

  const markSeen = useCallback(() => {
    if (marked.current) return;
    const session = readSession();
    if (session === null) return;
    marked.current = true;
    markTrialWelcomeSeen(session.token)
      .then(() => {
        // The server flag is the truth: refresh so the next load reads it.
        revalidator.revalidate();
      })
      .catch(() => {
        // Not fatal: the card stays usable and the dismiss retries.
        marked.current = false;
        setSaveFailed(true);
      });
  }, [revalidator]);

  useEffect(() => {
    markSeen();
  }, [markSeen]);

  const attach = useCallback((el: HTMLDialogElement | null) => {
    if (el !== null && !el.open) el.showModal();
  }, []);

  const dismiss = () => {
    // A failed record is retried on the way out; closing never waits on it.
    markSeen();
    onDismiss();
  };

  return (
    <dialog
      ref={attach}
      className={styles.dialog}
      aria-labelledby="trial-welcome-title"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <div className={styles.card}>
        <section className={styles.hero}>
          <span className={styles.confetti} aria-hidden="true">
            <Star className={styles.confettiStarTop} fill="currentColor" />
            <span className={styles.confettiDotMint} />
            <span className={styles.confettiDotAmber} />
            <span className={styles.confettiDotWhite} />
          </span>
          <span className={styles.pill}>
            <Star className={styles.pillStar} fill="currentColor" aria-hidden="true" />
            Trial active
          </span>
          <div className={styles.badge}>
            <Crown className={styles.badgeCrown} fill="currentColor" aria-hidden="true" />
          </div>
          <p className={styles.heroTitle}>You&apos;re on Trial Plan</p>
          <p className={styles.heroSub}>Full access unlocked</p>
          <ul className={styles.perks}>
            <li className={styles.perk}>
              <Sparkles className={styles.perkIconAmber} aria-hidden="true" />
              All features
            </li>
            <li className={styles.perk}>
              <Users className={styles.perkIconMint} aria-hidden="true" />
              Whole team
            </li>
            <li className={styles.perk}>
              <CreditCard className={styles.perkIconWhite} aria-hidden="true" />
              No card needed
            </li>
          </ul>
        </section>

        <section className={styles.body}>
          <span className={styles.freePill}>
            <span className={styles.freeDot} aria-hidden="true" />
            180 days free
          </span>
          <h2 id="trial-welcome-title" className={styles.title}>
            Welcome to full access, on us.
          </h2>
          <p className={styles.copy}>
            Every feature. Your whole team. No card needed. Your 180-day trial is already running.
          </p>
          <div className={styles.infoCard}>
            <div className={styles.infoColumn}>
              <span className={styles.infoLabel}>Trial ends</span>
              <span className={styles.infoValue}>{fmtIstDay(endsAt)}</span>
            </div>
            <div className={styles.infoRight}>
              <span className={styles.infoLabel}>No charges today</span>
              <span className={styles.infoOk}>
                <Check className={styles.infoCheck} aria-hidden="true" />
                Auto-activated
              </span>
            </div>
          </div>
          <div className={styles.actions}>
            <Button className={styles.cta} onClick={dismiss} autoFocus>
              Start exploring
              <ArrowRight className={styles.ctaArrow} aria-hidden="true" />
            </Button>
            <p className={styles.note}>We&apos;ll remind you before your trial ends.</p>
          </div>
          {saveFailed ? (
            <p className={styles.saveNote} role="alert">
              We could not save this just now. It will be tried again.
            </p>
          ) : null}
        </section>
      </div>
    </dialog>
  );
}
