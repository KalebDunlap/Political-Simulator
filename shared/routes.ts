import { z } from 'zod';
import { games, parties, policies, polls, events, insertGameSchema } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  games: {
    create: {
      method: 'POST' as const,
      path: '/api/games',
      input: z.object({
        partyName: z.string().min(1),
        ideology: z.enum(['progressive', 'conservative', 'centrist']),
      }),
      responses: {
        201: z.object({ id: z.number() }),
        400: errorSchemas.validation,
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/games/:id',
      responses: {
        200: z.object({
          game: z.custom<typeof games.$inferSelect>(),
          parties: z.array(z.custom<typeof parties.$inferSelect>()),
          policies: z.array(z.custom<typeof policies.$inferSelect>()),
          polls: z.array(z.custom<typeof polls.$inferSelect>()),
          events: z.array(z.custom<typeof events.$inferSelect>()),
        }),
        404: errorSchemas.notFound,
      },
    },
    nextTurn: {
      method: 'POST' as const,
      path: '/api/games/:id/turn',
      responses: {
        200: z.object({
          game: z.custom<typeof games.$inferSelect>(),
          events: z.array(z.custom<typeof events.$inferSelect>()),
        }),
        404: errorSchemas.notFound,
      },
    },
    updatePartyIdeology: {
      method: 'PATCH' as const,
      path: '/api/games/:gameId/parties/:id/ideology',
      input: z.object({
        economic: z.number().min(-100).max(100),
        social: z.number().min(-100).max(100),
      }),
      responses: {
        200: z.custom<typeof parties.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
  },
  policies: {
    update: {
      method: 'PATCH' as const,
      path: '/api/games/:gameId/policies/:id',
      input: z.object({
        proposedValue: z.number().min(0).max(100),
      }),
      responses: {
        200: z.custom<typeof policies.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
