import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProfileRow = {
  handle: string;
  display_name: string;
  bio: string;
  visibility: "public" | "private";
  avatar_media_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

function jsonError(message: string, status: number, code?: string) {
  return NextResponse.json(
    { error: message, ...(code ? { code } : {}) },
    { status, headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" } }
  );
}

function sessionFor(request: NextRequest) {
  return openConnectSession(
    request.cookies.get(getConnectSessionCookieName())?.value
  );
}

function isSameOrigin(request: NextRequest): boolean {
  if (request.headers.get("origin") !== request.nextUrl.origin) return false;
  const fetchSite = request.headers.get("sec-fetch-site");
  return !fetchSite || fetchSite === "same-origin" || fetchSite === "none";
}

function profileResponse(row: ProfileRow) {
  return {
    handle: row.handle,
    displayName: row.display_name,
    bio: row.bio,
    visibility: row.visibility,
    avatarMediaId: row.avatar_media_id,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString()
  };
}

export async function GET(request: NextRequest) {
  const session = sessionFor(request);
  if (!session) return jsonError("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");

  try {
    const result = await getConnectPool().query<ProfileRow>(
      `select handle, display_name, bio, visibility, avatar_media_id, created_at, updated_at
       from connect.profiles where central_subject = $1 limit 1`,
      [session.centralSubject]
    );
    const profile = result.rows[0];
    return NextResponse.json(
      { profile: profile ? profileResponse(profile) : null, profileReady: Boolean(profile) },
      { headers: { "Cache-Control": "no-store", Vary: "Cookie" } }
    );
  } catch {
    return jsonError("Connect profile storage is not available. No profile data was changed.", 503, "PROFILE_STORAGE_UNAVAILABLE");
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return jsonError("Profile updates must come from this Connect site.", 403, "CROSS_ORIGIN_BLOCKED");
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return jsonError("Content-Type must be application/json.", 415);
  }
  const session = sessionFor(request);
  if (!session) return jsonError("Sign in with Barkalmo Account first.", 401, "AUTH_REQUIRED");

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > 8_192) {
    return jsonError("Profile update is too large.", 413);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return jsonError("Invalid request body.", 400);
  }
  if (new TextEncoder().encode(raw).byteLength > 8_192) {
    return jsonError("Profile update is too large.", 413);
  }

  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return jsonError("A valid JSON object is required.", 400);
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return jsonError("A valid JSON object is required.", 400);
  }

  const body = input as Record<string, unknown>;
  const allowed = new Set(["displayName", "bio", "visibility", "avatarMediaId"]);
  if (Object.keys(body).length === 0 || Object.keys(body).some((key) => !allowed.has(key))) {
    return jsonError("Provide one or more supported profile fields only.", 400);
  }

  const values: unknown[] = [];
  const assignments: string[] = [];
  if (Object.prototype.hasOwnProperty.call(body, "displayName")) {
    if (typeof body.displayName !== "string") return jsonError("Display name must be text.", 400);
    const displayName = body.displayName.trim();
    if (displayName.length < 1 || displayName.length > 80) {
      return jsonError("Display name must contain 1 to 80 characters.", 400);
    }
    values.push(displayName);
    assignments.push("display_name = $" + values.length);
  }
  if (Object.prototype.hasOwnProperty.call(body, "bio")) {
    if (typeof body.bio !== "string" || body.bio.length > 500) {
      return jsonError("Bio must be text of at most 500 characters.", 400);
    }
    values.push(body.bio.trim());
    assignments.push("bio = $" + values.length);
  }
  if (Object.prototype.hasOwnProperty.call(body, "visibility")) {
    if (body.visibility !== "public" && body.visibility !== "private") {
      return jsonError("Visibility must be public or private.", 400);
    }
    values.push(body.visibility);
    assignments.push("visibility = $" + values.length);
  }
  if (Object.prototype.hasOwnProperty.call(body, "avatarMediaId")) {
    if (body.avatarMediaId !== null && (typeof body.avatarMediaId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.avatarMediaId))) {
      return jsonError("Avatar media identifier is invalid.", 400);
    }
    if (typeof body.avatarMediaId === "string") {
      const media = await getConnectPool().query(
        "select 1 from connect.media_assets where id=$1::uuid and owner_subject=$2 and scan_status='clean'",
        [body.avatarMediaId, session.centralSubject]
      );
      if (!media.rowCount) return jsonError("Choose media owned by you that has passed the security scan.", 409);
    }
    values.push(body.avatarMediaId);
    assignments.push("avatar_media_id = $" + values.length);
  }

  values.push(session.centralSubject);
  try {
    const result = await getConnectPool().query<ProfileRow>(
      `update connect.profiles
       set ${assignments.join(", ")}, updated_at = now()
       where central_subject = $${values.length}
       returning handle, display_name, bio, visibility, avatar_media_id, created_at, updated_at`,
      values
    );
    if (!result.rows[0]) {
      return jsonError("Your Connect profile has not been provisioned yet.", 404, "PROFILE_NOT_PROVISIONED");
    }
    return NextResponse.json(
      { profile: profileResponse(result.rows[0]) },
      { headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" } }
    );
  } catch {
    return jsonError("Profile update failed. Your existing profile was left unchanged.", 503, "PROFILE_UPDATE_UNAVAILABLE");
  }
}
