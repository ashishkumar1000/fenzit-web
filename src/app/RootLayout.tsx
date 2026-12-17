import { Outlet, useLocation } from "react-router";
import { OfflineBanner } from "../components/ui/OfflineBanner";
import { SkipLink } from "../components/ui/SkipLink";
import { ScrollManager } from "./ScrollManager";

function isConsolePath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

/** The shell every route renders inside: the shared skip link on public pages (the console
 * carries its own), the offline banner above the page, and the router's scroll handling, so
 * navigating to a new page opens it at the top (and back/forward restores where you were). */
export function RootLayout() {
  const { pathname } = useLocation();
  return (
    <>
      {isConsolePath(pathname) ? null : <SkipLink />}
      <OfflineBanner />
      <Outlet />
      <ScrollManager />
    </>
  );
}
