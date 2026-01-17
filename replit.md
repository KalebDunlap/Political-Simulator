# Statecraft - Political Strategy Game

## Overview

Statecraft is a turn-based political strategy web game where players control a political party, enact policies, manage public opinion, and compete in elections. The game runs entirely in the browser with a React frontend and Express backend, using PostgreSQL for persistent game state storage.

Core gameplay mechanics:
- Turn-based system where each turn represents 6 months
- Elections occur every 8 turns (4 years)
- Parliament voting system with bloc-based party voting
- Policy management through sliders that propose legislation
- Public opinion tracking with live-updating polling charts
- AI-controlled opposition parties that propose policies

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript, using Vite as the build tool
- **Routing**: Wouter for client-side routing
- **State Management**: TanStack React Query for server state and caching
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with custom presidential blue theme and CSS variables
- **Charts**: Recharts for polling line charts and parliament pie charts

The frontend follows a pages-based structure with shared layout components. Game state is fetched via React Query hooks that communicate with the Express API.

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **API Design**: RESTful endpoints defined in `shared/routes.ts` with Zod schemas for validation
- **Database ORM**: Drizzle ORM for type-safe database queries
- **Build System**: Custom esbuild script for production bundling, Vite dev server for development

The backend uses a storage layer pattern (`server/storage.ts`) that abstracts database operations, making it easier to test and modify data access logic.

### Data Model
Key entities stored in PostgreSQL:
- **Games**: Track current turn and game state
- **Parties**: Store party names, ideology scores (economic/social on -100 to 100 scale), seats, and player status
- **Policies**: Economic and social policies with current values, proposed values, and public preference
- **Polls**: Historical polling data per turn as JSON
- **Events**: Game event log for tracking legislative votes and other happenings

### Shared Code
The `shared/` directory contains code used by both frontend and backend:
- `schema.ts`: Drizzle table definitions and TypeScript types
- `routes.ts`: API route definitions with Zod input/output schemas

This pattern ensures type safety across the full stack.

## External Dependencies

### Database
- **PostgreSQL**: Primary data store, connected via `DATABASE_URL` environment variable
- **Drizzle Kit**: Database migrations managed with `drizzle-kit push`
- **connect-pg-simple**: PostgreSQL session storage (available but sessions not currently implemented)

### UI Libraries
- **Radix UI**: Headless component primitives for accessibility
- **Recharts**: Data visualization for polls and parliament composition
- **Lucide React**: Icon library
- **class-variance-authority**: Component variant management

### Development Tools
- **Vite**: Development server with HMR and production builds
- **TSX**: TypeScript execution for server
- **Replit plugins**: Runtime error overlay, cartographer, and dev banner for Replit environment