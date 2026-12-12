import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiPort = process.env.PRICE_PULSE_DEV_API_PORT || '3101';
const environment = {
  ...process.env,
  PORT: apiPort,
  PRICE_PULSE_API_URL: process.env.PRICE_PULSE_API_URL || `http://127.0.0.1:${apiPort}`,
};
const concurrentlyPath = resolve(projectRoot, 'node_modules', 'concurrently', 'dist', 'bin', 'index.js');
const child = spawn(process.execPath, [
  concurrentlyPath,
  '-k',
  '-n', 'api,web',
  '-c', 'cyan,green',
  'node server/index.mjs',
  'vite --host 0.0.0.0',
], { cwd: projectRoot, env: environment, stdio: 'inherit' });

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}

child.on('error', (error) => {
  console.error(`Could not start Price Pulse development servers: ${error.message}`);
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
