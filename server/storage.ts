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
  updatePartyIdeology(id: number, economic: number, social: number): Promise<Party>;
  createParty(party: any): Promise<Party>;
  updateGameIndicators(id: number, indicators: { gdp: number, happiness: number, crime: number, employment: number, education: number, budgetSurplus?: number }): Promise<void>;
  
  // Events & History
  createPoll(gameId: number, turn: number, results: Record<string, number>): Promise<Poll>;
  createEvent(gameId: number, turn: number, message: string, type: string): Promise<GameEvent>;
  getEventsByTurn(gameId: number, turn: number): Promise<GameEvent[]>;
}

export class DatabaseStorage implements IStorage {
  async createGame(request: CreateGameRequest): Promise<FullGameState> {
    const [game] = await db.insert(games).values({
      gdp: 100,
      crime: 20,
      happiness: 60,
      employment: 95,
      education: 70,
    }).returning();

    // 1. Create Player Party
    const playerIdeologyValues = {
      progressive: { eco: -60, soc: -60, name: "Progressive Alliance", color: "#dc2626" },
      conservative: { eco: 60, soc: 60, name: "National Union", color: "#2563eb" },
      centrist: { eco: 0, soc: 0, name: "Democratic Bloc", color: "#fbbf24" },
    };
    const pVals = playerIdeologyValues[request.ideology];

    const [playerParty] = await db.insert(parties).values({
      gameId: game.id,
      name: request.partyName || pVals.name,
      color: pVals.color,
      ideologyEconomic: pVals.eco,
      ideologySocial: pVals.soc,
      baseSupport: 40,
      currentSeats: 260,
      isPlayer: true,
    }).returning();

    // 2. Create AI Parties
    const ideologies: ('progressive' | 'conservative' | 'centrist')[] = ['progressive', 'conservative', 'centrist'];
    const aiIdeologies = ideologies.filter(i => i !== request.ideology);
    
    const aiParties = [];
    for (let i = 0; i < aiIdeologies.length; i++) {
      const idType = aiIdeologies[i];
      const aiVals = playerIdeologyValues[idType];
      const [party] = await db.insert(parties).values({
        gameId: game.id,
        name: aiVals.name,
        color: aiVals.color,
        ideologyEconomic: aiVals.eco,
        ideologySocial: aiVals.soc,
        baseSupport: i === 0 ? 35 : 15,
        currentSeats: i === 0 ? 190 : 50,
        isPlayer: false,
      }).returning();
      aiParties.push(party);
    }

    // 3. Create Default Policies
    const initialPolicies = [
      { name: "Tax Rate", type: "economic", desc: "General income tax level", val: 30 },
      { name: "Public Healthcare", type: "economic", desc: "Funding for public health", val: 50 },
      { name: "Welfare", type: "economic", desc: "Social safety net and unemployment benefits", val: 40 },
      { name: "Environmental Regs", type: "economic", desc: "Strictness of environmental laws", val: 40 },
      { name: "Civil Liberties", type: "social", desc: "Freedom of speech and assembly protections", val: 70 },
      { name: "Immigration Control", type: "social", desc: "Strictness of border control", val: 50 },
      { name: "Law Enforcement", type: "social", desc: "Funding and powers of police", val: 50 },
      { name: "Gay Rights", type: "social", desc: "Legal protections and marriage equality", val: 60 },
      { name: "Education Subsidies", type: "social", desc: "Government funding for schools and universities", val: 70 },
      { name: "Military Strength", type: "defense", desc: "Spending on defense and armed forces", val: 50 },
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
        publicPreference: Math.round(50 + (Math.random() * 20 - 10)),
      }).returning();
      createdPolicies.push(poly);
    }

    // 4. Initial Poll
    const initialResults: Record<string, number> = {
      [playerParty.id]: 40,
    };
    aiParties.forEach((p, i) => {
      initialResults[p.id] = i === 0 ? 35 : 15;
    });

    const [poll] = await db.insert(polls).values({
      gameId: game.id,
      turn: 1,
      results: initialResults,
    }).returning();

    return {
      game,
      parties: [playerParty, ...aiParties],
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
    const gamePolls = await db.select().from(polls).where(eq(polls.gameId, id)).orderBy(desc(polls.turn));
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

  async updatePolicyProposal(id: number, proposedValue: number, partyId?: number): Promise<Policy> {
    const [policy] = await db.update(policies)
      .set({ proposedValue, proposingPartyId: partyId })
      .where(eq(policies.id, id))
      .returning();
    return policy;
  }

  async updatePolicyValue(id: number, value: number): Promise<void> {
    await db.update(policies)
      .set({ currentValue: value, proposedValue: value, proposingPartyId: null })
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

  async updatePartyIdeology(id: number, economic: number, social: number): Promise<Party> {
    const [party] = await db.update(parties)
      .set({ ideologyEconomic: economic, ideologySocial: social })
      .where(eq(parties.id, id))
      .returning();
    return party;
  }

  async createParty(party: Partial<Party> & { gameId: number; name: string }): Promise<Party> {
    const [newParty] = await db.insert(parties).values({
      gameId: party.gameId,
      name: party.name,
      color: party.color ?? "#000000",
      ideologyEconomic: party.ideologyEconomic ?? 0,
      ideologySocial: party.ideologySocial ?? 0,
      baseSupport: party.baseSupport ?? 0,
      currentSeats: party.currentSeats ?? 0,
      isPlayer: party.isPlayer ?? false,
    }).returning();
    return newParty;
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

  async updateGameIndicators(id: number, indicators: { gdp: number, happiness: number, crime: number, employment: number, education: number, budgetSurplus?: number }): Promise<void> {
    await db.update(games)
      .set(indicators)
      .where(eq(games.id, id));
  }
}

export const storage = new DatabaseStorage();
