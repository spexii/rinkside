import { createAuth, type Auth } from "./auth";
import { getDb } from "@/db/server";

let auth: Auth | undefined;

/** The authentication of the running app, from AUTH_SECRET and APP_URL. Made on first use. */
export function getAuth(): Auth {
  if (!auth) {
    const secret = process.env.AUTH_SECRET;
    if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be set to a random string of 32 characters or more");
    auth = createAuth({ db: getDb(), secret, baseURL: process.env.APP_URL ?? "http://localhost:3000" });
  }
  return auth;
}
