import { notFound, redirect } from "next/navigation";
import { getActor } from "@/auth/session";
import { getDb } from "@/db/server";
import { Forbidden } from "@/policy/policy";
import { createContext, type ServiceContext } from "@/services/context";

/** The context for the services of this request: the database, who is signed in and the settings. */
export async function requestContext(): Promise<ServiceContext> {
  return createContext(getDb(), await getActor());
}

/**
 * Runs a read of a page. Somebody not signed in goes to the login page, and somebody who may not see it gets a not-found
 * page, so a page does not say that it exists.
 */
export async function guarded<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof Forbidden) {
      if (!error.signedIn) redirect("/login");
      notFound();
    }
    throw error;
  }
}
