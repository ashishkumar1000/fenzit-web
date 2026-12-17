import { Layers, RefreshCw, Smartphone } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Container } from "../../../components/ui/Container";
import { SectionHeading } from "../../../components/ui/SectionHeading";
import { PlatformMotif } from "./FeaturesPlatformMotifs";
import styles from "./FeaturesPlatform.module.css";

type PlatformFeature = {
  key: string;
  text: string;
  icon: LucideIcon;
  keepTogether?: string;
};

const ITEMS: PlatformFeature[] = [
  {
    key: "signin",
    text: "Sign in with your phone number and a one-time code.",
    icon: Smartphone,
    keepTogether: "one-time",
  },
  {
    key: "updates",
    text: "Updates appear live.",
    icon: RefreshCw,
  },
  {
    key: "data",
    text: "Each company sees only its own jobs, attendance, people and reports.",
    icon: Layers,
  },
];

function Copy({ item }: { item: PlatformFeature }) {
  if (!item.keepTogether) return <>{item.text}</>;
  const parts = item.text.split(item.keepTogether);
  if (parts.length !== 2) return <>{item.text}</>;
  const [before, after] = parts;
  return (
    <>
      {before}
      <span className={styles.nowrap}>{item.keepTogether}</span>
      {after}
    </>
  );
}

export function FeaturesPlatform() {
  return (
    <section id="platform" className={styles.section} aria-labelledby="platform-title">
      <Container>
        <SectionHeading
          id="platform-title"
          title="Platform"
          lead="Sign-in, live updates, and each company's own data."
        />
        <ul className={styles.grid} role="list">
          {ITEMS.map((item, index) => (
            <li key={item.key} className={styles.card}>
              <div className={styles.stageWrap} aria-hidden="true">
                <div className={styles.stage}>
                  <PlatformMotif index={index} />
                </div>
                <span className={styles.tile}>
                  <item.icon size={20} aria-hidden="true" focusable="false" />
                </span>
              </div>
              <p className={styles.text}>
                <Copy item={item} />
              </p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
