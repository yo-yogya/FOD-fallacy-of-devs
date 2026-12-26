import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawn, spawnSync } from 'child_process';

export interface TestCase {
  input: string;       // e.g. "[1,2,3,4,5]" or '"racecar"'
  expectedOutput: string; // e.g. "15" or "true" or "[1,2,3,4]"
  // When true, a JSON-array input is spread as positional arguments:
  //   fn(...parsedInput)  instead of  fn(parsedInput)
  // Use this for multi-argument functions like addProperty(obj, key, value).
  spread?: boolean;
}

// Detect an available Python interpreter at boot. We try python3 first
// (Linux / macOS / most CI), then python (Windows).
function detectPython(): string | null {
  for (const bin of ['python3', 'python']) {
    try {
      const r = spawnSync(bin, ['-c', 'import sys;print(sys.version_info[0])'], { timeout: 2000 });
      if (r.status === 0 && (r.stdout?.toString().trim().startsWith('3'))) return bin;
    } catch { /* not installed */ }
  }
  return null;
}
const PYTHON_BIN: string | null = detectPython();
if (PYTHON_BIN) {
  // eslint-disable-next-line no-console
  console.log(`[taskRunner] Python sandbox enabled via ${PYTHON_BIN}`);
} else {
  // eslint-disable-next-line no-console
  console.warn('[taskRunner] Python not found on PATH; Python test execution disabled.');
}

function detectCpp(): string | null {
  for (const bin of ['g++', 'c++', 'clang++']) {
    try {
      // Test compilation of a minimal snippet to ensure cc1plus and the toolchain work
      const r = spawnSync(bin, ['-fsyntax-only', '-x', 'c++', '-'], {
        input: 'int main(){return 0;}\n',
        timeout: 3000,
        env: process.env,
      });
      if (r.status === 0) return bin;
    } catch { /* not installed or cannot compile */ }
  }
  return null;
}
const CPP_BIN: string | null = detectCpp();
if (CPP_BIN) {
  // eslint-disable-next-line no-console
  console.log(`[taskRunner] C++ sandbox enabled via ${CPP_BIN}`);
} else {
  // eslint-disable-next-line no-console
  console.warn('[taskRunner] C++ compiler not found on PATH or cannot compile; C++ test execution disabled.');
}

const COMPILE_TIMEOUT_MS = 5000;

export interface TestVerdict {
  index: number;
  input: string;
  expected: string;
  actual: string;
  passed: boolean;
  error?: string;
}

export interface RunResult {
  supported: boolean;
  allPassed: boolean;
  verdicts: TestVerdict[];
  note?: string;
}

const EXEC_TIMEOUT_MS = 2000;
const MAX_OUTPUT_BYTES = 256 * 1024;

interface SubprocessOutput {
  status: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  error?: Error;
}

function buildMinimalEnv(includePaths = false): NodeJS.ProcessEnv {
  const base: NodeJS.ProcessEnv = {
    ...(process.env.SYSTEMROOT ? { SYSTEMROOT: process.env.SYSTEMROOT } : {}),
    ...(process.env.SYSTEMDRIVE ? { SYSTEMDRIVE: process.env.SYSTEMDRIVE } : {}),
    TMPDIR: os.tmpdir(),
    TEMP: os.tmpdir(),
    TMP: os.tmpdir(),
  };
  if (includePaths) {
    base.PATH = process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
    if (process.env.LD_LIBRARY_PATH) base.LD_LIBRARY_PATH = process.env.LD_LIBRARY_PATH;
  }
  return base;
}

function runSubprocessSync(
  cmd: string,
  args: string[],
  input: string,
  timeoutMs: number,
  env: NodeJS.ProcessEnv
): SubprocessOutput {
  const res = spawnSync(cmd, args, {
    input,
    timeout: timeoutMs,
    maxBuffer: MAX_OUTPUT_BYTES,
    encoding: 'utf-8',
    env,
  });
  const timedOut = Boolean(res.error && (res.error as NodeJS.ErrnoException).code === 'ETIMEDOUT');
  return {
    status: res.status,
    stdout: res.stdout?.toString() ?? '',
    stderr: res.stderr?.toString() ?? '',
    timedOut,
    error: res.error,
  };
}

