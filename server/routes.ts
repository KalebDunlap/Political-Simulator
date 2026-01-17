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

  // Update Party Ideology
  app.patch(api.games.updatePartyIdeology.path, async (req, res) => {
    try {
      const partyId = parseInt(req.params.id);
      const input = api.games.updatePartyIdeology.input.parse(req.body);
      const party = await storage.updatePartyIdeology(partyId, input.economic, input.social);
      res.json(party);
    } catch (err) {
      res.status(404).json({ message: "Party not found" });
    }
  });

  // Propose Policy
  app.patch(api.policies.update.path, async (req, res) => {
    try {
      const policyId = parseInt(req.params.id);
      const input = api.policies.update.input.parse(req.body);
      // For now, assume player is proposing if manually called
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

    // 1. Process AI Proposals
    const nextProposeTurn = game.currentTurn % 4 === 0; // Simplified logic for demo
    if (nextProposeTurn) {
      const aiParties = parties.filter(p => !p.isPlayer);
      for (const p of aiParties) {
        const randomPolicy = policies[Math.floor(Math.random() * policies.length)];
        let proposal = randomPolicy.currentValue;
        if (randomPolicy.type === 'economic') {
          if (p.ideologyEconomic > 0 && proposal < 80) proposal += 10;
          else if (p.ideologyEconomic < 0 && proposal > 20) proposal -= 10;
        } else {
          if (p.ideologySocial > 0 && proposal < 80) proposal += 10;
          else if (p.ideologySocial < 0 && proposal > 20) proposal -= 10;
        }
        
        if (proposal !== randomPolicy.currentValue) {
          await storage.updatePolicyProposal(randomPolicy.id, proposal, p.id);
        }
      }
    }

    // 2. Process Legislation (Voting)
    // Refetch policies to include AI proposals
    const allPolicies = await storage.getPolicies(gameId);
    const activeProposals = allPolicies.filter(p => p.proposedValue !== null && p.proposedValue !== p.currentValue);
    
    for (const p of activeProposals) {
      if (p.proposedValue === null) continue;
      
      let yesVotes = 0;
      let noVotes = 0;
      
      for (const party of parties) {
        // Vote based on ideology alignment
        const isRightLeaning = p.proposedValue > p.currentValue;
        let support = false;
        
        if (p.type === 'economic') {
          support = isRightLeaning ? party.ideologyEconomic > 0 : party.ideologyEconomic < 0;
        } else {
          support = isRightLeaning ? party.ideologySocial > 0 : party.ideologySocial < 0;
        }
        
        // Proposing party always votes YES
        if (party.id === p.proposingPartyId) support = true;
        
        if (support) yesVotes += party.currentSeats;
        else noVotes += party.currentSeats;
      }
      
      const proposer = parties.find(party => party.id === p.proposingPartyId);
      const proposerName = proposer ? proposer.name : "Government";

      if (yesVotes > noVotes) {
        await storage.updatePolicyValue(p.id, p.proposedValue);
        await storage.createEvent(gameId, nextTurn, `${proposerName}'s bill passed: ${p.name} changed to ${p.proposedValue} (${yesVotes} vs ${noVotes})`, 'legislation');
      } else {
        await storage.updatePolicyValue(p.id, p.currentValue); // Reset proposal
        await storage.createEvent(gameId, nextTurn, `${proposerName}'s bill failed: ${p.name} remain at ${p.currentValue} (${yesVotes} vs ${noVotes})`, 'legislation');
      }
    }

    // 3. Calculate Public Opinion / Polling
    const currentPolicies = await storage.getPolicies(gameId);
    const playerParty = parties.find(p => p.isPlayer)!;
    
    // Policy Effects on Indicators
    const taxRate = currentPolicies.find(p => p.name === "Tax Rate")?.currentValue || 30;
    const healthcare = currentPolicies.find(p => p.name === "Public Healthcare")?.currentValue || 50;
    const environment = currentPolicies.find(p => p.name === "Environmental Regs")?.currentValue || 40;
    const education = currentPolicies.find(p => p.name === "Education")?.currentValue || 70;

    // Update Indicators
    const newGdp = Math.min(100, Math.max(0, game.gdp + (taxRate < 40 ? 1 : -1)));
    const newHappiness = Math.min(100, Math.max(0, game.happiness + (healthcare > 60 ? 1 : -1) + (taxRate < 30 ? 1 : -1)));
    const newCrime = Math.min(100, Math.max(0, game.crime + (game.happiness < 40 ? 1 : -1)));
    
    await storage.updateGameIndicators(gameId, { 
      gdp: newGdp, 
      happiness: newHappiness, 
      crime: newCrime 
    });

    const totalDiff = currentPolicies.reduce((acc, p) => acc + Math.abs(p.currentValue - p.publicPreference), 0);
    const avgDiff = totalDiff / currentPolicies.length;

    const playerPopularityTarget = Math.max(5, 85 - avgDiff);
    const newSupport = Math.round(playerParty.baseSupport * 0.7 + playerPopularityTarget * 0.3);
    
    const otherParties = parties.filter(p => !p.isPlayer);
    const remainingSupport = 100 - newSupport;
    const totalOtherBase = otherParties.reduce((acc, p) => acc + p.baseSupport, 0);

    const newPollResults: Record<string, number> = {
      [playerParty.id]: newSupport
    };

    await storage.updatePartySupport(playerParty.id, newSupport);
    
    for (const p of otherParties) {
      const share = p.baseSupport / (totalOtherBase || 1);
      const pSupport = Math.round(remainingSupport * share);
      newPollResults[p.id] = pSupport;
      await storage.updatePartySupport(p.id, pSupport);
    }

    await storage.createPoll(gameId, nextTurn, newPollResults);

    // 4. Elections
    if (isElectionTurn) {
      const totalSeats = 500;
      let seatsDistributed = 0;
      
      const seatsByParty: Record<number, number> = {};
      for (const p of parties) {
        const support = newPollResults[p.id] || 0;
        const seats = Math.floor((support / 100) * totalSeats);
        seatsDistributed += seats;
        seatsByParty[p.id] = seats;
      }
      
      const sortedParties = [...parties].sort((a, b) => (newPollResults[b.id] || 0) - (newPollResults[a.id] || 0));
      if (seatsDistributed < totalSeats) {
        const winnerId = sortedParties[0].id;
        seatsByParty[winnerId] += (totalSeats - seatsDistributed);
      }

      for (const p of parties) {
        await storage.updatePartySeats(p.id, seatsByParty[p.id]);
      }

      const playerWon = seatsByParty[playerParty.id] >= 251;
      const playerInOpposition = seatsByParty[playerParty.id] < 150; // Simple logic
      let electionMsg = "General Election held!";
      if (playerWon) electionMsg = "We Won! The party has secured a majority.";
      else if (playerInOpposition) electionMsg = "We Lost. The party is now in opposition.";
      else electionMsg = "No party won an outright majority.";

      await storage.createEvent(gameId, nextTurn, electionMsg, 'election');
    }

    const updatedGame = await storage.updateGameTurn(gameId, nextTurn);
    const newEvents = await storage.getEventsByTurn(gameId, nextTurn);
    
    res.json({
      game: updatedGame,
      events: newEvents
    });
  });

  return httpServer;
}
