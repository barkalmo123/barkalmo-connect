import type { ProviderCapability, ProviderAdapter } from "./contract";

export type ProviderId =
  | "whatsapp" | "facebook" | "instagram" | "tiktok" | "x"
  | "linkedin" | "youtube" | "reddit" | "pinterest";

export interface ProviderReadiness {
  id: ProviderId;
  label: string;
  authorization: "not_configured" | "awaiting_owner_approval" | "awaiting_provider_review" | "enabled";
  supportedCapabilities: readonly ProviderCapability[];
  restrictions: readonly string[];
}

const providerNames: ReadonlyArray<Pick<ProviderReadiness, "id" | "label">> = [
  { id: "whatsapp", label: "WhatsApp Business" },
  { id: "facebook", label: "Facebook Pages" },
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "x", label: "X" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "youtube", label: "YouTube" },
  { id: "reddit", label: "Reddit" },
  { id: "pinterest", label: "Pinterest" }
];

/** Fail-closed registry: no provider is enabled by a source-code default. */
export function getProviderReadiness(
  approvals: Readonly<Partial<Record<ProviderId, boolean>>> = {}
): readonly ProviderReadiness[] {
  return providerNames.map(({ id, label }) => ({
    id,
    label,
    authorization: approvals[id] === true ? "awaiting_provider_review" : "not_configured",
    supportedCapabilities: [],
    restrictions: [
      "Official documented API and OAuth only",
      "Provider scopes, app review, quotas and pricing must be verified",
      "No scraping, password collection or access-control bypass",
      "Owner approval is required before enabling or incurring cost"
    ]
  }));
}

export function assertProviderAdapterDisabled(adapter: ProviderAdapter): never {
  if (!adapter || !adapter.descriptor || typeof adapter.descriptor.id !== "string" ||
      !Array.isArray(adapter.descriptor.capabilities)) {
    throw new TypeError("Provider adapter contract is invalid");
  }
  throw new Error("External provider adapters remain disabled until owner approval and provider review are recorded");
}
