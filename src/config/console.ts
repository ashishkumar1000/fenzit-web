/**
 * The console's own address. The console is this same app, served on its own
 * host, so links to it are absolute — a router Link would keep the visitor on
 * fenzit.com/admin instead of moving them to console.fenzit.com. The host's
 * root redirects to /admin (Cloudflare rule), so the bare host is the address
 * to share and print; /admin is where it lands.
 */
export const CONSOLE_URL = "https://console.fenzit.com";
