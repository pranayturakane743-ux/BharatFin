import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PYTHON_PORT = Number(process.env.PYTHON_ENGINE_PORT || 8001);
// Hardcoded loopback origin — never accepts user-controlled host/URL (SSRF-safe)
const PYTHON_BASE_URL = `http://127.0.0.1:${PYTHON_PORT}`;
const PYTHON_SCRIPT_PATH = path.resolve(__dirname, '../../backend_python/app.py');

let pythonProc: ChildProcess | null = null;
let isShuttingDown = false;
let restartAttempts = 0;

export function startPythonBackend(): void {
  if (pythonProc || isShuttingDown) return;
  if (!fs.existsSync(PYTHON_SCRIPT_PATH)) {
    console.info('[PythonBackend] backend_python/app.py not found; running in TypeScript AI engine mode.');
    return;
  }

  const child = spawn('python3', [PYTHON_SCRIPT_PATH], {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    env: {
      ...process.env,
      PYTHON_ENGINE_PORT: String(PYTHON_PORT),
      PYTHONUNBUFFERED: '1',
    },
  });

  pythonProc = child;

  child.stdout?.on('data', (chunk: Buffer) => {
    const line = chunk.toString('utf8').trim();
    if (line) console.log(line);
  });

  child.stderr?.on('data', (chunk: Buffer) => {
    const line = chunk.toString('utf8').trim();
    if (line) console.error(`[PythonBackend stderr] ${line}`);
  });

  child.on('exit', (code, signal) => {
    pythonProc = null;
    if (isShuttingDown) return;
    console.warn(`[PythonBackend] Exited unexpectedly (code=${code}, signal=${signal})`);
    if (restartAttempts < 3) {
      restartAttempts += 1;
      setTimeout(() => {
        if (!isShuttingDown) startPythonBackend();
      }, 1000 * restartAttempts);
    }
  });

  child.on('error', (err) => {
    console.error('[PythonBackend] Failed to spawn python3:', err.message);
    pythonProc = null;
  });
}

export function stopPythonBackend(): void {
  isShuttingDown = true;
  if (pythonProc && !pythonProc.killed) {
    pythonProc.kill('SIGTERM');
    pythonProc = null;
  }
}

export interface PythonEngineStatus {
  status: 'ok' | 'unavailable';
  service: string;
  runtime: string;
  loadedRecords: number;
  loadedModels: number;
  datasetName?: string;
}

const ALLOWED_GET_PATHS = new Set(['/health', '/dataset/insights']);
const ALLOWED_POST_PATHS = new Set([
  '/calculate/emi',
  '/predict/finguard',
  '/predict/wealth',
  '/predict/spendsmart',
  '/predict/loan',
  '/predict/crisis',
  '/evaluate/budget-alerts',
]);

export async function getPythonEngine<T>(endpoint: '/health' | '/dataset/insights'): Promise<T | null> {
  if (!ALLOWED_GET_PATHS.has(endpoint)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${PYTHON_BASE_URL}${endpoint}`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function postPythonEngine<T>(
  endpoint:
    | '/calculate/emi'
    | '/predict/finguard'
    | '/predict/wealth'
    | '/predict/spendsmart'
    | '/predict/loan'
    | '/predict/crisis'
    | '/evaluate/budget-alerts',
  payload: Record<string, unknown>
): Promise<T | null> {
  if (!ALLOWED_POST_PATHS.has(endpoint)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`${PYTHON_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
