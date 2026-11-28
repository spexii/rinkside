import type { Auth, Role } from "./auth";

export interface NewUser {
  name: string;
  email: string;
  username: string;
  password: string;
  role?: Role;
  /** The player this user is. */
  playerId?: number | null;
}

/**
 * Makes a user with a password, without a sign-in. For the setup page (the first admin) and for scripts. An admin who
 * is signed in makes users with the admin API of Better Auth.
 */
export async function createUser(auth: Auth, input: NewUser) {
  const context = await auth.$context;
  const user = await context.internalAdapter.createUser({
    name: input.name,
    email: input.email.toLowerCase(),
    emailVerified: false,
    username: input.username.toLowerCase(),
    displayUsername: input.username,
    role: input.role ?? "user",
    playerId: input.playerId ?? null,
  }, { method: "admin" });
  await context.internalAdapter.createAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await context.password.hash(input.password),
  });

  return user;
}
