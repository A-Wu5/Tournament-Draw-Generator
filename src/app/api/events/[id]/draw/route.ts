import { prisma } from "@/lib/db";
import {
  blend,
  pairScore,
  snakeGroups,
  roundRobin,
  suggestFormat,
} from "@/lib/engine";
// POST { format?, ratingWeight? } -> generates a DRAFT group draw. TODO: require ADMIN session.
export async function POST(
  req: Request,
  { params }: { params: { id: string } },
) {
  const body = await req.json().catch(() => ({}));
  const ev = await prisma.event.findUnique({ where: { id: params.id } });
  if (!ev) return Response.json({ error: "not found" }, { status: 404 });
  const entries = await prisma.entry.findMany({
    where: { eventId: ev.id, status: { in: ["ACCEPTED", "ADDED"] } },
  });
  const users = await prisma.user.findMany({
    where: {
      id: {
        in: entries
          .flatMap((e) => [e.userId, e.partnerId])
          .filter(Boolean) as string[],
      },
    },
    include: { ratings: true },
  });
  const w = body.ratingWeight ?? 0.7;
  const score = (uid?: string | null) => {
    const r = users
      .find((u) => u.id === uid)
      ?.ratings.find((x) => x.kind === ev.kind);
    return blend(r?.elo ?? 1500, r?.opinion ?? null, w);
  };
  const items = entries.map((e) => ({
    id: e.id,
    seed: e.seed,
    score: pairScore(
      [e.userId, e.partnerId].filter(Boolean).map((u) => score(u)),
    ),
  }));
  const fmt = body.format ?? suggestFormat(items.length);
  const groups = snakeGroups(items, fmt.groups);
  await prisma.$transaction(async (tx) => {
    await tx.match.deleteMany({ where: { eventId: ev.id } });
    await tx.entry.updateMany({
      where: { eventId: ev.id },
      data: { groupId: null },
    });
    await tx.group.deleteMany({ where: { eventId: ev.id } });
    for (const [i, ids] of groups.entries()) {
      const g = await tx.group.create({
        data: { eventId: ev.id, name: `Group ${String.fromCharCode(65 + i)}` },
      });
      await tx.entry.updateMany({
        where: { id: { in: ids } },
        data: { groupId: g.id },
      });
      await tx.match.createMany({
        data: roundRobin(ids).map(([a, b], k) => ({
          eventId: ev.id,
          stage: "GROUP",
          groupId: g.id,
          matchOrder: k + 1,
          aEntryId: a,
          bEntryId: b,
        })),
      });
    }
    await tx.event.update({
      where: { id: ev.id },
      data: {
        status: "DRAW_DRAFT",
        config: JSON.stringify({ format: fmt, ratingWeight: w }),
      },
    });
  });
  return Response.json({ format: fmt, groups });
}
