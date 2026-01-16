import { pgTable, text, serial, integer, boolean, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// === TABLE DEFINITIONS ===

export const games = pgTable("games", {
  id: serial("id").primaryKey(),
  currentTurn: integer("current_turn").notNull().default(1),
  isGameOver: boolean("is_game_over").notNull().default(false),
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
  // Metadata for logic
  type: text("type").notNull(), // 'economic', 'social'
  // -1 means lower value is "Left", 1 means higher value is "Left" (or whatever convention)
  // Let's standardize: Higher value = More "Right/Conservative", Lower = More "Left/Progressive"
  // But strictly: ideologyDirection maps the slider (0-100) to the ideology axis (-100 to 100)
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
  playerName: string;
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
