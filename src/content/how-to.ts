import type { LucideIcon } from "lucide-react";
import { Fuel, Boxes, Terminal, Bird, ScanFace, ChartNoAxesCombined, Bot } from "lucide-react";

export const DEV_DOCS_BASE = "https://thebigidia.com/hub/developers";

export interface HowToGuide {
  slug: string;
  title: string;
  short: string;
  icon: LucideIcon;
  /** Where the feature lives in the Hub. */
  appPath: string;
  steps: { title: string; body: string }[];
  docs: { label: string; path: string }[];
}

export const HOW_TO_GUIDES: HowToGuide[] = [
  {
    slug: "synapse-credits",
    title: "Buy Synapse Credits",
    short: "Credits are the fuel for every paid action. Tap the gauge at the top to top up.",
    icon: Fuel,
    appPath: "/billing",
    steps: [
      { title: "Check the gauge", body: "Your balance shows in the credits pill at the top of every page. Tap it any time to buy more." },
      { title: "Pick Personal or Pay Center", body: "If your company lets you buy for a department, choose Pay Center and pick the department. Otherwise credits go to your personal wallet." },
      { title: "Choose an amount and pay", body: "Pick a pack or enter a custom amount, then confirm. Credits appear once payment settles." },
      { title: "Spend with confidence", body: "Before each paid action you're asked which wallet to use. If there aren't enough credits, the action stops and nothing is charged." },
    ],
    docs: [{ label: "Billing & credits", path: "/credits" }],
  },
  {
    slug: "bundles",
    title: "Browse and buy AI Bundles",
    short: "Ready-made data sets that name exactly which measurements you receive.",
    icon: Boxes,
    appPath: "/marketplace?panel=bundles",
    steps: [
      { title: "Search and filter", body: "Use search, industry and time-window filters to find bundles. Tap a title to expand its details." },
      { title: "Review what's inside", body: "Each bundle lists its measurements, record count, contributors and how fresh the data is." },
      { title: "Add to cart and check out", body: "Add one or more bundles and check out. You'll be asked which wallet pays for each one." },
      { title: "View or analyze", body: "Open purchased data in the viewer, or send it to Best Friend AI for insights." },
    ],
    docs: [
      { label: "Consent & receipts", path: "/consent" },
      { label: "Liability Receipts", path: "/receipts" },
    ],
  },
  {
    slug: "terminal",
    title: "Run queries in the SQL Terminal",
    short: "Ask custom questions of available data and see the cost before you run.",
    icon: Terminal,
    appPath: "/marketplace?panel=sql",
    steps: [
      { title: "Write or pick a query", body: "Type in the Editor or open one from your Saved list." },
      { title: "Check the cost", body: "The cost row shows the credit price before anything runs." },
      { title: "Run and read results", body: "Switch to Results to see the answer. Only safe, non-identifying fields are ever returned." },
      { title: "Save for later", body: "Save useful queries so you can rerun them in one tap." },
    ],
    docs: [
      { label: "API endpoints", path: "/api" },
      { label: "Data schemas", path: "/schemas" },
    ],
  },
  {
    slug: "vulture",
    title: "Send data in with The Vulture",
    short: "Your company's secure intake: personal details are stripped and every batch is recorded.",
    icon: Bird,
    appPath: "/marketplace?panel=vulture",
    steps: [
      { title: "Turn on an authenticator app", body: "The Vulture needs two-step sign-in with an authenticator app before it opens." },
      { title: "Make sure the gateway is open", body: "Org Admins and Team Leads can seal or reopen your company's gateway. Sealing affects only your company." },
      { title: "Upload or connect a node", body: "Upload files, or create a Mesh Node key so devices send data automatically." },
      { title: "Track your receipts", body: "Each batch appears in the Ledger and is later anchored on Base. Download receipt records as CSV or NDJSON." },
    ],
    docs: [
      { label: "Send data in: The Vulture", path: "/vulture" },
      { label: "Protocol architecture", path: "/architecture" },
      { label: "Verify proofs offline", path: "/verify-offline" },
    ],
  },
  {
    slug: "trust-utility",
    title: "Verify with the Trust Utility",
    short: "Confirm a person's consent and identity by IDIA KEY, without seeing personal details.",
    icon: ScanFace,
    appPath: "/marketplace?panel=utilities",
    steps: [
      { title: "Get a key", body: "Create a Utility key in the Utilities panel. Copy it once; only a short prefix is shown later." },
      { title: "Send a check", body: "Your system sends the IDIA KEY to the Protocol API. Consent is checked first; no consent, no charge." },
      { title: "Keep the receipt", body: "Each approved match produces a Liability Receipt you can verify later." },
      { title: "Settle your balance", body: "Use Settle in the Utilities panel to pay for usage from your chosen wallet." },
    ],
    docs: [
      { label: "Authentication & provisioning", path: "/auth" },
      { label: "Getting started", path: "/getting-started" },
      { label: "Sandbox", path: "/sandbox" },
    ],
  },
  {
    slug: "trading-desk",
    title: "Use the Trading Desk & API Access",
    short: "Live overview, API keys, webhooks and traffic monitoring in one place.",
    icon: ChartNoAxesCombined,
    appPath: "/marketplace?panel=trading",
    steps: [
      { title: "Read the overview", body: "See staged data, active bundles, your API traffic and recent receipts." },
      { title: "Create an API key", body: "Generate a key in API Access. Store it safely; it's shown only once." },
      { title: "Add a webhook", body: "Register a URL to be told when receipts are anchored. Use Test to check delivery." },
      { title: "Monitor traffic", body: "The Monitoring tab shows your calls, errors, rate limits and webhook deliveries." },
    ],
    docs: [
      { label: "API endpoints", path: "/api" },
      { label: "Webhooks & events", path: "/webhooks" },
      { label: "Errors", path: "/errors" },
      { label: "OpenAPI & Postman", path: "/tooling" },
    ],
  },
  {
    slug: "best-friend",
    title: "Ask Best Friend AI",
    short: "Your AI assistant for finding data and explaining what a bundle shows.",
    icon: Bot,
    appPath: "/best-friend",
    steps: [
      { title: "Start a chat", body: "Open Best Friend and ask in plain words, or tap Analyze with AI on a bundle." },
      { title: "Pick a mode", body: "Store Clerk helps you find data; Data Scientist explains what the data shows." },
      { title: "Mind the cost", body: "Each answer costs a small fixed amount of credits from your chosen wallet." },
      { title: "Export safely", body: "Ask for an export and it goes through the Liability Shield, with a receipt." },
    ],
    docs: [
      { label: "MCP connections", path: "/mcp" },
      { label: "Client privacy", path: "/client-privacy" },
    ],
  },
];

