import { NextResponse } from "next/server";
import { AuthenticationRequiredError } from "../social/service";
import { ValidationError } from "../social/validation";

export function apiErrorResponse(error: unknown) {
  if (error instanceof AuthenticationRequiredError) {
    return NextResponse.json({ error: { code: error.code, message: error.message } }, {
      status: 401, headers: { "Cache-Control": "no-store" }
    });
  }
  if (error instanceof ValidationError || error instanceof TypeError) {
    return NextResponse.json({ error: { code: "INVALID_INPUT", message: error.message } }, {
      status: 400, headers: { "Cache-Control": "no-store" }
    });
  }
  return NextResponse.json({ error: { code: "INTERNAL_ERROR", message: "The request could not be completed" } }, {
    status: 500, headers: { "Cache-Control": "no-store" }
  });
}

export function unavailableApiResponse() {
  return NextResponse.json({
    error: {
      code: "API_NOT_CONFIGURED",
      message: "The Central Account and persistent data adapters have not been connected yet."
    }
  }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
}
