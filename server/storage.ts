import { db } from "./db";
import {
  games, parties, policies, polls, events,
  type Game, type Party, type Policy, type Poll, type GameEvent,
  type CreateGameRequest, type FullGameState
} from "@shared/schema";
import { eq, and, desc } from "drizzle-orm";

export interface IStorage {
  // Game Management
  createGame(request: CreateGameRequest): Promise<FullGameState>;
  getGame(id: number): Promise<FullGameState | undefined>;
  updateGameTurn(id: number, turn: number): Promise<Game>;
  
  // Policies
  getPolicies(gameId: number): Promise<Policy[]>;
  updatePolicyProposal(id: number, proposedValue: number): Promise<Policy>;
  updatePolicyValue(id: number, value: number): Promise<void>;
  
  // Parties & Polls
  getParties(gameId: number): Promise<Party[]>;
  updatePartySeats(id: number, seats: number): Promise<void>;
  updatePartySupport(id: number, support: number): Promise<void>;
  
  // Events & History
  createPoll(gameId: number, turn: number, results: Record<string, number>): Promise<Poll>;
  createEvent(gameId: number, turn: number, message: string, type: string): Promise<GameEvent>;
  getEventsByTurn(gameId: number, turn: number): Promise<GameEvent[]>;
}

export class DatabaseStorage implements IStorage {
  async createGame(request: CreateGameRequest): Promise<FullGameState> {
    const [game] = await db.insert(games).values({}).returning();

    // 1. Create Player Party
    const playerIdeologyValues = {
      progressive: { eco: -60, soc: -60 },
      conservative: { eco: 60, soc: 60 },
      centrist: { eco: 0, soc: 0 },
    };
    const pVals = playerIdeologyValues[request.ideology];

    const [playerParty] = await db.insert(parties).values({
      gameId: game.id,
      name: request.partyName,
      color: "#2563eb", // Blue-600
      ideologyEconomic: pVals.eco,
      ideologySocial: pVals.soc,
      baseSupport: 35,
      currentSeats: 0,
      isPlayer: true,
    }).returning();

    // 2. Create AI Parties
    // Opposition 1 (Main rival)
    const [opp1] = await db.insert(parties).values({
      gameId: game.id,
      name: request.ideology === 'progressive' ? "Conservative Union" : "Progressive Alliance",
      color: "#dc2626", // Red-600
      ideologyEconomic: -pVals.eco,
      ideologySocial: -pVals.soc,
      baseSupport: 35,
      currentSeats: 0,
      isPlayer: false,
    }).returning();

    // Opposition 2 (Minor third party)
    const [opp2] = await db.insert(parties).values({
      gameId: game.id,
      name: "Liberal Democrats", // Generic third party
      color: "#fbbf24", // Amber-400
      ideologyEconomic: 10,
      ideologySocial: -20,
      baseSupport: 15, // Remaining 15%ish
      currentSeats: 0,
      isPlayer: false,
    }).returning();

    // 3. Create Default Policies
    const initialPolicies = [
      { name: "Tax Rate", type: "economic", desc: "General income tax level", val: 30 },
      { name: "Public Healthcare", type: "economic", desc: "Funding for public health", val: 50 },
      { name: "Environmental Regs", type: "economic", desc: "Strictness of environmental laws", val: 40 },
      { name: "Civil Liberties", type: "social", desc: "Freedom of speech and assembly protections", val: 70 },
      { name: "Immigration Control", type: "social", desc: "Strictness of border control", val: 50 },
    ];

    const createdPolicies: Policy[] = [];
    for (const p of initialPolicies) {
      const [poly] = await db.insert(policies).values({
        gameId: game.id,
        name: p.name,
        description: p.desc,
        type: p.type,
        currentValue: p.val,
        proposedValue: p.val,
        publicPreference: Math.round(50 + (Math.random() * 20 - 10)), // Randomize slightly
      }).returning();
      createdPolicies.push(poly);
    }

    // 4. Initial Poll
    const initialResults = {
      [playerParty.id]: 40,
      [opp1.id]: 40,
      [opp2.id]: 20,
    };
    const [poll] = await db.insert(polls).values({
      gameId: game.id,
      turn: 1,
      results: initialResults,
    }).returning();

    return {
      game,
      parties: [playerParty, opp1, opp2],
      policies: createdPolicies,
      polls: [poll],
      events: [],
    };
  }

  async getGame(id: number): Promise<FullGameState | undefined> {
    const [game] = await db.select().from(games).where(eq(games.id, id));
    if (!game) return undefined;

    const gameParties = await db.select().from(parties).where(eq(parties.gameId, id));
    const gamePolicies = await db.select().from(policies).where(eq(policies.gameId, id));
    const gamePolls = await db.select().from(polls).where(eq(polls.gameId, id));
    const gameEvents = await db.select().from(events).where(eq(events.gameId, id)).orderBy(desc(events.turn));

    return {
      game,
      parties: gameParties,
      policies: gamePolicies,
      polls: gamePolls,
      events: gameEvents,
    };
  }

  async updateGameTurn(id: number, turn: number): Promise<Game> {
    const [game] = await db.update(games)
      .set({ currentTurn: turn })
      .where(eq(games.id, id))
      .returning();
    return game;
  }

  async getPolicies(gameId: number): Promise<Policy[]> {
    return await db.select().from(policies).where(eq(policies.gameId, gameId));
  }

  async updatePolicyProposal(id: number, proposedValue: number): Promise<Policy> {
    const [policy] = await db.update(policies)
      .set({ proposedValue })
      .where(eq(policies.id, id))
      .returning();
    return policy;
  }

  async updatePolicyValue(id: number, value: number): Promise<void> {
    await db.update(policies)
      .set({ currentValue: value, proposedValue: value })
      .where(eq(policies.id, id));
  }

  async getParties(gameId: number): Promise<Party[]> {
    return await db.select().from(parties).where(eq(parties.gameId, gameId));
  }

  async updatePartySeats(id: number, seats: number): Promise<void> {
    await db.update(parties)
      .set({ currentSeats: seats })
      .where(eq(parties.id, id));
  }

  async updatePartySupport(id: number, support: number): Promise<void> {
    await db.update(parties)
      .set({ baseSupport: support })
      .where(eq(parties.id, id));
  }

  async createPoll(gameId: number, turn: number, results: Record<string, number>): Promise<Poll> {
    const [poll] = await db.insert(polls).values({
      gameId,
      turn,
      results,
    }).returning();
    return poll;
  }

  async createEvent(gameId: number, turn: number, message: string, type: string): Promise<GameEvent> {
    const [event] = await db.insert(events).values({
      gameId,
      turn,
      message,
      type,
    }).returning();
    return event;
  }

  async getEventsByTurn(gameId: number, turn: number): Promise<GameEvent[]> {
    return await db.select().from(events).where(and(eq(events.gameId, gameId), eq(events.turn, turn)));
  }
}

export const storage = new DatabaseStorage();
