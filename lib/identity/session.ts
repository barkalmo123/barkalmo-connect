import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export interface ConnectAccountSession {
  centralSubject: string;
  email: string;
  displayName: string;
  expiresAt: number;
  isSuperAdmin: boolean;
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
  const plaintext = Buffer.from(JSON.stringify({ ...session, isSuperAdmin: session.isSuperAdmin === true, issuer: SESSION_ISSUER }), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function openConnectSession(token: string | undefined): ConnectAccountSession | null {
  if (!token) return null;
  try {
    const [ivPart, tagPart, ciphertextPart, extra] = token.split(".");
    if (!ivPart || !tagPart || !ciphertextPart || extra !== undefined) return null;
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertextPart, "base64url")),
      decipher.final()
    ]);
    const value = JSON.parse(plaintext.toString("utf8")) as Record<string, unknown>;
    if (value.issuer !== SESSION_ISSUER ||
        typeof value.centralSubject !== "string" || value.centralSubject.length < 1 ||
        typeof value.email !== "string" || value.email.length < 3 ||
        typeof value.displayName !== "string" ||
        typeof value.expiresAt !== "number" || !Number.isInteger(value.expiresAt) ||
        typeof value.isSuperAdmin !== "boolean" ||
        value.expiresAt <= Math.floor(Date.now() / 1000)) return null;
    return {
      centralSubject: value.centralSubject,
      email: value.email,
      displayName: value.displayName,
      expiresAt: value.expiresAt,
      isSuperAdmin: value.isSuperAdmin
    };
  } catch {
    return null;
  }
}
