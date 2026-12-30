import fastifyStatic from '@fastify/static';
import type Database from 'better-sqlite3';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { registerSpikeRoutes, type SpikeOptions } from './spike/routes.js';

export interface AppOptions {
  version: string;
  db: Database.Database;
  /** The built GUI folder (web/dist). Tests that don't need the GUI leave it out. */
  webRoot?: string;
  /** true logs to standard output; tests pass a stream to read what would be logged. */
  logger?: boolean | { stream: { write(line: string): void } };
  /** The feasibility spike (#14). Its URLs exist only when this is given, which index.ts does when GGTV_SPIKE=1. */
  spike?: SpikeOptions;
}

export interface Health {
  status: 'ok' | 'error';
  version: string;
  database: 'ok' | 'error';
}

// What the log keeps of each request: the method, the path and the caller. Never the query string, which can carry a
// key (api_key=...) that must not reach the container log.
function logRequest(request: FastifyRequest) {
  return { method: request.method, url: request.url.split('?')[0], remoteAddress: request.ip };
}

function loggerOptions(logger: AppOptions['logger']) {
  if (!logger) {
    return false;
  }
  const serializers = { req: logRequest };
  return logger === true ? { serializers } : { serializers, stream: logger.stream };
}

// GGTV's HTTP server (#11). Later modules add their routes here.
export async function buildApp(options: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: loggerOptions(options.logger) });

  // Used by Docker's HEALTHCHECK (every 30 seconds) and by the GUI's server status. A healthy check writes nothing, so
  // the checks don't fill the container log; a failing one writes one line saying why (#162).
  app.get('/healthz', { logLevel: 'warn' }, async (request, reply) => {
    let database: Health['database'] = 'ok';
    try {
      // A real write and a real read: a read-only, full or damaged /data fails here. (SELECT 1 never touches the file.)
      const write = options.db.prepare(
        "INSERT INTO app_info (key, value) VALUES ('last_health_check', ?) " +
          'ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      );
      write.run(new Date().toISOString());
      options.db.prepare('SELECT MAX(version) AS latest FROM schema_migrations').get();
    } catch (error) {
      database = 'error';
      const code = error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : undefined;
      const reason = `${code === undefined ? '' : ` (${code})`}: ${error instanceof Error ? error.message : String(error)}`;
      request.log.warn({ code }, `Health check failed: GGTV can't use its database${reason}`);
    }
    const body: Health = { status: database === 'ok' ? 'ok' : 'error', version: options.version, database };
    return reply.code(database === 'ok' ? 200 : 503).send(body);
  });

  // Fastify's own not-found handler logs the whole URL, query string included; this one logs only the path, and
  // answers with the same 404 body.
  app.setNotFoundHandler((request, reply) => {
    const route = `${request.method}:${request.url.split('?')[0]}`;
    request.log.info(`Route ${route} not found`);
    return reply.code(404).send({ message: `Route ${route} not found`, error: 'Not Found', statusCode: 404 });
  });

  if (options.spike) {
    registerSpikeRoutes(app, options.spike, options.version);
  }

  if (options.webRoot) {
    await app.register(fastifyStatic, { root: options.webRoot });
  }
  return app;
}
