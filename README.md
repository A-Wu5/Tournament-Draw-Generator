# Tournament Draw Generator

Next.js 14 + TypeScript + Prisma (SQLite dev / Postgres prod).

    npm install && cp .env.example .env && npx prisma db push && npm run dev

- `prisma/schema.prisma` – users, separate singles/doubles ratings (+ persistent admin opinion), events, entries (solo or pair), groups, matches.
- `src/lib/engine.ts` – Elo + opinion blend, format suggestion, tiered snake seeding, round robin order, standings with configurable tiebreakers (H2H, point diff all/tied-only, points), seeded bracket slots with byes.
- `POST /api/events/:id/draw` – generates a draft group draw and round-robin match order.
