// Copies tested code into the notes. In a .md file, write  <!-- code: js/arrays.js#groupBy -->
// followed by a code fence. `node sync.mjs` fills the fence; `node sync.mjs --check` only reports differences.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
const root = join(import.meta.dirname, '..');
const check = process.argv.includes('--check');
const LANG = { '.js': 'js', '.mjs': 'js', '.cjs': 'js', '.ts': 'ts', '.sql': 'sql', '.json': 'json' };
let problems = 0, filled = 0;
const used = new Set();
export function region(file, name) {
  const lines = readFileSync(join(import.meta.dirname, file), 'utf8').split('\n');
  const start = lines.findIndex((l) => l.trim().replace(/^(\/\/|--) /, '') === `#region ${name}`);
  if (start < 0) throw new Error(`No region ${name} in ${file}`);
  const end = lines.findIndex((l, i) => i > start && /^\s*(\/\/|--) #endregion/.test(l));
  let body = lines.slice(start + 1, end);
  const indent = Math.min(...body.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  body = body.map((l) => l.slice(indent));
  let text = body.join('\n').trim();
  if (file.startsWith('js/') || file === 'node/async.js') text = text.replace(/^export /gm, '');
  return text;
}
for (const name of readdirSync(root).filter((f) => f.endsWith('.md'))) {
  const path = join(root, name);
  const before = readFileSync(path, 'utf8');
  const after = before.replace(/<!-- code: ([^#\s]+)#(\w+) -->\n+```\w*\n[\s\S]*?```(?=\n|$)/g, (all, file, reg) => {
    filled++; used.add(`${file}#${reg}`);
    try { return `<!-- code: ${file}#${reg} -->\n\`\`\`${reg === 'output' ? 'text' : LANG[extname(file)]}\n${region(file, reg)}\n\`\`\``; } catch (e) { problems++; console.error(`${name}: ${e.message}`); return all; }
  });
  const markers = before.match(/<!-- code: /g)?.length ?? 0;
  const matched = [...before.matchAll(/<!-- code: ([^#\s]+)#(\w+) -->\n+```/g)].length;
  if (markers !== matched) { problems++; console.error(`${name}: ${markers - matched} marker(s) without a code fence`); }
  if (after !== before) { if (check) { problems++; console.error(`${name}: out of date`); } else writeFileSync(path, after); }
}
if (process.argv.includes('--unused')) {
  for (const f of readdirSync(import.meta.dirname, { recursive: true })) {
    if (/node_modules|\.pgdata|\.tmp|dist|test\.|sync\.mjs/.test(f) || !LANG[extname(f)]) continue;
    for (const [, r] of readFileSync(join(import.meta.dirname, f), 'utf8').matchAll(/#region (\w+)/g)) if (!used.has(`${f}#${r}`)) console.log('not in the notes:', `${f}#${r}`);
  }
}
console.log(`${filled} code blocks ${check ? 'checked' : 'filled'}, ${problems} problem(s)`);
process.exitCode = problems ? 1 : 0;
