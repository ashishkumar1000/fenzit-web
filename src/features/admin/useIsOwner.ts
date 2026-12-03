import { useRouteLoaderData } from "react-router";
import type { adminLoader } from "./adminLoader";

/**
 * The caller's real ownership (28-2's `isOwner` on `/users/me`, 28-5 D10).
 * Read from the console layout loader's answer — the same read the page's own
 * gate already pays for. False for Fenzit staff, employees, and every company
 * admin who is not the owner; an older backend without the field reads false.
 */
export function useIsOwner(): boolean {
  const layout = useRouteLoaderData<typeof adminLoader>("admin");
  return layout?.status === "ok" ? layout.isOwner : false;
}
