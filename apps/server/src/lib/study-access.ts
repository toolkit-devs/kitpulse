import { prisma } from "@kit-pulse/database";

export async function canAccessStudy(studyId: string, userId: string): Promise<boolean> {
  const study = await prisma.study.findFirst({
    where: {
      id: studyId,
      OR: [
        { createdById: userId },
        { members: { some: { userId } } },
      ],
    },
    select: { id: true },
  });
  return !!study;
}

export async function canEditStudy(studyId: string, userId: string): Promise<boolean> {
  const study = await prisma.study.findFirst({
    where: {
      id: studyId,
      OR: [
        { createdById: userId },
        { members: { some: { userId, role: "EDIT" } } },
      ],
    },
    select: { id: true },
  });
  return !!study;
}

export async function canManageMembers(studyId: string, userId: string): Promise<boolean> {
  const study = await prisma.study.findFirst({
    where: { id: studyId, createdById: userId },
    select: { id: true },
  });
  return !!study;
}

export async function getStudyIdsForUser(userId: string): Promise<string[]> {
  const [owned, shared] = await Promise.all([
    prisma.study.findMany({
      where: { createdById: userId },
      select: { id: true },
    }),
    prisma.studyMember.findMany({
      where: { userId },
      select: { studyId: true },
    }),
  ]);

  const ids = new Set([
    ...owned.map((s) => s.id),
    ...shared.map((m) => m.studyId),
  ]);

  return Array.from(ids);
}
