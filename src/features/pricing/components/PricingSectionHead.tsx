import styles from "./PricingSectionHead.module.css";

type PricingSectionHeadProps = {
  id: string;
  title: string;
  lead?: string;
};

/** The title and optional lead that open each pricing section. */
export function PricingSectionHead({ id, title, lead }: PricingSectionHeadProps) {
  return (
    <header className={styles.head}>
      <h2 id={id} className={styles.title}>
        {title}
      </h2>
      {lead ? <p className={styles.lead}>{lead}</p> : null}
    </header>
  );
}
