import { isRole, ROLES, type Role } from "./roles";

/** Who has to sign in to read: `members` is everybody (the default), `public` only those who change things. */
export type ReadAccess = "members" | "public";

/** The person doing something. `null` is somebody who has not signed in. */
export interface Actor {
  id: string;
  role: Role;
  /** The player the user is, if linked. */
  playerId?: number | null;
}

/**
 * Everything a person can try to do. Add the action here and in `REQUIRED` below: a test checks every action has a
 * rule, and anything not allowed is denied.
 */
export const ACTIONS = [
  // The front page and the info pages
  "page:view",
  // Reading (see `ReadAccess`)
  "tournament:view",
  "player:view",
  "team:view",
  "stats:view",
  "ranking:view",
  "media:view",
  "info:view",
  "token:manage",
  // Moderators run tournaments
  "tournament:create",
  "tournament:edit",
  "tournament:entries",
  "tournament:schedule",
  "tournament:lottery",
  "tournament:playoffs",
  "tournament:close",
  "game:create",
  "game:edit",
  "game:delete",
  "game:reopen",
  "media:manage",
  "player:create",
  "player:edit",
  "ranking-points:edit",
  "account:edit-own",
  // Admins
  "tournament:reopen",
  "tournament:delete",
  "player:delete",
  "team:manage",
  "user:manage",
  "settings:edit",
] as const;
export type Action = (typeof ACTIONS)[number];

/** "anyone": without signing in. "read": see `ReadAccess`. A role: that role and the ones above it. */
type Requirement = "anyone" | "read" | Role;

export const REQUIRED: Readonly<Record<Action, Requirement>> = {
  "page:view": "anyone",
  "tournament:view": "read",
  "player:view": "read",
  "team:view": "read",
  "stats:view": "read",
  "ranking:view": "read",
  "media:view": "read",
  "info:view": "read",
  "token:manage": "user",
  "tournament:create": "moderator",
  "tournament:edit": "moderator",
  "tournament:entries": "moderator",
  "tournament:schedule": "moderator",
  "tournament:lottery": "moderator",
  "tournament:playoffs": "moderator",
  "tournament:close": "moderator",
  "game:create": "moderator",
  "game:edit": "moderator",
  "game:delete": "moderator",
  "game:reopen": "moderator",
  "media:manage": "moderator",
  "player:create": "moderator",
  "player:edit": "moderator",
  "ranking-points:edit": "moderator",
  "account:edit-own": "moderator",
  "tournament:reopen": "admin",
  "tournament:delete": "admin",
  "player:delete": "admin",
  "team:manage": "admin",
  "user:manage": "admin",
  "settings:edit": "admin",
};

export interface PolicySettings {
  readAccess: ReadAccess;
}

const rank = (role: Role) => ROLES.indexOf(role);

/** Whether the person may do the action. Everything not listed, or from an unknown role, is denied. */
export function can(actor: Actor | null, action: Action, settings: PolicySettings): boolean {
  const required = REQUIRED[action];
  if (required === undefined) return false;
  if (required === "anyone") return true;

  if (required === "read") {
    if (settings.readAccess === "public") return true;
    return actor !== null && isRole(actor.role);
  }

  return actor !== null && isRole(actor.role) && rank(actor.role) >= rank(required);
}

/** Like `can`, but throws, for the services: the web and API layers turn it into a 401 or 403. */
export class Forbidden extends Error {
  constructor(
    readonly action: Action,
    readonly signedIn: boolean,
  ) {
    super(`Not allowed: ${action}`);
    this.name = "Forbidden";
  }
}

export function assertCan(actor: Actor | null, action: Action, settings: PolicySettings): void {
  if (!can(actor, action, settings)) throw new Forbidden(action, actor !== null);
}

/**
 * A user may change their own player's details only if they are a moderator or an admin (they can anyway edit players),
 * so being linked adds nothing for now. Kept as the one place to change that.
 */
export function ownsPlayer(actor: Actor | null, playerId: number): boolean {
  return actor !== null && actor.playerId === playerId;
}
