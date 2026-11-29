import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ApiError } from "../../../services/api";
import { clearSession } from "../../../services/session";
import {
  FALLBACK_COUNTRY_CODES,
  fetchCountryCodes,
  type CountryCode,
} from "../../../services/countryCodes";
import { consoleRole, loadMe } from "../adminLoader";
import { fetchAppRoadblockConfig, type AppRoadblockConfig } from "./configApi";
import {
  fetchPlayOverview,
  fetchPlayReviews,
  fetchPlayVitals,
  type PlayOverview,
  type PlayVitals,
  type ReviewsPage,
} from "./playApi";
import { beQuery, filtersFromUrl, type ReviewFilters } from "./reviewsQuery";
import { playActions, type PlayActionData } from "./playActions";
import { saveConfig, type ConfigActionData } from "./configSave";

export type { ConfigActionData } from "./configSave";
export type { PlayActionData } from "./playActions";

/**
 * Loader and action for the staff-only App settings page. `?tab=` picks the
 * tab and only that tab's data is read. Anyone who is not staff gets the
 * forbidden view; the BE re-checks every call. Only a 401 signs out.
 */

export const CONFIG_TABS = ["mobile", "play", "reviews", "support"] as const;
export type ConfigTab = (typeof CONFIG_TABS)[number];

export function tabFromUrl(url: URL): ConfigTab {
  const t = url.searchParams.get("tab");
  return (CONFIG_TABS as readonly string[]).includes(t ?? "") ? (t as ConfigTab) : "mobile";
}

/** One endpoint's outcome, so a failed read fails only its own cards. */
export type Part<T> = { ok: true; value: T } | { ok: false };

export type ConfigLoadData =
  | { state: "forbidden" }
  | { state: "failed"; tab: ConfigTab }
  | { state: "ok"; tab: "mobile"; config: AppRoadblockConfig }
  | { state: "ok"; tab: "support"; config: AppRoadblockConfig; countries: CountryCode[] }
  | { state: "ok"; tab: "play"; overview: Part<PlayOverview>; vitals: Part<PlayVitals> }
  | { state: "ok"; tab: "reviews"; reviews: ReviewsPage; filters: ReviewFilters };

async function loadCountries(signal: AbortSignal): Promise<CountryCode[]> {
  try {
    const list = await fetchCountryCodes(signal);
    return list.length > 0 ? list : FALLBACK_COUNTRY_CODES;
  } catch {
    return FALLBACK_COUNTRY_CODES;
  }
}

const part = <T>(r: PromiseSettledResult<T>): Part<T> =>
  r.status === "fulfilled" ? { ok: true, value: r.value } : { ok: false };

function rethrowAuth(error: unknown, request: Request): void {
  if (error instanceof Response) throw error;
  if (error instanceof ApiError && error.status === 401) {
    clearSession();
    throw redirect("/login");
  }
  if (request.signal.aborted) throw error;
}

export async function adminConfigLoader({ request }: LoaderFunctionArgs): Promise<ConfigLoadData> {
  const tab = tabFromUrl(new URL(request.url));
  try {
    const { token, me } = await loadMe(request);
    if (consoleRole(me) !== "staff") return { state: "forbidden" };
    const signal = request.signal;
    if (tab === "play") {
      const [overview, vitals] = await Promise.allSettled([
        fetchPlayOverview(token, signal),
        fetchPlayVitals(token, signal),
      ]);
      for (const r of [overview, vitals]) {
        if (r.status === "rejected") rethrowAuth(r.reason, request);
        if (r.status === "rejected" && r.reason instanceof ApiError && r.reason.status === 403) {
          return { state: "forbidden" };
        }
      }
      return { state: "ok", tab, overview: part(overview), vitals: part(vitals) };
    }
    if (tab === "reviews") {
      const filters = filtersFromUrl(new URL(request.url).searchParams);
      const reviews = await fetchPlayReviews(token, beQuery(filters), signal);
      return { state: "ok", tab, reviews, filters };
    }
    if (tab === "support") {
      const [config, countries] = await Promise.all([
        fetchAppRoadblockConfig(token, signal),
        loadCountries(signal),
      ]);
      return { state: "ok", tab, config, countries };
    }
    return { state: "ok", tab, config: await fetchAppRoadblockConfig(token, signal) };
  } catch (error) {
    rethrowAuth(error, request);
    if (error instanceof ApiError && error.status === 403) return { state: "forbidden" };
    return { state: "failed", tab };
  }
}

export type AdminConfigActionData = ConfigActionData | PlayActionData;

export async function adminConfigAction({
  request,
}: ActionFunctionArgs): Promise<AdminConfigActionData> {
  try {
    const { token, me } = await loadMe(request);
    if (consoleRole(me) !== "staff") return { state: "forbidden" };
    const form = await request.formData();
    const intent = form.get("intent");
    if (intent === "reply" || intent === "rollout" || intent === "refresh") {
      return await playActions(token, intent, form);
    }
    return await saveConfig(token, form, request.signal);
  } catch (error) {
    rethrowAuth(error, request);
    if (error instanceof ApiError && error.status === 403) return { state: "forbidden" };
    throw error;
  }
}
