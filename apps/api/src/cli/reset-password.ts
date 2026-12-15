// Author: RAUSHAN KUMAR CHAUDHARY
import { createPrismaClient } from '@servix/database';
import { passwordSchema } from '@servix/validation';
import { hashPassword } from 'better-auth/crypto';

/**
 * `sudo servix reset-password <email> [--two-factor-off]` — the way back in for someone who cannot sign in:
 * a new password for their account, every session of it ended, and two-factor switched off when asked (a lost
 * phone). Run on the server itself, by root: whoever can do that owns the server anyway. The new password is
 * read from standard input, never from the command line, where other accounts of the server could see it.
 */
const [email, ...flags] = process.argv.slice(2);
const twoFactorOff = flags.includes('--two-factor-off');

async function input(): Promise<string> {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return text.replace(/\r?\n$/, '');
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!email) fail('Usage: servix reset-password <email> [--two-factor-off]');
const password = passwordSchema.safeParse(await input());
if (!password.success) fail(`That password cannot be used: ${password.error.issues.map((i) => i.message.toLowerCase()).join(', ')}.`);

const prisma = createPrismaClient();
try {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true, name: true, twoFactorEnabled: true } });
  if (!user) {
    const known = await prisma.user.findMany({ select: { email: true }, orderBy: { createdAt: 'asc' }, take: 20 });
    fail(`No account has the email ${email}.${known.length ? ` The accounts of this server: ${known.map((u) => u.email).join(', ')}` : ''}`);
  }
  const hash = await hashPassword(password.data);
  await prisma.$transaction(async (tx) => {
    const changed = await tx.account.updateMany({ where: { userId: user.id, providerId: 'credential' }, data: { password: hash } });
    // An account that only ever signed in through Google, Microsoft or GitHub gets a password now.
    if (!changed.count) await tx.account.create({ data: { userId: user.id, accountId: user.id, providerId: 'credential', password: hash } });
    await tx.session.deleteMany({ where: { userId: user.id } });
    if (twoFactorOff) {
      await tx.twoFactor.deleteMany({ where: { userId: user.id } });
      await tx.user.update({ where: { id: user.id }, data: { twoFactorEnabled: false } });
    }
    const member = await tx.member.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'asc' }, select: { organizationId: true } });
    if (member) await tx.auditLog.create({ data: { organizationId: member.organizationId, actorUserId: null, action: 'security.password_reset_on_server', targetType: 'user', targetId: user.id, metadata: { email: email.trim().toLowerCase(), twoFactorOff } } });
  });
  console.log(`The password of ${user.name} (${email}) is changed, and they are signed out everywhere.${twoFactorOff ? ' Two-factor sign-in is switched off.' : user.twoFactorEnabled ? ' Two-factor sign-in is still on (add --two-factor-off when the phone is lost).' : ''}`);
} finally {
  await prisma.$disconnect();
}
