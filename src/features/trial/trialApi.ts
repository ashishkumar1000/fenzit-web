import { apiFetch } from "../../services/api";

/**
 * Records the one-time trial welcome as shown. The endpoint is owner-only and
 * idempotent on the server; the console calls it as soon as the card is
 * displayed, so a force-quit, reinstall or second device cannot show it again.
 */
export function markTrialWelcomeSeen(token: string): Promise<{ welcomeSeen: boolean }> {
  return apiFetch<{ welcomeSeen: boolean }>("/api/v1/users/me/trial-welcome-seen", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Client": "web",
    },
  });
}
