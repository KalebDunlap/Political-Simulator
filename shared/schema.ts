import { pgTable, text, serial, integer, boolean, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// === TABLE DEFINITIONS ===

export const games = pgTable("games", {
  id: serial("id").primaryKey(),
  currentTurn: integer("current_turn").notNull().default(1),
  isGameOver: boolean("is_game_over").notNull().default(false),
  gdp: integer("gdp").notNull().default(100),
  crime: integer("crime").notNull().default(20),
  happiness: integer("happiness").notNull().default(60),
  employment: integer("employment").notNull().default(95),
  education: integer("education").notNull().default(70),
  budgetSurplus: integer("budget_surplus").notNull().default(0), // In billions or relative units
  pendingDecision: jsonb("pending_decision"), // { title, message, options: [{text, effects}] }
});

export const parties = pgTable("parties", {
  id: serial("id").primaryKey(),
  gameId: integer("game_id").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  // Ideology: -100 (Left/Libertarian) to 100 (Right/Authoritarian)
  ideologyEconomic: integer("ideology_economic").notNull().default(0),
  ideologySocial: integer("ideology_social").notNull().default(0),
  baseSupport: integer("base_support").notNull().default(0),
  currentSeats: integer("current_seats").notNull().default(0),
  isPlayer: boolean("is_player").notNull().default(false),
});

export const policies = pgTable("policies", {
  id: serial("id").primaryKey(),
  gameId: integer("game_id").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  // 0-100 scale
  currentValue: integer("current_value").notNull().default(50),
  proposedValue: integer("proposed_value"), // If different from current, it's a proposal
  proposingPartyId: integer("proposing_party_id"), // Track who proposed it
  // Metadata for logic
  type: text("type").notNull(), // 'economic', 'social'
  // publicPreference: The "ideal" value for the general public (can shift)
  publicPreference: integer("public_preference").notNull().default(50),
});

export const polls = pgTable("polls", {
  id: serial("id").primaryKey(),
  gameId: integer("game_id").notNull(),
  turn: integer("turn").notNull(),
  // JSON object: { [partyId]: percentage }
  results: jsonb("results").notNull(),
});

export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  gameId: integer("game_id").notNull(),
  turn: integer("turn").notNull(),
  message: text("message").notNull(),
  type: text("type").notNull(), // 'election', 'legislation', 'news'
});

// === RELATIONS ===

export const gamesRelations = relations(games, ({ many }) => ({
  parties: many(parties),
  policies: many(policies),
  polls: many(polls),
  events: many(events),
}));

export const partiesRelations = relations(parties, ({ one }) => ({
  game: one(games, {
    fields: [parties.gameId],
    references: [games.id],
  }),
}));

export const policiesRelations = relations(policies, ({ one }) => ({
  game: one(games, {
    fields: [policies.gameId],
    references: [games.id],
  }),
}));

export const pollsRelations = relations(polls, ({ one }) => ({
  game: one(games, {
    fields: [polls.gameId],
    references: [games.id],
  }),
}));

export const eventsRelations = relations(events, ({ one }) => ({
  game: one(games, {
    fields: [events.gameId],
    references: [games.id],
  }),
}));

// === API SCHEMAS ===

export const insertGameSchema = createInsertSchema(games);
export const insertPartySchema = createInsertSchema(parties).omit({ id: true });
export const insertPolicySchema = createInsertSchema(policies).omit({ id: true });

// === TYPES ===

export type Game = typeof games.$inferSelect;
export type Party = typeof parties.$inferSelect;
export type Policy = typeof policies.$inferSelect;
export type Poll = typeof polls.$inferSelect;
export type GameEvent = typeof events.$inferSelect;

export type CreateGameRequest = {
  partyName: string;
  ideology: 'progressive' | 'conservative' | 'centrist';
};

export type UpdatePolicyRequest = {
  proposedValue: number;
};

export type FullGameState = {
  game: Game;
  parties: Party[];
  policies: Policy[];
  polls: Poll[];
  events: GameEvent[];
};
