import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { db } from "./db";
import { games } from "@shared/schema";
import { eq } from "drizzle-orm";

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
    const nextProposeTurn = game.currentTurn % Math.floor(Math.random() * 4 + 3) === 0;
    if (nextProposeTurn) {
      const aiParties = parties.filter(p => !p.isPlayer);
      for (const p of aiParties) {
        // Filter policies that aren't already aligned
        const eligiblePolicies = policies.filter(poly => {
          if (poly.type === 'economic') {
            return (p.ideologyEconomic > 20 && poly.currentValue < 80) || (p.ideologyEconomic < -20 && poly.currentValue > 20);
          } else {
            return (p.ideologySocial > 20 && poly.currentValue < 80) || (p.ideologySocial < -20 && poly.currentValue > 20);
          }
        });

        if (eligiblePolicies.length > 0) {
          const randomPolicy = eligiblePolicies[Math.floor(Math.random() * eligiblePolicies.length)];
          let proposal = randomPolicy.currentValue;
          if (randomPolicy.type === 'economic') {
            if (p.ideologyEconomic > 0) proposal = Math.min(100, proposal + 15);
            else proposal = Math.max(0, proposal - 15);
          } else {
            if (p.ideologySocial > 0) proposal = Math.min(100, proposal + 15);
            else proposal = Math.max(0, proposal - 15);
          }
          
          if (proposal !== randomPolicy.currentValue) {
            await storage.updatePolicyProposal(randomPolicy.id, proposal, p.id);
          }
        }
      }
    }

    // Random Pop-up Events
    const isEventTurn = game.currentTurn % Math.floor(Math.random() * 3 + 3) === 0;
    if (isEventTurn && !game.pendingDecision) {
      const randomEvents = [
        {
          title: "Economic Crisis Looms",
          message: "Global markets are in turmoil. Economists suggest immediate stimulus to prevent a recession.",
          options: [
            { id: 1, text: "Bail out major industries", effects: { gdp: 5, happiness: -5, support: 5 } },
            { id: 2, text: "Let markets correct themselves", effects: { gdp: -10, happiness: -10, support: -10 } }
          ]
        },
        {
          title: "Social Unrest",
          message: "Protests have broken out in the capital over rising living costs. How should the government respond?",
          options: [
            { id: 1, text: "Increase social spending", effects: { gdp: -5, happiness: 10, support: 10 } },
            { id: 2, text: "Deploy more police forces", effects: { crime: -10, happiness: -15, support: -5 } }
          ]
        }
      ];

      const event = randomEvents[Math.floor(Math.random() * randomEvents.length)];
      await db.update(games).set({ pendingDecision: event }).where(eq(games.id, gameId));
      
      return res.json({
        game: { ...game, pendingDecision: event },
        events: await storage.getEventsByTurn(gameId, currentTurn),
        decisionRequired: true
      });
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
    const taxRate = currentPolicies.find(p => p.name === "Tax Rate")?.currentValue ?? 30;
    const healthcare = currentPolicies.find(p => p.name === "Public Healthcare")?.currentValue ?? 50;
    const environment = currentPolicies.find(p => p.name === "Environmental Regs")?.currentValue ?? 40;
    const education = currentPolicies.find(p => p.name === "Education Subsidies")?.currentValue ?? 70;
    const welfare = currentPolicies.find(p => p.name === "Welfare")?.currentValue ?? 40;
    const military = currentPolicies.find(p => p.name === "Military Strength")?.currentValue ?? 50;
    const crimeRate = currentPolicies.find(p => p.name === "Law Enforcement")?.currentValue ?? 50;

    // Budget Calculation
    // Revenue from Tax Rate (GDP scaled)
    // Inverse relationship: High taxRate (close to 0 on slider) should mean high revenue
    // Slider: 0 = Max Taxes, 100 = Abolished
    const taxRevenueFactor = (100 - taxRate) / 100;
    const revenue = (taxRevenueFactor * game.gdp * 2); // Multiplier for better numbers
    
    // Costs from other policies
    // Inverse relationship: High value (right on slider) means low cost/private
    // healthcare: 0 = Universal, 100 = Private
    const healthcareCost = (100 - healthcare) * 0.4;
    const educationCost = (100 - education) * 0.3;
    const welfareCost = (100 - welfare) * 0.5;
    const militaryCost = military * 0.6; // This one was correct
    const policeCost = crimeRate * 0.2; // This one was correct
    const totalExpenditure = healthcareCost + educationCost + welfareCost + militaryCost + policeCost;
    const budgetSurplus = Math.round(revenue - totalExpenditure);

    // Update Indicators with stronger effects
    // If budget is in deep deficit, it hurts GDP
    const deficitPenalty = budgetSurplus < -20 ? -3 : 0;
    const newGdp = Math.min(100, Math.max(0, game.gdp + (taxRate < 35 ? 2 : -2) + (military > 60 ? 1 : 0) + deficitPenalty));
    const newHappiness = Math.min(100, Math.max(0, game.happiness + (healthcare > 60 ? 2 : -2) + (welfare > 60 ? 2 : -2) + (taxRate < 25 ? 2 : -1)));
    const newCrime = Math.min(100, Math.max(0, game.crime + (crimeRate > 60 ? -3 : 2) + (game.happiness < 40 ? 2 : -1)));
    const newEmployment = Math.min(100, Math.max(0, game.employment + (newGdp > 60 ? 1 : -1) - (taxRate > 70 ? 2 : 0)));
    const newEducation = Math.min(100, Math.max(0, game.education + (education > 60 ? 2 : -2)));
    
    await storage.updateGameIndicators(gameId, { 
      gdp: newGdp, 
      happiness: newHappiness, 
      crime: newCrime,
      employment: newEmployment,
      education: newEducation,
      budgetSurplus
    });

    const totalDiff = currentPolicies.reduce((acc, p) => acc + Math.abs(p.currentValue - p.publicPreference), 0);
    const avgDiff = totalDiff / currentPolicies.length;

    // Happiness effect on popularity
    const happinessModifier = (game.happiness - 50) / 5; // e.g., 60 happiness = +2 popularity
    const playerPopularityTarget = Math.max(5, Math.min(95, 85 - avgDiff + happinessModifier));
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

  // Handle Decision
  app.post("/api/games/:id/decision", async (req, res) => {
    try {
      const gameId = parseInt(req.params.id);
      const { optionId } = req.body;
      const gameState = await storage.getGame(gameId);
      if (!gameState || !gameState.game.pendingDecision) {
        return res.status(404).json({ message: "No pending decision" });
      }

      const decision = gameState.game.pendingDecision as any;
      // Ensure we find the option by ID correctly
      const option = decision.options.find((o: any) => o.id === optionId);
      
      if (!option) {
        return res.status(400).json({ message: "Invalid option" });
      }

      const { gdp, happiness, crime, employment, education } = gameState.game;
      await storage.updateGameIndicators(gameId, {
        gdp: Math.min(100, Math.max(0, gdp + (option.effects.gdp || 0))),
        happiness: Math.min(100, Math.max(0, happiness + (option.effects.happiness || 0))),
        crime: Math.min(100, Math.max(0, crime + (option.effects.crime || 0))),
        employment: Math.min(100, Math.max(0, employment + (option.effects.employment || 0))),
        education: Math.min(100, Math.max(0, education + (option.effects.education || 0)))
      });

      if (option.effects.support) {
        const p = gameState.parties.find(party => party.isPlayer);
        if (p) await storage.updatePartySupport(p.id, Math.min(100, Math.max(0, p.baseSupport + option.effects.support)));
      }

      // Explicitly clear the decision in the database
      await db.update(games).set({ pendingDecision: null }).where(eq(games.id, gameId));
      await storage.createEvent(gameId, gameState.game.currentTurn, `DECISION: ${decision.title} - ${option.text}`, 'news');

      res.json({ success: true });
    } catch (error) {
      console.error("Route error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  return httpServer;
}
