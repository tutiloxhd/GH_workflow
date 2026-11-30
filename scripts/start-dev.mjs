import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const api = join(root, 'apps', 'api');
const web = join(root, 'apps', 'web');
const services = [
  ['API', api, 'dev'],
  ['Frontend', web, 'start'],
  ['Sincronizador', api, 'sync'],
  ['Notificaciones worker', api, 'notifications:worker'],
  ['Notificaciones scheduler', api, 'notifications:scheduler'],
];

for (const directory of [api, web]) {
  if (!existsSync(join(directory, 'node_modules'))) {
    console.error(`Faltan dependencias en ${directory}. Instálalas antes de iniciar.`);
    process.exit(1);
  }
}

if (!existsSync(join(api, '.env'))) {
  console.error('Falta apps/api/.env. Revisa LEVANTAR-PROYECTO.md.');
  process.exit(1);
}

const npmCli = process.env.npm_execpath;
if (!npmCli) {
  console.error('Ejecuta este comando mediante npm run dev.');
  process.exit(1);
}

const children = new Map();
let stopping = false;

async function checkPort(port, host) {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(port, host, () => probe.close(resolve));
  });
}

async function waitForApi() {
  const deadline = Date.now() + 30_000;
  while (!stopping && Date.now() < deadline) {
    try {
      const response = await fetch('http://127.0.0.1:3000/api/health', {
        signal: AbortSignal.timeout(1500),
      });
      if (response.ok && (await response.json()).database === 'up') return;
    } catch {
      // El proceso puede seguir compilando mientras el puerto todavía está cerrado.
    }
    await delay(300);
  }
  if (!stopping) throw new Error('La API y su conexión a la base no estuvieron listas en 30 segundos.');
}

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children.values()) {
    if (!child.pid || child.exitCode !== null) continue;
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
    } else {
      child.kill('SIGTERM');
    }
  }
}

function start([name, directory, script]) {
  const child = spawn(process.execPath, [npmCli, 'run', script], {
    cwd: directory,
    stdio: 'inherit',
    env: process.env,
  });
  children.set(name, child);
  child.on('error', (error) => {
    console.error(`${name}: ${error.message}`);
    stop(1);
  });
  child.on('exit', (code, signal) => {
    children.delete(name);
    if (!stopping) {
      console.error(`${name} terminó (${signal ?? code}). Deteniendo los demás servicios.`);
      stop(1);
    }
  });
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

try {
  // Son los puertos del proxy y del servidor Angular de desarrollo.
  await checkPort(3000, '127.0.0.1');
  await checkPort(4200, '127.0.0.1');
  start(services[0]);
  await waitForApi();
  if (!stopping) {
    for (const service of services.slice(1)) start(service);
    console.info('Abre http://localhost:4200 cuando Angular termine de compilar.');
  }
} catch (error) {
  console.error(error.code === 'EADDRINUSE'
    ? `El puerto ${error.port} ya está ocupado. Cierra la instancia anterior antes de iniciar otra.`
    : error.code === 'EACCES' && error.syscall === 'listen'
      ? `No se puede abrir el puerto ${error.port}. Comprueba si está ocupado o reservado en Windows.`
      : error.message);
  stop(1);
}
