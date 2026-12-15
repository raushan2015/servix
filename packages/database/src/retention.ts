// Author: RAUSHAN KUMAR CHAUDHARY
import type { PrismaClient } from './generated/prisma/client.js';

/**
 * How long the records the server writes by itself are kept, in days. Without a limit these tables grow for as
 * long as the server runs. What a person wrote or set up — conversations in their list, settings, people, keys —
 * is not in this list and is never removed here.
 */
export const RETENTION_DAYS = {
  /** Who changed what. A year: long enough to look back at an incident found late. */
  auditLog: 365,
  /** Recent Activity on the dashboard. */
  activity: 90,
  /** Recent System Activity (the monitor writes a line at every change of state). */
  systemEvent: 90,
  /** The bell in the top bar. */
  notification: 90,
  /** Alerts that are over; one that is still open stays however old it is. */
  resolvedAlert: 90,
  /** Conversations put aside by /new on Telegram (they leave the list at once and are kept this long). One deleted on the page is gone at once. */
  deletedChat: 30,
  /** Sessions and one-time codes after their end. */
  expired: 1,
} as const;

const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000);

/** Remove what is older than its limit. Returns the number of rows removed per table (for the log). */
export async function pruneRecords(prisma: PrismaClient, now = new Date()): Promise<Record<string, number>> {
  const older = (days: number) => ({ lt: daysBefore(now, days) });
  const counts = {
    audit_log: await prisma.auditLog.deleteMany({ where: { createdAt: older(RETENTION_DAYS.auditLog) } }),
    activity: await prisma.activity.deleteMany({ where: { createdAt: older(RETENTION_DAYS.activity) } }),
    system_event: await prisma.systemEvent.deleteMany({ where: { createdAt: older(RETENTION_DAYS.systemEvent) } }),
    notification: await prisma.notification.deleteMany({ where: { createdAt: older(RETENTION_DAYS.notification) } }),
    alert: await prisma.alert.deleteMany({ where: { resolvedAt: older(RETENTION_DAYS.resolvedAlert) } }),
    // The messages of a conversation go with it.
    chat: await prisma.chat.deleteMany({ where: { archivedAt: older(RETENTION_DAYS.deletedChat) } }),
    session: await prisma.session.deleteMany({ where: { expiresAt: older(RETENTION_DAYS.expired) } }),
    verification: await prisma.verification.deleteMany({ where: { expiresAt: older(RETENTION_DAYS.expired) } }),
    // A file of an email that never left (the API removes the others itself).
    email_attachment: await prisma.emailAttachment.deleteMany({ where: { createdAt: older(RETENTION_DAYS.expired) } }),
    connect_pairing_code: await prisma.connectPairingCode.deleteMany({ where: { expiresAt: older(RETENTION_DAYS.expired) } }),
    connect_request: await prisma.connectRequest.deleteMany({
      where: {
        status: { in: ['expired', 'cancelled', 'rejected', 'failed'] },
        updatedAt: older(RETENTION_DAYS.deletedChat),
      },
    }),
    connect_event: await prisma.connectEvent.deleteMany({ where: { createdAt: older(RETENTION_DAYS.activity) } }),
    connect_permission_request: await prisma.connectPermissionRequest.deleteMany({
      where: {
        status: { in: ['expired', 'cancelled', 'rejected'] },
        updatedAt: older(RETENTION_DAYS.deletedChat),
      },
    }),
    connect_operation: await prisma.connectOperation.deleteMany({ where: { createdAt: older(RETENTION_DAYS.activity) } }),
    compute_protection_event: await prisma.computeProtectionEvent.deleteMany({ where: { createdAt: older(RETENTION_DAYS.activity) } }),
    compute_diagnostic_run: await prisma.computeDiagnosticRun.deleteMany({
      where: {
        status: { in: ['passed', 'failed', 'cancelled', 'terminated'] },
        createdAt: older(RETENTION_DAYS.activity),
      },
    }),
    compute_reservation: await prisma.computeReservation.deleteMany({
      where: {
        state: { in: ['rejected', 'released', 'expired', 'revoked'] },
        updatedAt: older(RETENTION_DAYS.activity),
      },
    }),
    compute_scheduling_decision: await prisma.computeSchedulingDecision.deleteMany({
      where: { createdAt: older(RETENTION_DAYS.activity) },
    }),
    compute_workload_event: await prisma.computeWorkloadEvent.deleteMany({
      where: { createdAt: older(RETENTION_DAYS.activity) },
    }),
    compute_workload: await prisma.computeWorkload.deleteMany({
      where: {
        state: { in: ['completed', 'failed', 'cancelled'] },
        updatedAt: older(RETENTION_DAYS.activity),
      },
    }),
  };
  return Object.fromEntries(Object.entries(counts).map(([table, r]) => [table, r.count]));
}
