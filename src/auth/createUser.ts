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

/** A value that cannot be used for an account. The `field` is the one to show the message at. */
export class InvalidUser extends Error {
  constructor(
    readonly field: "name" | "email" | "username" | "password",
    message: string,
  ) {
    super(message);
    this.name = "InvalidUser";
  }
}

/** The same limits Better Auth keeps for sign-in: a username of 3 to 30 letters, digits, underscores and dots. */
export function validateNewUser(input: NewUser): void {
  if (input.name.trim() === "" || input.name.length > 100) throw new InvalidUser("name", "The name must be 1 to 100 characters");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email) || input.email.length > 254) throw new InvalidUser("email", "The email is not valid");
  if (!/^[a-zA-Z0-9_.]{3,30}$/.test(input.username)) {
    throw new InvalidUser("username", "The username must be 3 to 30 letters, digits, underscores or dots");
  }
  if (input.password.length < 8 || input.password.length > 128) {
    throw new InvalidUser("password", "The password must be 8 to 128 characters");
  }
}

/**
 * Makes a user with a password, without a sign-in. For the setup page (the first admin) and for scripts. An admin who
 * is signed in makes users with the admin API of Better Auth.
 */
export async function createUser(auth: Auth, input: NewUser) {
  validateNewUser(input);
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

  return { ...user, role: input.role ?? "user" };
}
