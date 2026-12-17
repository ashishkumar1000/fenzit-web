import { CONTACT_EMAIL, SALES_PHONE_DISPLAY, SALES_PHONE_HREF } from "../../config/contact";
import { TRIAL_DAYS } from "../../config/trial";

/** Where the pricing page's actions and contact options lead. */
export const PRICING_LINKS = {
  features: "/features",
  startFree: "/app/download",
  bookDemo: "/book-demo",
  phone: SALES_PHONE_HREF,
  email: `mailto:${CONTACT_EMAIL}`,
} as const;

/** The one approved price-promise sentence, reused across the page. */
export const PRICE_PROMISE = "We tell you the price for your team before the trial ends.";

/** One shared map of the approved feature labels so every section stays in step. */
export const FEATURE_COPY = {
  attendance: "Attendance with office-distance check-in",
  leave: "Leave requests and approvals",
  jobs: "Jobs with photos and signatures",
  salary: "Salary, PF and ESI",
  downloads: "PDF, Excel and CSV downloads",
  support: "Phone and email support",
} as const;

/** Hero copy in the old pricing layout: title, trial lead and the price promise. */
export const PRICING_HERO = {
  title: "Pricing",
  lead: `Every team gets ${TRIAL_DAYS} days free to try Fenzit.`,
  priceNote: PRICE_PROMISE,
} as const;

export type PerkKey = "card" | "trial" | "data" | "support";

type PerkItem = { key: PerkKey; title: string; detail: string };

/** The four perks under the hero title, with truthful approved facts only. */
export const PRICING_PERKS: ReadonlyArray<PerkItem> = [
  { key: "card", title: "No card needed", detail: "Start free with your team" },
  { key: "trial", title: `${TRIAL_DAYS} days free`, detail: "Every feature is included" },
  {
    key: "data",
    title: "Your data stays yours",
    detail: "Download records as PDF, Excel or CSV",
  },
  { key: "support", title: FEATURE_COPY.support, detail: "Talk to our team" },
];

/** Copy for the full-width trial card and its sample panel. */
export const PRICING_TRIAL = {
  badge: "100% free trial",
  badgeNote: "Every feature included",
  title: `${TRIAL_DAYS} days free for every team`,
  text: `Your team can use every feature for the first ${TRIAL_DAYS} days.`,
} as const;

/** The six things every trial includes, each proved by the shipped product. */
export const TRIAL_INCLUDES: ReadonlyArray<string> = [
  FEATURE_COPY.attendance,
  FEATURE_COPY.leave,
  FEATURE_COPY.jobs,
  FEATURE_COPY.salary,
  FEATURE_COPY.downloads,
  FEATURE_COPY.support,
];

/** Approved labels inside the honest sample panel; it is not a product claim. */
export const PRICING_SAMPLE = {
  caption: "Sample view",
  label: `Sample view · ${TRIAL_DAYS} days`,
  rows: [
    {
      key: "attendance",
      title: "Attendance",
      detail: "Office-distance check-in",
      status: "Included",
    },
    {
      key: "jobs",
      title: "Jobs",
      detail: FEATURE_COPY.jobs,
      status: "Included",
    },
  ],
  note: "No card needed to start. Your whole team can use every feature during the trial.",
} as const;

/** Section headings and leads for the restored pricing sections. */
export const PRICING_SECTIONS = {
  steps: "How pricing works after the trial",
  stepsLead:
    "Every team gets the same free trial, every feature included, and a price confirmed before the trial ends.",
  plans: "What every team gets",
  plansLead:
    "Every team starts with the same free trial, every feature included, and a price confirmed before the trial ends.",
  faq: "Frequently asked questions",
} as const;

/** Action labels used by the trial card, plan cards and closing contact band. */
export const PRICING_ACTIONS = {
  seeFeatures: "See the features",
  startFree: "Start free",
  bookDemo: "Book a demo",
  contact: "Contact us",
} as const;

/** Approved contact labels shown beside phone and email destinations. */
export const PRICING_CONTACTS = {
  phone: SALES_PHONE_DISPLAY,
  email: CONTACT_EMAIL,
} as const;

type TrialStepKey = "start" | "features" | "price";

type TrialStep = {
  key: TrialStepKey;
  badge: string;
  title: string;
  body: string;
  footer: string;
};

/** The three numbered cards explaining how the free trial and price work. */
export const TRIAL_STEPS: ReadonlyArray<TrialStep> = [
  {
    key: "start",
    badge: `Day 1 to ${TRIAL_DAYS}`,
    title: "Start free with your whole team",
    body: "Download the app on Android or iPhone, add your team, and use every feature.",
    footer: "No card needed to start",
  },
  {
    key: "features",
    badge: "Every feature included",
    title: "Use it with your whole team",
    body: "Your whole team can use it. Attendance, leave, jobs, salary, PF and ESI are all included.",
    footer: "Every feature is included",
  },
  {
    key: "price",
    badge: "Before the trial ends",
    title: "Know your price",
    body: "You will see a reminder in the app. We will tell you your price before we charge.",
    footer: "Price confirmed for your team",
  },
];

