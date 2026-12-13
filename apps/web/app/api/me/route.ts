import { NextResponse } from "next/server";
import { authConfigured } from "@/lib/server/config";
import { dbStatus } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  const db = dbStatus();
  const sharing = !authConfigured() || db === "disabled" ? "off" : db === "quota" ? "paused" : "on";
  return NextResponse.json(
    { user, sharing, signIn: authConfigured() },
    { headers: { "cache-control": "private, no-store" } },
  );
}
