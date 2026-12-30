// Runs every test group. Three at a time, to keep memory use low.
import { spawn } from 'node:child_process';
const groups = [
  ['JavaScript answers', 'node --test js/js.test.js'],
  ['Output puzzles', 'node --test node/output.test.js'],
  ['Node.js answers', 'node --test node/node.test.js'],
  ['Express API', 'node --test api/api.test.js'],
  ['SQL answers', 'node --test sql/sql.test.js'],
  ['Queues and Redis', 'node --test queues/queues.test.js'],
  ['Extras', 'node --test extras/extras.test.js'],
  ['Jest examples', 'npx jest', { NODE_OPTIONS: '--experimental-vm-modules' }],
  ['NestJS example', 'npx tsc -p nest && node --test nest/dist/nest.test.js'],
  ['Notes match the code', 'node sync.mjs --check'],
];
let failed = 0;
async function worker() {
  for (let g; (g = groups.shift());) {
    const [name, command, env] = g;
    const child = spawn(command, { shell: true, cwd: import.meta.dirname, env: { ...process.env, ...env } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const code = await new Promise((resolve) => child.on('close', resolve));
    const skipped = /skipped [1-9]/.test(out) ? ' (some tests skipped: no Redis on ' + (process.env.REDIS_URL ?? 'redis://127.0.0.1:6399') + ')' : '';
    console.log(`${code === 0 ? 'PASS' : 'FAIL'}  ${name}${skipped}`);
    if (code !== 0) { failed++; console.log(out.slice(-3000)); }
  }
}
await Promise.all([worker(), worker(), worker()]);
console.log(failed ? `${failed} group(s) failed` : 'Everything passed');
process.exitCode = failed ? 1 : 0;
