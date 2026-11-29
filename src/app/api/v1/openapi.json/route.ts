import { getDb } from "@/db/server";
import { openApiDocument } from "@/api/openapi";
import { readSettings } from "@/settings/settings";

export const dynamic = "force-dynamic";

/** The description of the API. Public, like the health check: it says nothing about the data. */
export async function GET() {
  const { siteName } = await readSettings(getDb());
  return Response.json(openApiDocument(siteName));
}
