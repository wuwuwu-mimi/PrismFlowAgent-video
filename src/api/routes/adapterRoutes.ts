import type { FastifyInstance } from 'fastify';
import type { RouteDeps } from '../types.js';

export async function registerAdapterRoutes(fastify: FastifyInstance, _deps: RouteDeps) {
  fastify.post('/api/adapters/import-opml', async (_request, reply) => {
    return reply.status(403).send({
      error: '当前版本暂不支持新增或导入自定义数据源'
    });
  });
}
