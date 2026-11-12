// ============================================================
// Create (or reset) an admin / staff login on a fresh database.
//
// Usage (from the project root, on the server):
//   node --env-file=.env scripts/create-admin.js \
//     --email owner@example.com --mobile 2425551234 \
//     --password 'A-Strong-Password' --first Cicily --last Dean
//
// Optional: --country +1   --role ADMIN|AGENT   (default ADMIN)
// Running it again for the same email resets that user's password.
// ============================================================
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("email");
  const mobileRaw = arg("mobile");
  const password = arg("password");
  const firstName = arg("first");
  const lastName = arg("last");
  const countryCode = arg("country") || "+1";
  const role = (arg("role") || "ADMIN").toUpperCase();

  if (!email || !mobileRaw || !password || !firstName || !lastName) {
    console.error("Missing arguments. Required: --email --mobile --password --first --last");
    process.exit(1);
  }
  if (!["ADMIN", "AGENT"].includes(role)) {
    console.error("--role must be ADMIN or AGENT");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  // Login strips the country code, so store digits only (no +, spaces or dashes).
  const mobileNumber = mobileRaw.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  const hashed = await bcrypt.hash(password, 10);

  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.upsert({
      where: { email },
      update: { password: hashed, role, isActive: true },
      create: {
        email,
        firstName,
        lastName,
        countryCode,
        mobileNumber,
        role,
        password: hashed,
        isActive: true,
      },
    });
    console.log(`OK: ${user.role} ${user.email} (login with mobile ${user.mobileNumber})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Failed:", e.message);
  process.exit(1);
});
