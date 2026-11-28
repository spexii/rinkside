import { describe, expect, it } from "vitest";
import { ACTIONS, assertCan, can, Forbidden, REQUIRED, type Actor } from "./policy";
import { ROLES } from "./roles";

const actor = (role: Actor["role"]): Actor => ({ id: role, role });
const members = { readAccess: "members" } as const;
const open = { readAccess: "public" } as const;

const READ = ACTIONS.filter((a) => REQUIRED[a] === "read");
const MODERATOR = ACTIONS.filter((a) => REQUIRED[a] === "moderator");
const ADMIN = ACTIONS.filter((a) => REQUIRED[a] === "admin");

describe("policy", () => {
  it("has a rule for every action", () => {
    expect(Object.keys(REQUIRED).sort()).toEqual([...ACTIONS].sort());
  });

  it("lets anyone see the front and info pages", () => {
    for (const settings of [members, open]) {
      expect(can(null, "page:view", settings)).toBe(true);
    }
  });

  it("asks everybody to sign in to read when the site is for members", () => {
    for (const action of READ) {
      expect(can(null, action, members), action).toBe(false);
      for (const role of ROLES) expect(can(actor(role), action, members), `${role} ${action}`).toBe(true);
    }
  });

  it("lets anyone read on a public site, but still not change anything", () => {
    for (const action of READ) expect(can(null, action, open), action).toBe(true);
    for (const action of [...MODERATOR, ...ADMIN]) expect(can(null, action, open), action).toBe(false);
  });

  it("gives a user nothing more than reading", () => {
    for (const action of [...MODERATOR, ...ADMIN]) expect(can(actor("user"), action, members), action).toBe(false);
  });

  it("lets a moderator run tournaments but not delete things or manage users", () => {
    for (const action of MODERATOR) expect(can(actor("moderator"), action, members), action).toBe(true);
    for (const action of ADMIN) expect(can(actor("moderator"), action, members), action).toBe(false);
  });

  it("lets an admin do everything", () => {
    for (const action of ACTIONS) expect(can(actor("admin"), action, members), action).toBe(true);
  });

  it("denies an unknown role", () => {
    const stranger = { id: "x", role: "owner" } as unknown as Actor;
    for (const action of ACTIONS.filter((a) => REQUIRED[a] !== "anyone")) {
      expect(can(stranger, action, open) && REQUIRED[action] !== "read", action).toBe(false);
      expect(can(stranger, action, members), action).toBe(false);
    }
  });

  it("names the examples of the spec", () => {
    expect(REQUIRED["game:reopen"]).toBe("moderator");
    expect(REQUIRED["tournament:reopen"]).toBe("admin");
    expect(REQUIRED["player:delete"]).toBe("admin");
    expect(REQUIRED["ranking-points:edit"]).toBe("moderator");
    expect(REQUIRED["user:manage"]).toBe("admin");
  });

  it("throws Forbidden with whether the person had signed in", () => {
    expect(() => assertCan(null, "game:edit", members)).toThrow(Forbidden);
    try {
      assertCan(null, "game:edit", members);
    } catch (error) {
      expect((error as Forbidden).signedIn).toBe(false);
    }
    try {
      assertCan(actor("user"), "game:edit", members);
    } catch (error) {
      expect((error as Forbidden).signedIn).toBe(true);
    }
    expect(() => assertCan(actor("moderator"), "game:edit", members)).not.toThrow();
  });
});
