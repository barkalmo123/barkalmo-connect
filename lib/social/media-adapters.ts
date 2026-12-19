/**
 * Provider adapter contracts for production media infrastructure.
 *
 * Concrete implementations must keep credentials server-side. These ports
 * intentionally avoid coupling the domain layer to an SDK or vendor payload.
 */

export interface SupabaseS3Configuration {
  /** Direct storage hostname endpoint, ending in /storage/v1/s3. */
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: true;
}

export interface S3ObjectMetadata {
  objectKey: string;
  byteSize: number;
  contentType: string;
  checksumSha256: string;
  etag?: string;
}

/** Adapter backed by Supabase Storage's S3-compatible protocol. */
export interface SupabaseS3MediaStorage {
  createSingleObjectUpload(input: {
    objectKey: string;
    contentType: string;
    maximumBytes: number;
    expiresInSeconds: number;
  }): Promise<{
    uploadUrl: string;
    expiresAt: string;
    requiredHeaders: Readonly<Record<string, string>>;
  }>;
  headObject(objectKey: string): Promise<S3ObjectMetadata | null>;
  readObjectForInspection(objectKey: string): Promise<AsyncIterable<Uint8Array>>;
  deleteObject(objectKey: string): Promise<void>;
  createAuthorizedReadUrl(objectKey: string, expiresInSeconds: number): Promise<string>;
}

export type MalwareVerdict = "clean" | "malicious" | "error";

export interface MalwareScanRequest {
  mediaId: string;
  objectKey: string;
  checksumSha256: string;
  byteSize: number;
  contentType: string;
}

export interface MalwareScanResult {
  mediaId: string;
  scanId: string;
  verdict: MalwareVerdict;
  scannerName: "bouncer";
  scannerVersion?: string;
  completedAt?: string;
  /** Must match the exact object submitted for scanning. */
  checksumSha256: string;
}

/**
 * Bouncer adapter boundary. Its implementation must use the already-provisioned
 * Bouncer service credentials from the API secret store and follow the actual
 * Bouncer API/webhook contract; never trust unsigned client scan claims.
 */
export interface BouncerMalwareScanner {
  submit(input: MalwareScanRequest): Promise<{ scanId: string }>;
  verifyWebhook(input: {
    rawBody: string;
    headers: Readonly<Record<string, string | undefined>>;
  }): Promise<MalwareScanResult>;
}

/** A scan is publishable only when Bouncer confirms the exact stored object clean. */
export function isTrustedCleanScan(input: {
  result: MalwareScanResult;
  expectedChecksumSha256: string;
  expectedMediaId: string;
}): boolean {
  return input.result.mediaId === input.expectedMediaId &&
    input.result.scannerName === "bouncer" &&
    input.result.verdict === "clean" &&
    input.result.checksumSha256 === input.expectedChecksumSha256 &&
    input.result.completedAt !== undefined &&
    input.result.scanId.length > 0;
}
