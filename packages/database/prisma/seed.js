// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Development seed — the administrator login from the root .env and their workspace, which owns the server:
 * the same as registering through the app on a fresh install. Nothing else; the service registry is filled in
 * by the API at start.
 *
 * Idempotent: deletes the organization and recreates it. The administrator is
 * upserted and an existing profile is left as it is.
 */
import { config } from 'dotenv';
import { hashPassword } from 'better-auth/crypto';
import { createPrismaClient } from '../src/index.js';
config({ path: '../../.env', quiet: true });
const prisma = createPrismaClient();
const ORG_SLUG = 'techshan';
const FOUNDER_EMAIL = process.env.ADMIN_EMAIL ?? 'founder@techshan.ai';
const FOUNDER_PASSWORD = process.env.ADMIN_PASSWORD;
const FOUNDER_TZ = 'Asia/Tokyo';
async function main() {
    if (!FOUNDER_PASSWORD)
        throw new Error('Set ADMIN_PASSWORD in .env');
    await prisma.organization.deleteMany({ where: { slug: ORG_SLUG } });
    // ── Founder ── upserted (not recreated) so existing sign-in sessions and the profile survive a re-seed.
    const founder = await prisma.user.upsert({
        where: { email: FOUNDER_EMAIL },
        create: { email: FOUNDER_EMAIL, name: 'Raushan', emailVerified: true, timezone: FOUNDER_TZ, language: 'en' },
        update: { emailVerified: true },
    });
    // Better Auth credential account (accountId = user id); password follows .env.
    const password = await hashPassword(FOUNDER_PASSWORD);
    await prisma.account.deleteMany({ where: { userId: founder.id, providerId: 'credential' } });
    await prisma.account.create({ data: { userId: founder.id, accountId: founder.id, providerId: 'credential', password } });
    // ── Organization ──
    const org = await prisma.organization.create({
        data: {
            name: 'TECHSHAN',
            slug: ORG_SLUG,
            kind: 'company',
            timezone: FOUNDER_TZ,
            hostOwner: true,
            members: { create: { userId: founder.id, role: 'owner', title: 'Administrator' } },
        },
    });
    console.log(`Seeded "${org.name}" — login: ${FOUNDER_EMAIL}`);
}
main()
    .catch((err) => {
    console.error(err);
    process.exitCode = 1;
})
    .finally(() => prisma.$disconnect());
