export const dynamic = "force-dynamic";

/** Used by Docker and uptime checks. Says the app is running. */
export function GET() {
  return Response.json({ status: "ok" });
}
