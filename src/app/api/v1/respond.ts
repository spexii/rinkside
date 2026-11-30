import { getTranslations } from "next-intl/server";
import { requestContext } from "@/app/serviceContext";
import { Forbidden } from "@/policy/policy";
import type { ServiceContext } from "@/services/context";
import { PhotoReadFailed } from "@/photoReader/anthropic";
import { errorText } from "@/i18n/errors";
import { InUse, InvalidInput, ServiceError } from "@/services/errors";
import { NotConfigured } from "@/services/photoReading";

/**
 * The JSON body of every error: `{ "error": { "code", "message" } }`, with the message in the language of the site. A
 * failure of a service also has `key` and `values`, the same in every language, for apps that write their own text.
 */
async function problem(status: number, code: string, message: (t: Awaited<ReturnType<typeof getTranslations<"errors">>>) => string, source?: ServiceError): Promise<Response> {
  const t = await getTranslations("errors");
  const extra = source ? { key: source.key, values: source.values } : {};
  return Response.json({ error: { code, message: message(t), ...extra } }, { status });
}

/** Turns what a service throws into a response. Anything else is a bug, so it is a 500 that says nothing more. */
export async function errorResponse(error: unknown): Promise<Response> {
  if (error instanceof Forbidden) {
    return error.signedIn ? problem(403, "forbidden", (t) => t("forbidden")) : problem(401, "unauthorized", (t) => t("unauthorized"));
  }
  const text = (t: Parameters<typeof errorText>[1]) => errorText(error, t);
  if (error instanceof NotConfigured) return problem(501, "not_configured", text, error);
  if (error instanceof PhotoReadFailed) return problem(502, "reader_failed", text, error);
  if (error instanceof InvalidInput) return problem(400, "invalid_input", text, error);
  if (error instanceof InUse) return problem(409, "in_use", text, error);
  console.error(error);
  return problem(500, "server_error", (t) => t("serverError"));
}

export const notFound = () => problem(404, "not_found", (t) => t("notFound"));

/** Reads the id of a path: a positive whole number, or null. */
export function parseId(text: string): number | null {
  return /^[1-9]\d{0,9}$/.test(text) ? Number(text) : null;
}

/** Runs a read as the person of the request. `null` is a 404, a throw is mapped by `errorResponse`. */
export async function respond<T>(read: (context: ServiceContext) => Promise<T | null>, status = 200): Promise<Response> {
  try {
    const data = await read(await requestContext());
    return data === null ? notFound() : Response.json({ data }, { status });
  } catch (error) {
    return errorResponse(error);
  }
}

/** The JSON object of a request body. Not JSON, or not an object, is a 400. */
export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new InvalidInput("jsonObject");
  return body as Record<string, unknown>;
}

/** For routes with an id in the path: a bad id is a 404 without touching the database. */
export async function respondById<T>(
  params: Promise<{ id: string }>,
  read: (context: ServiceContext, id: number) => Promise<T | null>,
): Promise<Response> {
  const id = parseId((await params).id);
  return id === null ? notFound() : respond((context) => read(context, id));
}
