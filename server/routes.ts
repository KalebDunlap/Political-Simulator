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

    // Random Pop-up Events disabled
    const isEventTurn = false; // game.currentTurn % Math.floor(Math.random() * 3 + 3) === 0;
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
        // Calculate party's ideal policy position based on ideology
        // Ideology scale: -100 (far left) to +100 (far right)
        // Policy slider: 0 (left/public) to 100 (right/private)
        // Mapping: ideology -100 → slider 0, ideology 0 → slider 50, ideology +100 → slider 100
        const ideology = p.type === 'economic' ? party.ideologyEconomic : party.ideologySocial;
        const idealPosition = (ideology + 100) / 2; // Maps -100→0, 0→50, 100→100
        
        // Vote YES if the proposed value is closer to (or same distance from) the party's ideal position
        const currentDistance = Math.abs(p.currentValue - idealPosition);
        const proposedDistance = Math.abs(p.proposedValue - idealPosition);
        
        // Support if proposed is closer to ideal, or if party is the proposer
        let support = proposedDistance < currentDistance;
        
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
    
    // Policy Values (Slider semantics: 0=left/public/max, 100=right/private/min)
    // Tax Rate: 0 = Max Taxes, 100 = Taxes Abolished
    // Healthcare: 0 = Universal Free, 100 = Private
    // Education: 0 = Free Public, 100 = Fully Private
    // Welfare: 0 = Generous, 100 = None
    // Law Enforcement: 0 = Defunded, 100 = Maximum Policing
    // Military: 0 = Minimal, 100 = Maximum
    const taxRate = currentPolicies.find(p => p.name === "Tax Rate")?.currentValue ?? 30;
    const healthcare = currentPolicies.find(p => p.name === "Public Healthcare")?.currentValue ?? 50;
    const environment = currentPolicies.find(p => p.name === "Environmental Regs")?.currentValue ?? 40;
    const educationPolicy = currentPolicies.find(p => p.name === "Education Subsidies")?.currentValue ?? 70;
    const welfare = currentPolicies.find(p => p.name === "Welfare")?.currentValue ?? 40;
    const military = currentPolicies.find(p => p.name === "Military Strength")?.currentValue ?? 50;
    const lawEnforcement = currentPolicies.find(p => p.name === "Law Enforcement")?.currentValue ?? 50;

    // Budget Calculation (unchanged logic - this was correct)
    const taxRevenueFactor = (100 - taxRate) / 100;
    const revenue = (taxRevenueFactor * game.gdp * 2);
    const healthcareCost = (100 - healthcare) * 0.4;
    const educationCost = (100 - educationPolicy) * 0.3;
    const welfareCost = (100 - welfare) * 0.5;
    const militaryCost = military * 0.6;
    const policeCost = lawEnforcement * 0.2;
    const totalExpenditure = healthcareCost + educationCost + welfareCost + militaryCost + policeCost;
    const budgetSurplus = Math.round(revenue - totalExpenditure);

    // ===== STAT SYSTEM WITH STRONG EFFECTS FOR EXTREME POLICIES =====
    
    // Store previous values for momentum calculation
    const prevGdp = game.gdp;
    const prevEmployment = game.employment;
    const prevCrime = game.crime;
    const prevEducation = game.education;
    
    // Helper: Extreme policy multiplier - effects are MUCH stronger at 0 or 100
    const extremeMultiplier = (value: number) => {
      const distFromCenter = Math.abs(value - 50);
      return 1 + (distFromCenter / 50) * 1.5; // 1x at center, 2.5x at extremes
    };
    
    // 1. EDUCATION STAT (affected by education policy and budget)
    // Low slider (free public education) = BETTER education
    // Extreme: No education funding (100) should devastate education
    const educationPolicyEffect = ((100 - educationPolicy) / 20 - 2.5) * extremeMultiplier(educationPolicy); // -5 to +5 at extremes
    const budgetEducationBonus = budgetSurplus > 0 ? Math.min(budgetSurplus / 15, 2) : Math.max(budgetSurplus / 20, -3);
    const newEducation = Math.min(100, Math.max(0, 
      game.education + educationPolicyEffect + budgetEducationBonus
    ));
    
    // 2. EMPLOYMENT (affected by GDP, education, welfare balance, military)
    const gdpEmploymentEffect = (game.gdp - 50) / 12; // -4.2 to +4.2
    const educationEmploymentEffect = (newEducation - 50) / 20; // stronger effect
    // Moderate welfare is best
    const welfareEmploymentEffect = welfare < 30 ? -1 : (welfare > 70 ? -1.5 : 0.5);
    const militaryJobsEffect = military / 50; // military creates jobs
    // Max taxes (slider 0) crushes business hiring
    const taxEmploymentEffect = ((taxRate - 50) / 20) * extremeMultiplier(taxRate); // -5 to +5 at extremes
    const newEmployment = Math.min(100, Math.max(0,
      game.employment + gdpEmploymentEffect + educationEmploymentEffect + welfareEmploymentEffect + militaryJobsEffect + taxEmploymentEffect
    ));
    
    // 3. GDP (affected by employment, education, taxes, environment)
    const employmentGdpEffect = (newEmployment - 50) / 10; // -5 to +5
    const educationGdpEffect = (newEducation - 50) / 15; // stronger productivity boost
    // MAX TAXES (slider 0) should CRUSH GDP - extreme effect
    const taxGdpEffect = ((taxRate - 50) / 15) * extremeMultiplier(taxRate); // -8 to +8 at extremes
    const envGdpEffect = (environment - 50) / 40;
    const deficitPenalty = budgetSurplus < -30 ? (budgetSurplus + 30) / 15 : 0; // stronger debt crisis
    const newGdp = Math.min(100, Math.max(0,
      game.gdp + employmentGdpEffect + educationGdpEffect + taxGdpEffect + envGdpEffect + deficitPenalty
    ));
    
    // 4. CRIME (affected by law enforcement, employment, welfare)
    // NO POLICE (slider 0) should cause crime to SKYROCKET
    const policeEffect = ((lawEnforcement - 50) / 8) * extremeMultiplier(lawEnforcement); // -12 to +12 at extremes
    const unemploymentCrimeEffect = (50 - newEmployment) / 10; // stronger unemployment crime link
    // Good welfare (low slider) reduces desperation crime
    const welfareCrimeEffect = (50 - welfare) / 15; // stronger effect
    const economicStressCrime = (50 - newGdp) / 20; // stronger GDP-crime link
    const newCrime = Math.min(100, Math.max(0,
      game.crime - policeEffect + unemploymentCrimeEffect - welfareCrimeEffect + economicStressCrime
    ));
    
    // 5. HAPPINESS (DERIVED from other stats - not incremental!)
    // This is calculated fresh each turn based on current conditions
    const gdpHappiness = newGdp * 0.25; // 25% weight
    const employmentHappiness = newEmployment * 0.25; // 25% weight
    const safetyCrimeHappiness = (100 - newCrime) * 0.20; // 20% weight (inverted - low crime = happy)
    const educationHappiness = newEducation * 0.15; // 15% weight
    // Public services make people happy
    const healthcareHappiness = (100 - healthcare) * 0.08; // 8% weight (free healthcare = happier)
    const welfareHappiness = (100 - welfare) * 0.07; // 7% weight (welfare = happier)
    const newHappiness = Math.round(
      gdpHappiness + employmentHappiness + safetyCrimeHappiness + educationHappiness + healthcareHappiness + welfareHappiness
    );
    
    await storage.updateGameIndicators(gameId, { 
      gdp: Math.round(newGdp), 
      happiness: Math.min(100, Math.max(0, newHappiness)), 
      crime: Math.round(newCrime),
      employment: Math.round(newEmployment),
      education: Math.round(newEducation),
      budgetSurplus
    });

    // ===== POLLING SYSTEM WITH MASSIVE SWINGS (up to 30% per turn) =====
    
    // Calculate momentum (are things getting better or worse?)
    const gdpMomentum = newGdp - prevGdp;
    const employmentMomentum = newEmployment - prevEmployment;
    const crimeMomentum = prevCrime - newCrime; // inverted - crime going down is good
    const educationMomentum = newEducation - prevEducation;
    const overallMomentum = (gdpMomentum + employmentMomentum + crimeMomentum + educationMomentum) / 4;
    
    // Policy alignment with public preference
    const totalDiff = currentPolicies.reduce((acc, p) => acc + Math.abs(p.currentValue - p.publicPreference), 0);
    const avgDiff = totalDiff / currentPolicies.length;
    const policyAlignmentBonus = (30 - avgDiff) / 2; // -15 to +15 based on alignment
    
    // MAIN POLLING CALCULATION - designed for up to 30% swings
    // Base performance score from happiness (our derived composite stat)
    const performanceScore = newHappiness; // 0-100 based on all stats
    
    // MASSIVE momentum effect - rapid changes cause huge polling swings
    const momentumEffect = overallMomentum * 3; // -30 to +30 swing possible per turn!
    
    // Add significant turn-by-turn randomness (plus or minus 3 to 8 points)
    const randomSwing = (Math.random() * 5 + 3) * (Math.random() > 0.5 ? 1 : -1);
    
    // Calculate target support based primarily on performance
    // Performance score directly translates: 0 happiness = 10% support, 100 happiness = 90% support
    const rawSupport = 10 + (performanceScore * 0.8) + momentumEffect + policyAlignmentBonus + randomSwing;
    
    // Less blending = more responsive (20% previous, 80% new calculation)
    const targetSupport = Math.max(5, Math.min(95, rawSupport));
    const previousSupport = playerParty.baseSupport;
    const newSupport = Math.round(previousSupport * 0.2 + targetSupport * 0.8);
    
    const otherParties = parties.filter(p => !p.isPlayer);
    let remainingSupport = 100 - newSupport;
    
    const newPollResults: Record<string, number> = {
      [playerParty.id]: newSupport
    };

    await storage.updatePartySupport(playerParty.id, newSupport);
    
    // Add randomness to other parties too
    const otherBaseWeights = otherParties.map(p => ({
      id: p.id,
      weight: p.baseSupport + (Math.random() * 10 - 5)
    }));
    const totalWeight = otherBaseWeights.reduce((acc, p) => acc + Math.max(1, p.weight), 0);

    for (const p of otherBaseWeights) {
      const share = Math.max(1, p.weight) / (totalWeight || 1);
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
      
      // Filter out parties that no longer exist in the current game instance if any
      const currentPartyIds = parties.map(p => p.id);
      const sortedParties = parties
        .filter(p => newPollResults[p.id] !== undefined)
        .sort((a, b) => (newPollResults[b.id] || 0) - (newPollResults[a.id] || 0));

      if (seatsDistributed < totalSeats && sortedParties.length > 0) {
        const winnerId = sortedParties[0].id;
        seatsByParty[winnerId] += (totalSeats - seatsDistributed);
      }

      for (const p of parties) {
        await storage.updatePartySeats(p.id, seatsByParty[p.id] || 0);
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

  // Delete Game
  app.delete("/api/games/:id", async (req, res) => {
    const gameId = parseInt(req.params.id);
    if (isNaN(gameId)) return res.status(400).json({ message: "Invalid ID" });
    
    await storage.deleteGame(gameId);
    res.json({ success: true });
  });

  // Handle Decision
  app.post("/api/games/:id/decision", async (req, res) => {
    const gameId = parseInt(req.params.id);
    const { optionId } = req.body;
    const gameState = await storage.getGame(gameId);
    if (!gameState || !gameState.game.pendingDecision) {
      return res.status(404).json({ message: "No pending decision" });
    }

    const decision = gameState.game.pendingDecision as any;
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

    await db.update(games).set({ pendingDecision: null }).where(eq(games.id, gameId));
    await storage.createEvent(gameId, gameState.game.currentTurn, `DECISION: ${decision.title} - ${option.text}`, 'news');

    res.json({ success: true });
  });

  return httpServer;
}
