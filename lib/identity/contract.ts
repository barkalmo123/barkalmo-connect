/**
 * Contract for the Barkalmo Central Account adapter.
 *
 * This is intentionally an interface only. Do not implement token acceptance
 * until the authoritative Central Account issuer, audience, JWKS, and subject
 * contract have been verified.
 */
export interface CentralIdentity {
  /** Stable, immutable subject issued by Barkalmo Central Account. */
  subject: string;
  /** Optional verified email claim. */
  email?: string;
  /** Whether the identity provider has verified the email address. */
  emailVerified?: boolean;
  /** Optional display name supplied by the trusted identity provider. */
  displayName?: string;
}

export interface IdentitySession {
  identity: CentralIdentity;
  expiresAt: number;
}

export interface CentralIdentityAdapter {
  /** Validate an authorization callback and exchange its code using PKCE. */
  completeAuthorization(input: {
    code: string;
    state: string;
    codeVerifier: string;
  }): Promise<IdentitySession>;
  /** Resolve the currently authenticated, validated server-side session. */
  getSession(): Promise<IdentitySession | null>;
  /** Revoke/terminate the upstream session and clear local session state. */
  signOut(): Promise<void>;
}
