import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/auth/session";
import { tick } from "@/lib/jobs/runner";
import { seed } from "@/lib/seed";
import { flushQueue } from "@/lib/publish";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
/** Backup clock (Vercel Cron). Primary clock is the GitHub Actions workflow running the CLI. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await seed();
  const result = await tick();
  // Recommended posts waiting for a channel (or a retry) go out on every tick.
  const publish = await flushQueue().catch((e) => ({ error: (e as Error).message }));
  return NextResponse.json({ ...result, publish });
}
