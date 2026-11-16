import synapseCredits from "@/assets/how-to/synapse-credits.webp.asset.json";
import bundles from "@/assets/how-to/bundles.webp.asset.json";
import terminal from "@/assets/how-to/terminal.webp.asset.json";
import vulture from "@/assets/how-to/vulture.webp.asset.json";
import trustUtility from "@/assets/how-to/trust-utility.webp.asset.json";
import tradingDesk from "@/assets/how-to/trading-desk.webp.asset.json";
import bestFriend from "@/assets/how-to/best-friend.webp.asset.json";

/** Screenshots from the IDIA website, keyed by How-To guide slug. */
export const HOW_TO_SCREENS: Record<string, string> = {
  "synapse-credits": synapseCredits.url,
  bundles: bundles.url,
  terminal: terminal.url,
  vulture: vulture.url,
  "trust-utility": trustUtility.url,
  "trading-desk": tradingDesk.url,
  "best-friend": bestFriend.url,
};