function runSubprocessAsync(
  cmd: string,
  args: string[],
  input: string,
  timeoutMs: number,
  env: NodeJS.ProcessEnv
): Promise<SubprocessOutput> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT_BYTES) stdout += chunk.toString('utf-8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT_BYTES) stderr += chunk.toString('utf-8');
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ status: null, stdout, stderr, timedOut, error: err });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ status: code, stdout, stderr, timedOut });
    });

    try {
      child.stdin.write(input);
      child.stdin.end();
    } catch {
      /* process may already have exited */
    }
  });
}

// Normalize a runtime value to a canonical comparison string.
//
// Goals: tolerate harmless representational differences so logically-equivalent
// answers compare equal. We canonicalize:
//   - booleans → 'true' | 'false' (lowercased)
//   - null/undefined → 'null'      (treated equivalently)
//   - numbers → trimmed string, with float tolerance handled at compare time
//   - arrays/objects → JSON, with object keys sorted recursively for stability
//   - strings → trimmed verbatim
function canonical(value: unknown): string {
  if (value === undefined || value === null) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NaN';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return '[' + value.map((v) => canonical(v)).join(',') + ']';
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical((value as Record<string, unknown>)[k])).join(',') + '}';
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

// Normalize an expected value (which the task author wrote as a string).
// Accepts both Python-style (`True`, `False`, `None`) and JS/JSON-style
// (`true`, `false`, `null`, `undefined`) literals — these are the most common
// source of "expected: True · got: true" false negatives.
function canonicalExpected(expected: string): string {
  const trimmed = expected.trim();
  if (trimmed === '') return '';
  // Python ↔ JSON literal aliases.
  const lower = trimmed.toLowerCase();
  if (lower === 'true') return 'true';
  if (lower === 'false') return 'false';
  if (lower === 'none' || lower === 'null' || lower === 'undefined' || lower === 'nil') return 'null';
  if (lower === 'nan') return 'NaN';
  // Numeric: any form Number() accepts (handles '1', '1.0', '-3', '1e5', etc.).
  if (!isNaN(Number(trimmed))) return String(Number(trimmed));
  // Try strict JSON first (arrays, objects, quoted strings).
  try {
    const parsed = JSON.parse(trimmed);
    return canonical(parsed);
  } catch { /* not JSON */ }
  // Try Python-shaped literal: `True`/`False`/`None` inside an array/dict, single
  // quotes around strings. Translate to JSON and retry once.
  if (/^[\[{(].*[\]})]$/.test(trimmed)) {
    const pyToJson = trimmed
      .replace(/\bTrue\b/g, 'true')
      .replace(/\bFalse\b/g, 'false')
      .replace(/\bNone\b/g, 'null')
      .replace(/'((?:[^'\\]|\\.)*)'/g, (_m, s) => '"' + s.replace(/"/g, '\\"') + '"')
      // tuple → array
      .replace(/^\(/, '[')
      .replace(/\)$/, ']');
    try {
      const parsed = JSON.parse(pyToJson);
      return canonical(parsed);
    } catch { /* fall through */ }
  }
  // Plain string: strip surrounding quotes if any.
  return trimmed.replace(/^"(.*)"$/s, '$1').replace(/^'(.*)'$/s, '$1');
}

// Compare two canonical strings, allowing small float tolerance for numeric values.
const FLOAT_EPSILON = 1e-6;
function valuesMatch(actual: string, expected: string): boolean {
  if (actual === expected) return true;
  // Numeric tolerance — both sides parse as a real number.
  const a = Number(actual);
  const e = Number(expected);
  if (Number.isFinite(a) && Number.isFinite(e)) {
    const diff = Math.abs(a - e);
    if (diff <= FLOAT_EPSILON) return true;
    const rel = diff / Math.max(Math.abs(a), Math.abs(e), 1);
    return rel <= FLOAT_EPSILON;
  }
  return false;
}

function parseInput(input: string): unknown {
  const trimmed = input.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed.replace(/^"(.*)"$/s, '$1');
  }
}

