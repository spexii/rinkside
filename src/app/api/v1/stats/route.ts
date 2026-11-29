import { errorResponse, respond } from "../respond";
import { InvalidInput } from "@/services/errors";
import { getStats } from "@/services/stats";

export const dynamic = "force-dynamic";

/** `?phase=regular` (the default) or `?phase=playoffs`. */
export function GET(request: Request) {
  const phase = new URL(request.url).searchParams.get("phase") ?? "regular";
  if (phase !== "regular" && phase !== "playoffs") return errorResponse(new InvalidInput("phase must be regular or playoffs"));
  return respond((context) => getStats(context, phase));
}
