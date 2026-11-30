import { ServiceError, type ErrorKey, type ErrorValues } from "@/services/errors";

type Translate = (key: ErrorKey, values?: ErrorValues) => string;

/** The message of a failure in the language of `t` (the `errors` messages), or its own text when it has no key. */
export function errorText(error: unknown, t: Translate): string {
  if (error instanceof ServiceError) return t(error.key, error.values);
  return error instanceof Error ? error.message : String(error);
}
