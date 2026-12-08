import type { ReactNode } from "react";
import { ExtrasEmptyArt } from "./ExtrasEmptyArt";
import { ListEmptyArt } from "./ListEmptyArt";
import { SetupEmptyArt } from "./SetupEmptyArt";
import styles from "./EmptyState.module.css";

type EmptyStateProps = {
  /** Short and factual — what is missing, not "Empty". */
  title: string;
  /** The honest sentence underneath: first run or a filtered miss. */
  description: string;
  /** One next step, when the page has a useful one that is not already in
   *  the header. A control or a link; the block only places it. */
  action?: ReactNode;
  /** The card's heading level: 2 in a plain list card, 3 inside a card that
   *  already has its own heading (Attendance), so the outline never skips. */
  headingLevel?: 2 | 3;
  /** Which scene, and with it which register. `list` (the default) sits in a
   *  bare list card: the drawing beside the copy from tablet up. `setup` sits
   *  inside a panel that already carries its own title and lede: a smaller
   *  drawing centred above the copy. `extras` is the payroll extras scene,
   *  centred above the copy like `setup` but at the statement's own scale.
   *  All three say "nothing here yet" — a blank list, or a blank page waiting
   *  for the first line. */
  art?: "list" | "setup" | "extras";
};

/**
 * The console's shared first-run / no-match block: one drawn scene, a real
 * heading, the honest line, and at most one next action. The art is
 * decorative, so screen readers get only the words.
 */
export function EmptyState({
  title,
  description,
  action,
  headingLevel = 2,
  art = "list",
}: EmptyStateProps) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const Scene = art === "extras" ? ExtrasEmptyArt : art === "setup" ? SetupEmptyArt : ListEmptyArt;
  return (
    <div className={styles.block} data-art={art}>
      <div className={styles.art}>
        <Scene />
      </div>
      <div className={styles.copy}>
        <Heading className={styles.title}>{title}</Heading>
        <p className={styles.description}>{description}</p>
        {action ? <div className={styles.action}>{action}</div> : null}
      </div>
    </div>
  );
}