export const getGuide = (slug?: string) => HOW_TO_GUIDES.find((g) => g.slug === slug);
export const docUrl = (path: string) => `${DEV_DOCS_BASE}${path}`;

export const WELCOME_KEY = "idia_welcome_tour_v1";
export const shouldShowWelcome = (storage: Pick<Storage, "getItem">) => storage.getItem(WELCOME_KEY) !== "done";

/** Picks the guide most relevant to the current screen and moves it first. */
export const contextGuideSlug = (pathname: string, search = ""): string | undefined => {
  const panel = new URLSearchParams(search).get("panel");
  if (pathname.startsWith("/how-to/")) return getGuide(pathname.split("/")[2])?.slug;
  if (pathname.startsWith("/marketplace")) {
    const map: Record<string, string> = { vulture: "vulture", sql: "terminal", utilities: "trust-utility", trading: "trading-desk", bundles: "bundles" };
    return (panel && map[panel]) || "bundles";
  }
  if (/^\/(billing|subscription|top-?up|wallet)/.test(pathname)) return "synapse-credits";
  if (pathname.startsWith("/best-friend")) return "best-friend";
  return undefined;
};

export const orderGuidesForLocation = (pathname: string, search = "") => {
  const contextSlug = contextGuideSlug(pathname, search);
  const first = HOW_TO_GUIDES.filter((g) => g.slug === contextSlug);
  return { contextSlug, guides: [...first, ...HOW_TO_GUIDES.filter((g) => g.slug !== contextSlug)] };
};
