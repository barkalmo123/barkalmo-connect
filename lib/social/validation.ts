/**
 * Small, dependency-free validators for untrusted API input.
 * Route handlers should translate ValidationError into a 400 response.
 */
export class ValidationError extends Error {
  readonly code = "INVALID_INPUT";
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function requireString(
  value: unknown,
  field: string,
  options: { min?: number; max: number; trim?: boolean } 
): string {
  if (typeof value !== "string") {
    throw new ValidationError(field + " must be a string");
  }
  const normalized = options.trim === false ? value : value.trim();
  const min = options.min ?? 1;
  if (normalized.length < min || normalized.length > options.max) {
    throw new ValidationError(field + " must contain " + min + " to " + options.max + " characters");
  }
  return normalized;
}

export function requireEnum<const T extends readonly string[]>(
  value: unknown,
  field: string,
  allowed: T
): T[number] {
  if (typeof value !== "string" || !allowed.includes(value)) {
    throw new ValidationError(field + " has an unsupported value");
  }
  return value as T[number];
}

export function requireId(value: unknown, field = "id"): string {
  const id = requireString(value, field, { max: 128 });
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id)) {
    throw new ValidationError(field + " contains invalid characters");
  }
  return id;
}

export function requirePage(value: unknown, fallback = 20, maximum = 50): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ValidationError("limit must be an integer between 1 and " + maximum);
  }
  return parsed;
}

export function requireCursor(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return requireString(value, "cursor", { max: 512 });
}

export function requireIsoDate(value: unknown, field: string): string {
  const date = requireString(value, field, { max: 40 });
  if (!Number.isFinite(Date.parse(date)) || !/^\\d{4}-\\d{2}-\\d{2}T/.test(date)) {
    throw new ValidationError(field + " must be an ISO-8601 timestamp");
  }
  return date;
}

export function requireTextBody(value: unknown, field = "body", max = 5000): string {
  return requireString(value, field, { max });
}
