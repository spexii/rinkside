import { date, integer, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

/** A person who takes part in tournaments. */
export const players = pgTable("players", {
  id: integer().primaryKey().generatedByDefaultAsIdentity(),
  firstName: varchar({ length: 50 }).notNull(),
  lastName: varchar({ length: 50 }).notNull(),
  nicknames: varchar({ length: 255 }),
  birthDate: date({ mode: "string" }),
  additionalInfo: text(),
  /** The storage key of the profile picture, null when there is none. */
  image: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** The team a player picks, for example an NHL team. */
export const teams = pgTable("teams", {
  id: integer().primaryKey().generatedByDefaultAsIdentity(),
  city: varchar({ length: 100 }).notNull(),
  name: varchar({ length: 100 }).notNull(),
  /** Letters and digits only, unique. Checked by the application. */
  initials: varchar({ length: 10 }).notNull().unique(),
  /** The storage key of the logo, null when there is none. */
  logo: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
