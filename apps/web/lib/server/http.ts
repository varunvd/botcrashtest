import "server-only";
import { NextResponse } from "next/server";
import { DbUnavailable } from "./db";
import { ShareRejected } from "./reports";

/** Turns known failures into friendly JSON errors; the database's own error text is never exposed. */
export function errorResponse(err: unknown) {
  if (err instanceof DbUnavailable)
    return NextResponse.json(
      { error: err.message, reason: err.reason },
      { status: err.reason === "disabled" ? 501 : 503 },
    );
  if (err instanceof ShareRejected) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error("Unexpected error", (err as Error)?.name);
  return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
}