// Extract the single exported function to call. Users can write e.g.
//   function sumArray(arr) { ... }
// or  const isPalindrome = (s) => { ... }
// We match the first top-level declaration name.
function stripJsComments(code: string): string {
  return code.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractEntryName(code: string): string | null {
  const clean = stripJsComments(code);
  const fn = /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/.exec(clean);
  if (fn) return fn[1];
  const constFn = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/.exec(clean);
  if (constFn) return constFn[1];
  return null;
}

const JS_SANDBOX_HARNESS = `
const fs = require('fs');
const vm = require('vm');
function canon(v) {
  if (v === undefined || v === null) return 'null';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NaN';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (typeof v === 'object') {
    const ks = Object.keys(v).sort();
    return '{' + ks.map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  }
  try { return JSON.stringify(v); } catch { return String(v); }
}
const payload = JSON.parse(fs.readFileSync(0, 'utf8'));
const out = [];
for (const tc of payload.cases) {
  try {
    const ctx = vm.createContext(
      { console: { log() {}, warn() {}, error() {} } },
      { codeGeneration: { strings: false, wasm: false } }
    );
    const callExpr = (tc.spread && Array.isArray(tc.parsedInput))
      ? '(' + payload.entry + ')(...__INPUT__)'
      : '(' + payload.entry + ')(__INPUT__)';
    const script = new vm.Script(payload.code + '\\n;__RESULT__ = ' + callExpr + ';', { filename: 'user-task.js' });
    ctx.__INPUT__ = tc.parsedInput;
    ctx.__RESULT__ = undefined;
    script.runInContext(ctx, { timeout: payload.timeoutMs, displayErrors: false });
    out.push({ ok: true, actual: canon(ctx.__RESULT__) });
  } catch (err) {
    const msg = err && err.message ? String(err.message) : String(err);
    out.push({ ok: false, isTimeout: /timed? ?out|script execution timed out/i.test(msg), error: msg.slice(0, 200) });
  }
}
process.stdout.write(JSON.stringify(out));
`;

function parseJsSubprocessResult(code: string, testCases: TestCase[], proc: SubprocessOutput): RunResult {
  if (proc.timedOut) {
    return {
      supported: true,
      allPassed: false,
      verdicts: testCases.map((tc, i) => ({
        index: i, input: tc.input, expected: canonicalExpected(tc.expectedOutput),
        actual: '', passed: false, error: 'Execution timed out (>2s).',
      })),
    };
  }
  let rawResults: Array<{ ok: boolean; actual?: string; isTimeout?: boolean; error?: string }> = [];
  if (proc.status === 0 && proc.stdout) {
    try {
      rawResults = JSON.parse(proc.stdout);
    } catch {
      rawResults = [];
    }
  }
  if (!Array.isArray(rawResults) || rawResults.length !== testCases.length) {
    const fallbackErr = proc.stderr.split('\n').filter((l) => l.trim()).pop()?.slice(0, 200)
      || 'Sandbox execution aborted.';
    return {
      supported: true,
      allPassed: false,
      verdicts: testCases.map((tc, i) => {
        const expected = canonicalExpected(tc.expectedOutput);
        return { index: i, input: tc.input, expected, actual: '', passed: expected === 'throws', error: fallbackErr };
      }),
    };
  }
  const verdicts: TestVerdict[] = testCases.map((tc, i) => {
    const expected = canonicalExpected(tc.expectedOutput);
    const r = rawResults[i];
    if (r.ok) {
      const actual = r.actual ?? '';
      return { index: i, input: tc.input, expected, actual, passed: valuesMatch(actual, expected) };
    }
    return {
      index: i,
      input: tc.input,
      expected,
      actual: '',
      passed: !r.isTimeout && expected === 'throws',
      error: r.isTimeout ? 'Execution timed out (>2s).' : (r.error || 'Runtime error.'),
    };
  });
  return {
    supported: true,
    allPassed: verdicts.length > 0 && verdicts.every((v) => v.passed),
    verdicts,
  };
}

function prepareJsRun(code: string, testCases: TestCase[]) {
  const entry = extractEntryName(code);
  if (!entry) return null;
  const payload = JSON.stringify({
    code,
    entry,
    timeoutMs: EXEC_TIMEOUT_MS,
    cases: testCases.map((tc) => ({ parsedInput: parseInput(tc.input), spread: tc.spread === true })),
  });
  const totalTimeout = Math.min(10_000, EXEC_TIMEOUT_MS * Math.max(1, testCases.length) + 1000);
  const args = ['--max-old-space-size=64', '--disallow-code-generation-from-strings', '-e', JS_SANDBOX_HARNESS];
  return { payload, totalTimeout, args };
}

function noEntryResult(testCases: TestCase[]): RunResult {
  return {
    supported: true,
    allPassed: false,
    verdicts: testCases.map((tc, i) => ({
      index: i,
      input: tc.input,
      expected: tc.expectedOutput,
      actual: '',
      passed: false,
      error: 'Could not find a top-level function to run.',
    })),
  };
}

export function runJavaScriptTestCases(code: string, testCases: TestCase[]): RunResult {
  const prepared = prepareJsRun(code, testCases);
  if (!prepared) return noEntryResult(testCases);
  const proc = runSubprocessSync(process.execPath, prepared.args, prepared.payload, prepared.totalTimeout, buildMinimalEnv(false));
  return parseJsSubprocessResult(code, testCases, proc);
}

export async function runJavaScriptTestCasesAsync(code: string, testCases: TestCase[]): Promise<RunResult> {
  const prepared = prepareJsRun(code, testCases);
  if (!prepared) return noEntryResult(testCases);
  const proc = await runSubprocessAsync(process.execPath, prepared.args, prepared.payload, prepared.totalTimeout, buildMinimalEnv(false));
  return parseJsSubprocessResult(code, testCases, proc);
}

// Python entry extraction: first top-level `def name(` declaration (ignoring comments).
function extractPythonEntry(code: string): string | null {
  const clean = code.replace(/#[^\n]*/g, '');
  const m = /^\s*def\s+([A-Za-z_][\w]*)\s*\(/m.exec(clean);
  return m ? m[1] : null;
}

function buildPythonSetup(code: string, testCases: TestCase[]) {
  if (!PYTHON_BIN) {
    return {
      errorResult: {
        supported: false,
        allPassed: false,
        verdicts: testCases.map((tc, i) => ({
          index: i, input: tc.input, expected: tc.expectedOutput, actual: '',
          passed: false, error: 'Python interpreter not available on server.',
        })),
        note: 'Python interpreter not available on server. Install python3 and restart.',
      } as RunResult,
    };
  }

  const entry = extractPythonEntry(code);
  if (!entry) {
    return {
      errorResult: {
        supported: true, allPassed: false,
        verdicts: testCases.map((tc, i) => ({
          index: i, input: tc.input, expected: tc.expectedOutput, actual: '',
          passed: false, error: 'Could not find a top-level `def` function to run.',
        })),
      } as RunResult,
    };
  }

  const wrapper = `
import sys, json, io, builtins
__src__ = ${JSON.stringify(code)}
__entry__ = ${JSON.stringify(entry)}
__raw__ = sys.stdin.readline().rstrip('\\n')
__spread__ = json.loads(sys.stdin.readline().rstrip('\\n'))
try:
    __arg__ = json.loads(__raw__) if __raw__.strip() else None
except Exception:
    __arg__ = __raw__.strip()
builtins.open = lambda *a, **kw: (_ for _ in ()).throw(PermissionError('file io disabled'))
__ns__ = {'__name__': '__user__'}
exec(compile(__src__, '<user>', 'exec'), __ns__)
__fn__ = __ns__.get(__entry__)
if not callable(__fn__):
    raise RuntimeError('entry function not defined: ' + __entry__)
if __spread__ and isinstance(__arg__, list):
    __result__ = __fn__(*__arg__)
else:
    __result__ = __fn__(__arg__)
sys.stdout.write(json.dumps(__result__, default=str))
`;

  return { bin: PYTHON_BIN, args: ['-I', '-B', '-S', '-c', wrapper] };
}

function parsePythonCaseVerdict(tc: TestCase, index: number, proc: SubprocessOutput): TestVerdict {
  const expected = canonicalExpected(tc.expectedOutput);
  if (proc.timedOut) {
    return { index, input: tc.input, expected, actual: '', passed: false, error: 'Execution timed out (>2s).' };
  }
  if (proc.status !== 0) {
    const firstLine = proc.stderr.split('\n').filter((l) => l.trim()).pop() ?? 'Runtime error.';
    return { index, input: tc.input, expected, actual: '', passed: expected === 'throws', error: firstLine.slice(0, 200) };
  }
  let actual: string;
  try { actual = canonical(JSON.parse(proc.stdout)); }
  catch { actual = canonicalExpected(proc.stdout); }
  return { index, input: tc.input, expected, actual, passed: valuesMatch(actual, expected) };
}

export function runPythonTestCases(code: string, testCases: TestCase[]): RunResult {
  const setup = buildPythonSetup(code, testCases);
  if ('errorResult' in setup && setup.errorResult) return setup.errorResult;
  const verdicts: TestVerdict[] = testCases.map((tc, i) => {
    const stdinPayload = `${tc.input}\n${tc.spread === true ? 'true' : 'false'}\n`;
    const proc = runSubprocessSync(setup.bin, setup.args, stdinPayload, EXEC_TIMEOUT_MS, {});
    return parsePythonCaseVerdict(tc, i, proc);
  });
  return { supported: true, allPassed: verdicts.length > 0 && verdicts.every((v) => v.passed), verdicts };
}

export async function runPythonTestCasesAsync(code: string, testCases: TestCase[]): Promise<RunResult> {
  const setup = buildPythonSetup(code, testCases);
  if ('errorResult' in setup && setup.errorResult) return setup.errorResult;
  const verdicts: TestVerdict[] = [];
  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    const stdinPayload = `${tc.input}\n${tc.spread === true ? 'true' : 'false'}\n`;
    const proc = await runSubprocessAsync(setup.bin, setup.args, stdinPayload, EXEC_TIMEOUT_MS, {});
    verdicts.push(parsePythonCaseVerdict(tc, i, proc));
  }
  return { supported: true, allPassed: verdicts.length > 0 && verdicts.every((v) => v.passed), verdicts };
}

export function isPythonSandboxEnabled(): boolean {
  return PYTHON_BIN !== null;
}

function buildCompileEnv(): NodeJS.ProcessEnv {
  const compileEnv: NodeJS.ProcessEnv = {
    PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    ...process.env,
  };
  for (const key of ['MONGODB_URI', 'MONGO_URL', 'MONGODB_URL', 'REDIS_URL', 'NEXTAUTH_SECRET', 'DISCORD_CLIENT_SECRET', 'GOOGLE_CLIENT_SECRET', 'SMTP_PASS', 'EMAIL_PASS']) {
    delete compileEnv[key];
  }
  return compileEnv;
}

function buildCppCompileErrorResult(testCases: TestCase[], compile: SubprocessOutput): RunResult {
  const firstErr = compile.stderr.split('\n').filter((l) => l.trim()).slice(0, 3).join(' | ').slice(0, 300)
    || (compile.error instanceof Error ? compile.error.message : 'Compilation failed.');
  return {
    supported: true,
    allPassed: false,
    verdicts: testCases.map((tc, i) => ({
      index: i, input: tc.input, expected: canonicalExpected(tc.expectedOutput),
      actual: '', passed: false, error: `Compile error: ${firstErr}`,
    })),
  };
}

function parseCppCaseVerdict(tc: TestCase, index: number, proc: SubprocessOutput): TestVerdict {
  const expected = canonicalExpected(tc.expectedOutput);
  if (proc.timedOut) {
    return { index, input: tc.input, expected, actual: '', passed: false, error: 'Execution timed out (>2s).' };
  }
  if (proc.status !== 0) {
    const firstLine = proc.stderr.split('\n').filter((l) => l.trim()).pop() ?? `Exited with code ${proc.status}`;
    return { index, input: tc.input, expected, actual: '', passed: expected === 'throws', error: firstLine.slice(0, 200) };
  }
  const raw = proc.stdout.trim();
  let actual: string;
  try { actual = canonical(JSON.parse(raw)); }
  catch { actual = canonicalExpected(raw); }
  return { index, input: tc.input, expected, actual, passed: valuesMatch(actual, expected) };
}

export function runCppTestCases(code: string, testCases: TestCase[]): RunResult {
  if (!CPP_BIN) {
    return {
      supported: false,
      allPassed: false,
      verdicts: testCases.map((tc, i) => ({
        index: i, input: tc.input, expected: tc.expectedOutput, actual: '',
        passed: false, error: 'C++ compiler not available on server.',
      })),
      note: 'C++ compiler not available on server. Install g++ and restart.',
    };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cpp-run-'));
  const srcPath = path.join(tmpDir, 'main.cpp');
  const binPath = path.join(tmpDir, process.platform === 'win32' ? 'a.exe' : 'a.out');

  try {
    fs.writeFileSync(srcPath, code, 'utf-8');
    const compile = runSubprocessSync(CPP_BIN, ['-O1', '-std=c++17', '-o', binPath, srcPath], '', COMPILE_TIMEOUT_MS, buildCompileEnv());
    if (compile.error || compile.status !== 0) {
      return buildCppCompileErrorResult(testCases, compile);
    }
    const runEnv = buildMinimalEnv(true);
    const verdicts = testCases.map((tc, i) => parseCppCaseVerdict(tc, i, runSubprocessSync(binPath, [], tc.input, EXEC_TIMEOUT_MS, runEnv)));
    return { supported: true, allPassed: verdicts.length > 0 && verdicts.every((v) => v.passed), verdicts };
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* best-effort */ }
  }
}

export async function runCppTestCasesAsync(code: string, testCases: TestCase[]): Promise<RunResult> {
  if (!CPP_BIN) {
    return {
      supported: false,
      allPassed: false,
      verdicts: testCases.map((tc, i) => ({
        index: i, input: tc.input, expected: tc.expectedOutput, actual: '',
        passed: false, error: 'C++ compiler not available on server.',
      })),
      note: 'C++ compiler not available on server. Install g++ and restart.',
    };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cpp-run-'));
  const srcPath = path.join(tmpDir, 'main.cpp');
  const binPath = path.join(tmpDir, process.platform === 'win32' ? 'a.exe' : 'a.out');

  try {
    fs.writeFileSync(srcPath, code, 'utf-8');
    const compile = await runSubprocessAsync(CPP_BIN, ['-O1', '-std=c++17', '-o', binPath, srcPath], '', COMPILE_TIMEOUT_MS, buildCompileEnv());
    if (compile.error || compile.status !== 0) {
      return buildCppCompileErrorResult(testCases, compile);
    }
    const runEnv = buildMinimalEnv(true);
    const verdicts: TestVerdict[] = [];
    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      const proc = await runSubprocessAsync(binPath, [], tc.input, EXEC_TIMEOUT_MS, runEnv);
      verdicts.push(parseCppCaseVerdict(tc, i, proc));
    }
    return { supported: true, allPassed: verdicts.length > 0 && verdicts.every((v) => v.passed), verdicts };
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* best-effort */ }
  }
}

export function isCppSandboxEnabled(): boolean {
  return CPP_BIN !== null;
}

export async function runTestCasesAsync(language: string, code: string, testCases: TestCase[]): Promise<RunResult> {
  if (!testCases || testCases.length === 0) {
    return { supported: true, allPassed: false, verdicts: [], note: 'Task has no test cases.' };
  }
  if (language === 'javascript') return runJavaScriptTestCasesAsync(code, testCases);
  if (language === 'python') return runPythonTestCasesAsync(code, testCases);
  if (language === 'cpp' || language === 'c++') return runCppTestCasesAsync(code, testCases);
  return runTestCases(language, code, testCases);
}

export function runTestCases(language: string, code: string, testCases: TestCase[]): RunResult {
  if (!testCases || testCases.length === 0) {
    return { supported: true, allPassed: false, verdicts: [], note: 'Task has no test cases.' };
  }
  if (language === 'javascript') return runJavaScriptTestCases(code, testCases);
  if (language === 'python') return runPythonTestCases(code, testCases);
  if (language === 'cpp' || language === 'c++') return runCppTestCases(code, testCases);

  return {
    supported: false,
    allPassed: false,
    verdicts: testCases.map((tc, i) => ({
      index: i,
      input: tc.input,
      expected: tc.expectedOutput,
      actual: '',
      passed: false,
      error: `Sandboxed execution for ${language} is not enabled on this server.`,
    })),
    note: `Sandboxed ${language} execution is not enabled on this server.`,
  };
}
