import type { FastifyInstance } from 'fastify';
import { achievementDefinition, raiseScoreDisputeSchema } from '@saarthi/shared';
import { errors } from '../../lib/errors';
import { created, ok, parseBody } from '../../lib/http';
import { authenticateDeviceRequest } from '../devices/device-auth';
import { isDriversOwnPhone } from '../devices/driver-phone.rules';
import { driverAchievementRows, driverScoreDetail } from '../drivers/driver-score.service';
import { raiseScoreDispute } from '../drivers/driver-score-dispute.service';
import { AuditAction, recordAudit } from '../audit/audit.service';
import { requireTerminal } from './terminal.service';
import { authorizedSessionForTerminal } from './session.service';
import { terminalLimit } from './terminal-http';

/**
 * The signed-on driver's own score, badges and disputes, on their own phone.
 *
 * A fitted terminal shows a score band and nothing more (see `terminalDriver`):
 * it is a shared screen, and a score is not something to leave in a cab for the
 * next driver to read. A driver's own phone is theirs, so it gets the whole
 * explainable score and the right to dispute it.
 */
export async function terminalScoreRoutes(app: FastifyInstance): Promise<void> {
  /** The caller's driver, once it is established the device is their phone. */
  async function ownDriver(request: Parameters<typeof authenticateDeviceRequest>[0]) {
    const terminal = requireTerminal(await authenticateDeviceRequest(request));
    const session = await authorizedSessionForTerminal(terminal.device.id);
    if (!session.driverUserId || !(await isDriversOwnPhone(terminal.device.id, session.driverId))) {
      throw errors.forbidden('Your score is shown on your own phone, not on a shared terminal.');
    }
    return { terminal, driverId: session.driverId, userId: session.driverUserId };
  }

  app.get('/score', { config: terminalLimit(20) }, async (request, reply) => {
    const { driverId } = await ownDriver(request);
    const [score, achievements] = await Promise.all([
      driverScoreDetail(driverId),
      driverAchievementRows(driverId),
    ]);

    return ok(reply, {
      score,
      // The phone has no copy of the badge catalogue, so the words travel with
      // the progress.
      achievements: achievements.map((row) => {
        const definition = achievementDefinition(row.code);
        return {
          ...row,
          name: definition?.name ?? row.code,
          description: definition?.description ?? '',
          criteria: definition?.criteria ?? '',
          tier: definition?.tier ?? 'BRONZE',
        };
      }),
    });
  });

  app.post('/score/disputes', { config: terminalLimit(10) }, async (request, reply) => {
    const { terminal, driverId, userId } = await ownDriver(request);
    const input = parseBody(raiseScoreDisputeSchema, request.body);
    const dispute = await raiseScoreDispute({ driverId, userId }, input);

    await recordAudit({
      action: AuditAction.DRIVER_SCORE_DISPUTED,
      entityType: 'Driver',
      entityId: driverId,
      organizationId: terminal.organizationId,
      actorUserId: userId,
      after: { disputeId: dispute.id, scoreEventId: input.scoreEventId, reason: input.reason },
    });

    return created(reply, dispute);
  });
}
