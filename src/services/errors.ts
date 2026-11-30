import { createTranslator } from "use-intl/core";
import en from "../../messages/en.json";

/** The keys of `errors` in the messages: what can go wrong, said the same in every language. */
export type ErrorKey = keyof (typeof en)["errors"];
export type ErrorValues = Record<string, string | number>;

const english = createTranslator({ locale: "en", messages: en, namespace: "errors" });

/**
 * A failure the person can understand and fix, like a bad input or something in use. It has a key and the values of the
 * message, so every place that shows it can say it in the language of the site. `message` is the English text, for logs
 * and tests.
 */
export class ServiceError extends Error {
  constructor(
    readonly key: ErrorKey,
    readonly values: ErrorValues = {},
  ) {
    super(english(key, values));
    this.name = new.target.name;
  }
}

/** The input of a change is not valid. */
export class InvalidInput extends ServiceError {}

/** Something cannot be done because other records refer to it, or the tournament is closed. */
export class InUse extends ServiceError {}

/** A message that is already text, such as the one of a library. It is not translated. */
export const rawMessage = (message: string): ErrorValues & { message: string } => ({ message });
