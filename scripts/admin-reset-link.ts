import { PrismaClient, Role } from "@prisma/client";
import {
  buildPasswordResetUrl,
  issuePasswordResetToken,
} from "../src/lib/domain/password-reset";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const admin = await prisma.user.findFirst({
    where: { role: Role.admin },
    select: { id: true, username: true, email: true },
  });

  if (!admin) {
    throw new Error(
      "Single admin account was not found. Run `npm run db:seed` first."
    );
  }

  const issued = await issuePasswordResetToken({
    userId: admin.id,
    issuedById: null,
    issuedByName: "system-cli",
    source: "cli",
    prismaClient: prisma,
  });

  const url = buildPasswordResetUrl(issued.rawToken);
  const expiresWib = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(issued.expiresAt);

  console.log("Single-use admin password reset link generated (valid for 1 hour):");
  console.log(`Admin username : ${admin.username}`);
  console.log(`Expires at     : ${expiresWib} WIB (${issued.expiresAt.toISOString()})`);
  console.log(`Reset URL      : ${url}`);
}

main()
  .catch((error: unknown) => {
    console.error("Failed to generate admin reset link:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
