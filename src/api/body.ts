import { InvalidInput } from "@/services/errors";

/** The JSON object of a request. The readers below say which field is wrong with `InvalidInput`. */
export type Body = Record<string, unknown>;

export const integer = (body: Body, key: string): number => {
  const value = body[key];
  if (typeof value !== "number" || !Number.isInteger(value)) throw new InvalidInput("fieldInteger", { field: key });
  return value;
};

export const optionalInteger = (body: Body, key: string): number | null => {
  const value = body[key];
  if (value === undefined || value === null) return null;
  return integer(body, key);
};

export const optionalText = (body: Body, key: string): string | null => {
  const value = body[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new InvalidInput("fieldText", { field: key });
  return value;
};

export const choice = <T>(body: Body, key: string, options: Record<string, T>): T => {
  const value = body[key];
  if (typeof value !== "string" || !Object.hasOwn(options, value)) {
    throw new InvalidInput("fieldChoice", { field: key, options: Object.keys(options).join(", ") });
  }
  return options[value];
};


export const text = (body: Body, key: string): string => {
  const value = body[key];
  if (typeof value !== "string") throw new InvalidInput("fieldText", { field: key });
  return value;
};

export const optionalBoolean = (body: Body, key: string): boolean | undefined => {
  const value = body[key];
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") throw new InvalidInput("fieldBoolean", { field: key });
  return value;
};

/** A nested object, or undefined when the key is missing or null. */
export const optionalObject = (body: Body, key: string): Body | undefined => {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) throw new InvalidInput("fieldObject", { field: key });
  return value as Body;
};
