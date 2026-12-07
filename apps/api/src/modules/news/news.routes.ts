import type { FastifyInstance } from 'fastify';
import { newsHeadlinesQuerySchema } from '@saarthi/shared';
import { ok, parseQuery } from '../../lib/http';
import { requireAuth } from '../../server/guards';
import { listHeadlines } from './news.service';

/**
 * Industry headlines for the signed-in account.
 *
 * Open to every signed-in user, as the home page is: there is no permission to
 * hold, and which headlines come back is decided from the session, so no
 * account can ask for another kind's set.
 */
export async function newsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.authenticate);

  app.get('/headlines', async (request, reply) => {
    const auth = requireAuth(request);
    const query = parseQuery(newsHeadlinesQuerySchema, request.query);
    return ok(reply, await listHeadlines(auth, query));
  });
}
