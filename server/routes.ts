import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // Create Game
  app.post(api.games.create.path, async (req, res) => {
    try {
      const input = api.games.create.input.parse(req.body);
      const gameState = await storage.createGame(input);
      res.status(201).json({ id: gameState.game.id });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      throw err;
    }
  });

  // Get Game State
  app.get(api.games.get.path, async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(404).json({ message: "Invalid ID" });
    
    const gameState = await storage.getGame(id);
    if (!gameState) return res.status(404).json({ message: "Game not found" });
    
    res.json(gameState);
  });

  // Propose Policy
  app.patch(api.policies.update.path, async (req, res) => {
    try {
      const policyId = parseInt(req.params.id);
      const input = api.policies.update.input.parse(req.body);
      const policy = await storage.updatePolicyProposal(policyId, input.proposedValue);
      res.json(policy);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: "Validation failed" });
      }
      res.status(404).json({ message: "Policy not found" });
    }
  });

  // Next Turn Engine
  app.post(api.games.nextTurn.path, async (req, res) => {
    const gameId = parseInt(req.params.id);
    const gameState = await storage.getGame(gameId);
    if (!gameState) return res.status(404).json({ message: "Game not found" });

    const { game, parties, policies } = gameState;
    const currentTurn = game.currentTurn;
    const nextTurn = currentTurn + 1;
    const isElectionTurn = nextTurn % 8 === 0;

    // 1. Process Legislation (Policy Changes)
    const proposedPolicies = policies.filter(p => p.proposedValue !== null && p.proposedValue !== p.currentValue);
    
    for (const p of proposedPolicies) {
      if (p.proposedValue === null) continue;
      
      // Simple logic: if in power (which player implicitly is for now), legislation passes
      // In a real parliament simulation, we'd check seat counts and party ideologies
      // For MVP: Player can pass whatever they want, but public opinion reacts
      await storage.updatePolicyValue(p.id, p.proposedValue);
      await storage.createEvent(gameId, nextTurn, `Legislation passed: ${p.name} changed to ${p.proposedValue}`, 'legislation');
    }

    // 2. Calculate Public Opinion / Polling
    // Logic: Compare current policies to public preference + randomness + momentum
    const totalDiff = policies.reduce((acc, p) => acc + Math.abs(p.currentValue - p.publicPreference), 0);
    const avgDiff = totalDiff / policies.length; // 0 (Perfect) to 100 (Terrible)

    // Player popularity logic
    // Lower diff = Higher popularity
    // 50 is neutral. If diff is 0, popularity -> 80%. If diff is 50, popularity -> 30%.
    const playerPopularityTarget = Math.max(10, 80 - avgDiff);
    
    // Smooth transition (momentum)
    const playerParty = parties.find(p => p.isPlayer)!;
    const newSupport = Math.round(playerParty.baseSupport * 0.8 + playerPopularityTarget * 0.2);
    
    // Distribute remaining support to others proportionally
    const otherParties = parties.filter(p => !p.isPlayer);
    const remainingSupport = 100 - newSupport;
    const totalOtherBase = otherParties.reduce((acc, p) => acc + p.baseSupport, 0);

    const newPollResults: Record<string, number> = {
      [playerParty.id]: newSupport
    };

    // Update DB
    await storage.updatePartySupport(playerParty.id, newSupport);
    
    for (const p of otherParties) {
      const share = p.baseSupport / (totalOtherBase || 1);
      const pSupport = Math.round(remainingSupport * share);
      newPollResults[p.id] = pSupport;
      await storage.updatePartySupport(p.id, pSupport);
    }

    // Save Poll
    await storage.createPoll(gameId, nextTurn, newPollResults);

    // 3. Elections
    if (isElectionTurn) {
      // Allocate seats based on poll results (Proportional Representation - simplified)
      const totalSeats = 500;
      let seatsDistributed = 0;
      
      for (const p of parties) {
        const support = newPollResults[p.id] || 0;
        const seats = Math.floor((support / 100) * totalSeats);
        seatsDistributed += seats;
        await storage.updatePartySeats(p.id, seats);
      }
      
      // Give remainder to winner (simple fix)
      if (seatsDistributed < totalSeats) {
        const winnerId = Object.entries(newPollResults).sort((a, b) => b[1] - a[1])[0][0];
        const winner = parties.find(p => p.id === parseInt(winnerId))!;
        await storage.updatePartySeats(winner.id, winner.currentSeats + (totalSeats - seatsDistributed));
      }

      await storage.createEvent(gameId, nextTurn, "General Election held!", 'election');
    }

    // 4. Advance Turn
    const updatedGame = await storage.updateGameTurn(gameId, nextTurn);
    
    // Return new state
    const newEvents = await db.select().from(events).where(and(eq(events.gameId, gameId), eq(events.turn, nextTurn)));
    
    res.json({
      game: updatedGame,
      events: newEvents
    });
  });

  return httpServer;
}
