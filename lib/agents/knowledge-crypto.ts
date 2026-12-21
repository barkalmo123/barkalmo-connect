import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function dataKey(): Buffer {
  const raw = process.env.CONNECT_AGENT_DATA_KEY;
  if (!raw) throw new Error("CONNECT_AGENT_DATA_KEY is not configured.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("CONNECT_AGENT_DATA_KEY must be a base64-encoded 32-byte key.");
  return key;
}

export function encryptAgentKnowledge(value: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", dataKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), ciphertext]);
}

export function decryptAgentKnowledge(payload: Buffer): string {
  if (payload.length < 30 || payload[0] !== 1) throw new Error("Unsupported encrypted knowledge payload.");
  const decipher = createDecipheriv("aes-256-gcm", dataKey(), payload.subarray(1, 13));
  decipher.setAuthTag(payload.subarray(13, 29));
  return Buffer.concat([decipher.update(payload.subarray(29)), decipher.final()]).toString("utf8");
}
