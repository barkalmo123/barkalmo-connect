/**
 * Provider-neutral contract for approved social-network integrations.
 * This is a type boundary only: no provider is connected or enabled.
 */
export type ProviderCapability = "profile.read" | "posts.read" | "posts.publish" | "posts.schedule" | "inbox.read" | "analytics.read";
export type ProviderApproval = "not-reviewed" | "pending-review" | "approved" | "restricted" | "unavailable";
export interface ProviderDescriptor {
  id: string;
  displayName: string;
  officialDocumentationUrl: string;
  approval: ProviderApproval;
  requestedScopes: readonly string[];
  capabilities: readonly ProviderCapability[];
  limitations: readonly string[];
  pricingReviewedAt?: string;
}
export interface ProviderConnection {
  providerId: string;
  externalAccountId: string;
  grantedScopes: readonly string[];
  connectedAt: string;
  expiresAt?: string;
}
export interface ProviderAdapter {
  readonly descriptor: ProviderDescriptor;
  buildAuthorizationUrl(input: { state: string; redirectUri: string; codeChallenge?: string }): Promise<string>;
  exchangeAuthorizationCode(input: { code: string; redirectUri: string }): Promise<{ encryptedAccessToken: string; encryptedRefreshToken?: string; expiresAt?: string; grantedScopes: readonly string[] }>;
  revoke(input: { encryptedAccessToken: string }): Promise<void>;
}
/** Only adapters with verified official API access and owner approval may be registered. */
export function assertProviderCanBeEnabled(descriptor: ProviderDescriptor, ownerApproved: boolean): void {
  if (descriptor.approval !== "approved" || !ownerApproved) {
    throw new Error("Provider integration is disabled until official access and owner approval are verified.");
  }
}
