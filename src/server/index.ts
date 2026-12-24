import { join } from 'node:path';
import { createServer } from './server.ts';

const root = join(import.meta.dir, '../..');
const port = Number(process.env.PORT || 3017);
if (!Number.isInteger(port) || port < 0 || port > 65535)
  throw new Error(`Invalid PORT: ${process.env.PORT}`);

const server = createServer({
  log: true,
  port,
  // Local only by default; the container sets 0.0.0.0 and publishes the port on localhost.
  hostname: process.env.HOST || '127.0.0.1',
  dataDir: process.env.DATA_DIR || './data',
  distDir: join(root, 'dist'),
  debugScans: process.env.DEBUG_SCANS === '1',
});
console.log(`AR Cars listening on port ${server.port}`);

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  await server.stop();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
