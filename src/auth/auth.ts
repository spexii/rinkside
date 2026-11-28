import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, username } from "better-auth/plugins";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";
import { createAccessControl } from "better-auth/plugins/access";
import type { Database } from "@/db/client";
import * as schema from "@/db/schema";
import { ROLES, type Role } from "@/policy/roles";

export { ROLES, type Role };

// Better Auth's own permissions only cover managing users. What each role may do in Rinkside is decided in the
// policy module, so the moderator and the user have none here.
const ac = createAccessControl(defaultStatements);
const roles = { user: ac.newRole({}), moderator: ac.newRole({}), admin: adminAc };

export interface AuthOptions {
  db: Database;
  /** The secret that signs the sessions: a long random string. */
  secret: string;
  /** Where the app is reached from, for example https://rinkside.example.com. */
  baseURL: string;
}

/**
 * Sign-in with a username or an email, and a password. There is no sign-up: an admin makes the accounts (and the
 * first one is made by the setup page). Sending mail is not set up, so a password is reset by an admin.
 */
export function createAuth({ db, secret, baseURL }: AuthOptions) {
  return betterAuth({
    secret,
    baseURL,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: schema.users, session: schema.sessions, account: schema.accounts, verification: schema.verifications },
    }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8 },
    user: {
      additionalFields: {
        // The player this user is. Only an admin sets it (input: false keeps it out of the user's own updates).
        playerId: { type: "number", required: false, input: false },
      },
    },
    // nextCookies must be last: it lets server actions set the session cookie
    plugins: [username(), admin({ ac, roles, defaultRole: "user", adminRoles: ["admin"] }), nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
