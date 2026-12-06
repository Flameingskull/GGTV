import { buildApp } from './app.js';
import { HOST, PORT, loadConfig } from './config.js';
import { openDatabase, type OpenedDatabase } from './db/open.js';

// GGTV's entry point in the container (#11): open the database, then serve the API and the GUI on port 8410.
const config = loadConfig();

function openOrExit(): OpenedDatabase {
  try {
    return openDatabase(config.dbPath, config.version);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`error: GGTV couldn't open its database at ${config.dbPath}: ${reason}`);
    console.error('If /data is not mounted or GGTV cannot write to it, fix that and start GGTV again.');
    return process.exit(1);
  }
}

const { db } = openOrExit();
const spike = config.spike === null ? undefined : { config: config.spike };
const app = await buildApp({ version: config.version, db, webRoot: config.webRoot, logger: true, spike });
if (config.spike !== null) {
  const state = config.spike.problems.length === 0 ? 'ready' : config.spike.problems.join(' ');
  app.log.warn(`The feasibility spike is on (GGTV_SPIKE=1) under /spike/: ${state}`);
}

// Docker stops the container with SIGTERM: finish open requests, then close the database cleanly.
async function shutdown(signal: string): Promise<void> {
  app.log.info(`${signal} received: shutting down`);
  await app.close();
  db.close();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ port: PORT, host: HOST });
