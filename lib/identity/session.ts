import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export interface ConnectAccountSession {
  centralSubject: string;
  email: string;
  displayName: string;
  expiresAt: number;
  isSuperAdmin: boolean;
  roles?: string[];
  capabilities?: string[];
}

const COOKIE_NAME = "barkalmo_connect_session";
const SESSION_ISSUER = "barkalmo-account-centre";

function encryptionKey(): Buffer {
  const secret = process.env.CONNECT_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Connect session encryption is not configured.");
  }
  return createHash("sha256").update(secret, "utf8").digest();
}

export function getConnectSessionCookieName(): string {
  return COOKIE_NAME;
}

export function sealConnectSession(session: ConnectAccountSession): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const roles = Array.isArray(session.roles) ? [...new Set(session.roles.filter(value => typeof value === "string" && /^[a-z][a-z0-9-]{2,39}$/.test(value)))].slice(0, 100) : [];
  const capabilities = Array.isArray(session.capabilities) ? [...new Set(session.capabilities.filter(value => typeof value === "string" && /^[a-z][a-z0-9:._-]{2,99}$/.test(value)))].slice(0, 256) : [];
  const plaintext = Buffer.from(JSON.stringify({ ...session, roles, capabilities, isSuperAdmin: session.isSuperAdmin === true, issuer: SESSION_ISSUER }), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function openConnectSession(token: string | undefined): ConnectAccountSession | null {
  if (!token || token.length > 8192) return null;
  try {
    const [ivPart, tagPart, ciphertextPart, extra] = token.split(".");
    if (!ivPart || !tagPart || !ciphertextPart || extra !== undefined ||
        !/^[A-Za-z0-9_-]+$/.test(ivPart) || !/^[A-Za-z0-9_-]+$/.test(tagPart) ||
        !/^[A-Za-z0-9_-]+$/.test(ciphertextPart)) return null;
    const iv = Buffer.from(ivPart, "base64url");
    const tag = Buffer.from(tagPart, "base64url");
    const ciphertext = Buffer.from(ciphertextPart, "base64url");
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length < 2) return null;
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final()
    ]);
    const value = JSON.parse(plaintext.toString("utf8")) as Record<string, unknown>;
    if (value.issuer !== SESSION_ISSUER ||
        typeof value.centralSubject !== "string" || value.centralSubject.length < 1 || value.centralSubject.length > 256 ||
        typeof value.email !== "string" || value.email.length < 3 || value.email.length > 320 ||
        typeof value.displayName !== "string" || value.displayName.length > 100 ||
        typeof value.expiresAt !== "number" || !Number.isSafeInteger(value.expiresAt) ||
        typeof value.isSuperAdmin !== "boolean" ||
        (value.roles !== undefined && (!Array.isArray(value.roles) || value.roles.length > 100 || value.roles.some(role => typeof role !== "string" || !/^[a-z][a-z0-9-]{2,39}$/.test(role)))) ||
        (value.capabilities !== undefined && (!Array.isArray(value.capabilities) || value.capabilities.length > 256 || value.capabilities.some(capability => typeof capability !== "string" || !/^[a-z][a-z0-9:._-]{2,99}$/.test(capability)))) ||
        value.expiresAt <= Math.floor(Date.now() / 1000)) return null;
    return {
      centralSubject: value.centralSubject,
      email: value.email,
      displayName: value.displayName,
      expiresAt: value.expiresAt,
      isSuperAdmin: value.isSuperAdmin,
      roles: Array.isArray(value.roles) ? value.roles as string[] : [],
      capabilities: Array.isArray(value.capabilities) ? value.capabilities as string[] : []
    };
  } catch {
    return null;
  }
}

export function hasConnectCapability(session: ConnectAccountSession | null | undefined, capability: string): boolean {
  if (!session) return false;
  if (session.isSuperAdmin) return true;
  return Array.isArray(session.capabilities) && session.capabilities.includes(capability);
}
