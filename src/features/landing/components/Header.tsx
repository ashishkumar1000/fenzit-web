import { Menu, X } from "lucide-react";
import { Link, NavLink } from "react-router";
import logo from "../../../assets/brand/logo.png";
import logo2x from "../../../assets/brand/logo-2x.png";
import logo3x from "../../../assets/brand/logo-3x.png";
import startupIndiaLogo from "../../../assets/brand/dpiit-startupindia.png";
import { LinkButton } from "../../../components/ui/LinkButton";
import { CONSOLE_URL } from "../../../config/console";
import { useIsSignedIn } from "../../../hooks/useIsSignedIn";
import { HeaderMenu } from "./HeaderMenu";
import menuStyles from "./HeaderMenu.module.css";
import { HEADER_ROUTES, PRIMARY_LINKS } from "./headerNav";
import { useHeaderMenu } from "./useHeaderMenu";
import styles from "./Header.module.css";

export function Header() {
  const isSignedIn = useIsSignedIn();
  const menu = useHeaderMenu();

  return (
    <>
      <header ref={menu.setHeader} className={styles.header}>
        <div className={styles.container}>
          <div className={styles.row}>
            <div className={styles.brandGroup}>
              {/* The brand is the home link, on every page. */}
              <Link to={HEADER_ROUTES.home} className={styles.logo}>
                <img
                  className={styles.mark}
                  src={logo}
                  srcSet={`${logo} 1x, ${logo2x} 2x, ${logo3x} 3x`}
                  width={36}
                  height={36}
                  alt=""
                />
                <span>Fenzit</span>
              </Link>
              {/* Official DPIIT Startup India lockup, outside the home link so its
                accessible name stays "Fenzit"; never lazy, width tiers in CSS. */}
              <img
                className={styles.recognition}
                src={startupIndiaLogo}
                width={400}
                height={151}
                alt="DPIIT Startup India"
              />
            </div>

            <div className={styles.desktopNavWrap}>
              <nav aria-label="Primary">
                <ul className={styles.links}>
                  {PRIMARY_LINKS.map((link) => (
                    <li key={link.to}>
                      <NavLink end to={link.to} className={styles.navLink}>
                        {link.label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </nav>
              <div className={styles.desktopActions}>
                <LinkButton
                  to={HEADER_ROUTES.bookDemo}
                  variant="secondary"
                  className={styles.demoCta}
                >
                  Book a demo
                </LinkButton>
                {!isSignedIn ? (
                  <Link to={HEADER_ROUTES.login} className={styles.loginLink}>
                    Log in
                  </Link>
                ) : (
                  <a
                    className={styles.loginLink}
                    href={CONSOLE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Console<span className={menuStyles.srOnly}> (opens in a new tab)</span>
                  </a>
                )}
                <LinkButton
                  to={HEADER_ROUTES.download}
                  variant="primary"
                  className={styles.desktopCta}
                >
                  Start free
                </LinkButton>
              </div>
            </div>

            <div className={styles.mobileActions}>
              <LinkButton
                to={HEADER_ROUTES.download}
                variant="primary"
                className={styles.compactCta}
              >
                Start free
              </LinkButton>
              <button
                ref={menu.setButton}
                type="button"
                className={styles.menuButton}
                popoverTarget="primary-menu"
                aria-controls="primary-menu"
                aria-expanded={menu.open}
                aria-label={menu.open ? "Close menu" : "Menu"}
                onClick={menu.handleButtonClick}
              >
                <Menu className={styles.iconMenu} size={20} aria-hidden="true" focusable="false" />
                <X className={styles.iconClose} size={20} aria-hidden="true" focusable="false" />
              </button>
            </div>
          </div>
        </div>
      </header>
      <HeaderMenu signedIn={isSignedIn} sheetRef={menu.setSheet} onClick={menu.handleSheetClick} />
    </>
  );
}
