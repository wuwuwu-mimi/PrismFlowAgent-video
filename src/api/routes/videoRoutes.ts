import type { FastifyInstance } from 'fastify';
import type { RouteDeps } from '../types.js';
import { SHORT_VIDEO_WRITER_AGENT_ID } from '../../services/agents/defaultAgentIds.js';

interface GenerateScriptBody {
  sourceIds?: unknown;
  agentId?: unknown;
}

export async function registerVideoRoutes(fastify: FastifyInstance, deps: RouteDeps) {
  const { store, context } = deps;

  fastify.post('/api/videos/scripts/generate', async (request, reply) => {
    const body = (request.body || {}) as GenerateScriptBody;
    if (!Array.isArray(body.sourceIds) || body.sourceIds.length === 0 ||
        !body.sourceIds.every((id): id is string => typeof id === 'string' && id.trim().length > 0)) {
      return reply.status(400).send({ error: 'sourceIds must be a non-empty array of strings' });
    }

    const sourceIds = body.sourceIds;
    if (new Set(sourceIds).size !== sourceIds.length) {
      return reply.status(400).send({ error: 'sourceIds must be unique' });
    }

    const items = [];
    const missingIds: string[] = [];
    for (const id of sourceIds) {
      const item = await store.getSourceData(id);
      if (item) items.push(item);
      else missingIds.push(id);
    }
    if (missingIds.length > 0) {
      return reply.status(404).send({
        error: 'Some source items were not found',
        missingIds
      });
    }

    if (!context.videoService) {
      return reply.status(503).send({ error: 'Video script service is not configured' });
    }

    const requestedAgentId = body.agentId;
    const agentId = typeof requestedAgentId === 'string' && requestedAgentId.trim()
      ? requestedAgentId.trim()
      : SHORT_VIDEO_WRITER_AGENT_ID;
    const script = await context.videoService.generateScript(items, agentId);
    return { script };
  });
}
