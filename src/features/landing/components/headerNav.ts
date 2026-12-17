/** Public header routes in one place so desktop and sheet navigation cannot drift. */
export const HEADER_ROUTES = {
  home: "/",
  features: "/features",
  attendance: "/attendance",
  pricing: "/pricing",
  download: "/app/download",
  bookDemo: "/book-demo",
  login: "/login",
} as const;

export const PRIMARY_LINKS = [
  { to: HEADER_ROUTES.features, label: "Features" },
  { to: HEADER_ROUTES.attendance, label: "Attendance" },
  { to: HEADER_ROUTES.pricing, label: "Pricing" },
] as const;

export const UTILITY_LINKS = [
  { to: HEADER_ROUTES.download, label: "Download the app" },
  { to: HEADER_ROUTES.bookDemo, label: "Book a demo" },
] as const;
