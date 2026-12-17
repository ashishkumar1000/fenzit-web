import { MessageCircle, Phone } from "lucide-react";
import type { MouseEventHandler, Ref } from "react";
import { Link, NavLink } from "react-router";
import { LinkButton } from "../../../components/ui/LinkButton";
import { CONSOLE_URL } from "../../../config/console";
import { SALES_PHONE_HREF, WHATSAPP_URL } from "../../../config/contact";
import { HEADER_ROUTES, PRIMARY_LINKS, UTILITY_LINKS } from "./headerNav";
import styles from "./HeaderMenu.module.css";

type HeaderMenuProps = {
  signedIn: boolean;
  sheetRef: Ref<HTMLDivElement>;
  onClick: MouseEventHandler<HTMLDivElement>;
};

/**
 * The mobile/tablet disclosure panel. It is a native `popover="auto"` panel where
 * supported; the Header wires an identical [data-open="true"] fallback on engines
 * without the Popover API (CSS hides the base state and reveals only the open one).
 * One click handler on the sheet root closes it for every link/action inside.
 */
export function HeaderMenu({ signedIn, sheetRef, onClick }: HeaderMenuProps) {
  return (
    <div id="primary-menu" ref={sheetRef} className={styles.sheet} popover="auto" onClick={onClick}>
      <div className={styles.sheetInner}>
        <nav aria-label="Primary">
          <ul className={styles.list}>
            {PRIMARY_LINKS.map((link) => (
              <li key={link.to}>
                <NavLink end to={link.to} className={styles.sheetLink}>
                  {link.label}
                </NavLink>
              </li>
            ))}
            {UTILITY_LINKS.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className={styles.sheetLink}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              {signedIn ? (
                <a
                  className={styles.sheetLink}
                  href={CONSOLE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Console<span className={styles.srOnly}> (opens in a new tab)</span>
                </a>
              ) : (
                <Link to={HEADER_ROUTES.login} className={styles.sheetLink}>
                  Log in
                </Link>
              )}
            </li>
          </ul>
        </nav>

        <hr className={styles.divider} />

        {/* CTA + contact actions need a landmark of their own while main/footer are inert. */}
        <section aria-label="Get started">
          <LinkButton to={HEADER_ROUTES.download} variant="primary" className={styles.sheetCta}>
            Start free
          </LinkButton>

          <div className={styles.contactRow}>
            <LinkButton
              href={WHATSAPP_URL}
              variant="secondary"
              external
              className={styles.contactCta}
            >
              <MessageCircle
                className={styles.whatsappIcon}
                size={18}
                aria-hidden="true"
                focusable="false"
              />
              WhatsApp<span className={styles.srOnly}> (opens in a new tab)</span>
            </LinkButton>
            <LinkButton href={SALES_PHONE_HREF} variant="secondary" className={styles.contactCta}>
              <Phone size={18} aria-hidden="true" focusable="false" />
              Call
            </LinkButton>
          </div>
        </section>
      </div>
    </div>
  );
}
