import type { ReactNode, Ref } from "react";
import { RolePill } from "./RolePill";
import styles from "./HeadingWithRole.module.css";

/**
 * A console page's h1 with the role pill beside it. The pill is a sibling of
 * the heading, never inside it, so the h1's accessible name is only the
 * greeting / title while the visual row keeps the page heading's own class,
 * spacing and wrapping.
 */
export function HeadingWithRole({
  children,
  headingClassName,
  role = "company_admin",
  isOwner = false,
  headingRef,
  tabIndex,
}: {
  children: ReactNode;
  /** The page module's own heading class, so typography stays identical. */
  headingClassName: string;
  role?: string;
  isOwner?: boolean;
  headingRef?: Ref<HTMLHeadingElement>;
  tabIndex?: number;
}) {
  return (
    <div className={styles.row}>
      <h1 ref={headingRef} tabIndex={tabIndex} className={headingClassName}>
        {children}
      </h1>
      <RolePill role={role} isOwner={isOwner} size="heading" />
    </div>
  );
}
