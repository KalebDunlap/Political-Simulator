import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { type CreateGameRequest, type UpdatePolicyRequest } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";

export function useGame(id?: number) {
  return useQuery({
    queryKey: [api.games.get.path, id],
    queryFn: async () => {
      if (!id) return null;
      const url = buildUrl(api.games.get.path, { id });
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch game state");
      return api.games.get.responses[200].parse(await res.json());
    },
    enabled: !!id,
  });
}

export function useCreateGame() {
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (data: CreateGameRequest) => {
      const res = await fetch(api.games.create.path, {
        method: api.games.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to create game");
      }
      return api.games.create.responses[201].parse(await res.json());
    },
    onError: (error) => {
      toast({
        title: "Error creating game",
        description: error.message,
        variant: "destructive",
      });
    },
  });
}

export function useNextTurn() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (gameId: number) => {
      const url = buildUrl(api.games.nextTurn.path, { id: gameId });
      const res = await fetch(url, { method: api.games.nextTurn.method });
      
      if (!res.ok) throw new Error("Failed to process next turn");
      return api.games.nextTurn.responses[200].parse(await res.json());
    },
    onSuccess: (data, gameId) => {
      queryClient.invalidateQueries({ queryKey: [api.games.get.path, gameId] });
      
      // Show event summary
      const eventCount = data.events.length;
      if (eventCount > 0) {
        toast({
          title: `Turn ${data.game.currentTurn} Complete`,
          description: `${eventCount} new event${eventCount > 1 ? 's' : ''} occurred. Check the dashboard.`,
        });
      }
    },
  });
}

export function useUpdatePolicy() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ gameId, policyId, updates }: { gameId: number; policyId: number; updates: UpdatePolicyRequest }) => {
      const url = buildUrl(api.policies.update.path, { gameId, id: policyId });
      const res = await fetch(url, {
        method: api.policies.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });

      if (!res.ok) throw new Error("Failed to update policy");
      return api.policies.update.responses[200].parse(await res.json());
    },
    onSuccess: (_, { gameId }) => {
      queryClient.invalidateQueries({ queryKey: [api.games.get.path, gameId] });
      toast({
        title: "Policy Proposed",
        description: "Your policy change will be voted on in the next legislative session.",
      });
    },
  });
}

export function useUpdatePartyIdeology() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ gameId, partyId, ideology }: { gameId: number; partyId: number; ideology: { economic: number; social: number } }) => {
      const url = buildUrl(api.games.updatePartyIdeology.path, { gameId, id: partyId });
      const res = await fetch(url, {
        method: api.games.updatePartyIdeology.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ideology),
      });

      if (!res.ok) throw new Error("Failed to update ideology");
      return api.games.updatePartyIdeology.responses[200].parse(await res.json());
    },
    onSuccess: (_, { gameId }) => {
      queryClient.invalidateQueries({ queryKey: [api.games.get.path, gameId] });
      toast({
        title: "Ideology Updated",
        description: "Your party's political stance has shifted.",
      });
    },
  });
}
