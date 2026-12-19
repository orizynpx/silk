import { PrismaClient, Role } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";

const prisma = new PrismaClient();

const COMMON_SEEDED_SKILLS: readonly string[] = [
  "Desain Grafis",
  "Public Speaking",
  "Manajemen Acara",
  "Fotografi",
  "Videografi",
  "Editing Video",
  "Copywriting",
  "Media Sosial",
  "MC / Moderator",
  "Sponsorship",
  "Humas",
  "Logistik",
  "Kesekretariatan",
  "Keuangan",
  "Dokumentasi",
  "UI/UX Design",
  "Pengembangan Web",
  "Analisis Data",
  "Kepemimpinan",
  "Negosiasi",
];

function normalizeIdentifier(value: string): string {
  return value.trim().toLowerCase();
}

async function seedSingleAdmin(): Promise<void> {
  const existingAdmin = await prisma.user.findFirst({
    where: { role: Role.admin },
    select: { id: true, username: true, email: true },
  });

  if (existingAdmin) {
    console.log(
      `Single admin already exists (username: ${existingAdmin.username}). Skipping admin creation.`
    );
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  const rawName = process.env.SEED_ADMIN_NAME?.trim() || "Admin SILK";
  const rawUsername = process.env.SEED_ADMIN_USERNAME?.trim();
  const rawEmail = process.env.SEED_ADMIN_EMAIL?.trim();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!supabaseUrl || !supabaseSecretKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY for admin seeding."
    );
  }

  if (!rawUsername || !rawEmail || !password) {
    throw new Error(
      "Missing SEED_ADMIN_USERNAME, SEED_ADMIN_EMAIL, or SEED_ADMIN_PASSWORD for admin seeding."
    );
  }

  const username = normalizeIdentifier(rawUsername);
  const email = normalizeIdentifier(rawEmail);

  const supabaseAdmin = createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data: createdAuth, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        role: Role.admin,
        username,
      },
    });

  if (authError || !createdAuth.user) {
    throw new Error(
      `Failed to provision admin in Supabase Auth: ${authError?.message ?? "unknown error"}`
    );
  }

  const authUserId = createdAuth.user.id;

  try {
    await prisma.user.create({
      data: {
        authUserId,
        name: rawName.slice(0, 255),
        username,
        email,
        authEmail: email,
        role: Role.admin,
      },
    });
    console.log(`Seeded single admin account (username: ${username}).`);
  } catch (dbError) {
    await supabaseAdmin.auth.admin.deleteUser(authUserId).catch((cleanupErr) => {
      console.error("Failed to compensate auth user after DB error:", cleanupErr);
    });
    throw dbError;
  }
}

async function seedCommonSkills(): Promise<void> {
  let count = 0;

  for (const rawName of COMMON_SEEDED_SKILLS) {
    const name = rawName.trim();
    const normalizedName = normalizeIdentifier(name);

    await prisma.skill.upsert({
      where: { normalizedName },
      update: { seeded: true },
      create: {
        name,
        normalizedName,
        seeded: true,
        blacklisted: false,
      },
    });
    count += 1;
  }

  console.log(`Seeded ${count} common skill tags.`);
}

async function main(): Promise<void> {
  await seedSingleAdmin();
  await seedCommonSkills();
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