/** Range control bounds for the team-size slider. */
export const SLIDER = {
  min: 5,
  max: 250,
  initial: 25,
} as const;

type CalculatorStat = {
  key: string;
  label: string;
  value: string;
  note: string;
};

/** Truthful trial facts shown beside the team-size slider. */
export const PRICING_CALCULATOR = {
  eyebrow: "Trial at a glance",
  title: "See what every team gets",
  text: "Move the slider to set your team size. Every team gets the same free trial and every feature.",
  sliderLabel: "Team size",
  memberUnit: "team members",
  ticks: ["5 (small)", "50", "100", "250 (large)"],
  stats: [
    {
      key: "trial",
      label: "Free trial",
      value: `${TRIAL_DAYS} days`,
      note: "Free for every team",
    },
    {
      key: "features",
      label: "Included",
      value: "Every feature",
      note: "For your whole team",
    },
    {
      key: "card",
      label: "To start",
      value: "No card",
      note: "No card needed to start",
    },
    {
      key: "price",
      label: "Your price",
      value: "Confirmed first",
      note: PRICE_PROMISE,
    },
  ] satisfies ReadonlyArray<CalculatorStat>,
} as const;

type PricingCardBase = {
  key: string;
  name: string;
  tag: string;
  summary: string;
  priceValue: string;
  priceNote: string;
  features: ReadonlyArray<string>;
  cta: string;
  highlighted: boolean;
  badge?: string;
};

export type PricingCard = PricingCardBase &
  ({ to: string; href?: never } | { href: string; to?: never });

/** Three truthful terms cards: free trial, price promise and records you keep. */
export const PRICING_CARDS: ReadonlyArray<PricingCard> = [
  {
    key: "trial",
    name: "Free trial",
    tag: `${TRIAL_DAYS} days`,
    summary: "Your whole team can use every feature. No card needed to start.",
    priceValue: `${TRIAL_DAYS} days free`,
    priceNote: "Every feature is included",
    features: [FEATURE_COPY.attendance, FEATURE_COPY.leave, FEATURE_COPY.jobs, FEATURE_COPY.salary],
    cta: PRICING_ACTIONS.startFree,
    to: PRICING_LINKS.startFree,
    highlighted: false,
  },
  {
    key: "price",
    name: "Your price",
    tag: "Before the trial ends",
    summary: "We confirm the price for your team before the trial ends. Ask us any time.",
    priceValue: "Confirmed first",
    priceNote: "You know the price before we charge",
    features: [
      "Price confirmed before the trial ends",
      "No card needed to start",
      "Call or email us any time",
    ],
    cta: PRICING_ACTIONS.bookDemo,
    to: PRICING_LINKS.bookDemo,
    highlighted: true,
    badge: "Know your price",
  },
  {
    key: "data",
    name: "Your data",
    tag: "Yours to keep",
    summary: "You own your data. You can download your records as PDF, Excel or CSV.",
    priceValue: "Yours to keep",
    priceNote: FEATURE_COPY.downloads,
    features: [FEATURE_COPY.downloads, FEATURE_COPY.support, "Your whole team can use it"],
    cta: PRICING_ACTIONS.contact,
    href: PRICING_LINKS.email,
    highlighted: false,
  },
];

/** Closing contact band copy for the price conversation after sign-up. */
export const PRICING_AFTER = {
  badge: "Know your price",
  title: "After the trial",
  text: `${PRICE_PROMISE} Ask us any time.`,
  prompt: "Want to ask us anything? Talk to our team.",
  demo: PRICING_ACTIONS.bookDemo,
  footTitle: "Your data is yours",
  footNote: "You own your data. Download records as PDF, Excel or CSV.",
} as const;

type FaqEntry = {
  key: string;
  question: string;
  answer: string;
};

export const PRICING_FAQ: FaqEntry[] = [
  {
    key: "trial",
    question: "What happens during the free trial?",
    answer: `Your whole team can use every feature for ${TRIAL_DAYS} days.`,
  },
  {
    key: "price",
    question: "How will we know our price?",
    answer: `${PRICE_PROMISE} You can also ask us any time by call or email.`,
  },
  {
    key: "card",
    question: "Do we need a card?",
    answer: "No card is needed to start the trial.",
  },
  {
    key: "records",
    question: "Can we get our records?",
    answer: "Yes. You own your data. You can download your records as PDF, Excel or CSV.",
  },
];
