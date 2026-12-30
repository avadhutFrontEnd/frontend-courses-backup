import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
const dir = new URL('./output/', import.meta.url);
test('output puzzles print what the notes say', async () => {
  for (const file of readdirSync(dir)) {
    const expected = readFileSync(new URL(file, dir), 'utf8').match(/#region output\n([\s\S]*?)\n\/\/ #endregion/)[1];
    // 01 depends on the timer having expired by the first loop turn, so only the first four lines are fixed
    const lines = (s) => (file.startsWith('01') ? s.split('\n').slice(0, 4).join('\n') : s);
    for (let i = 0; i < 5; i++) {
      const { stdout } = await run(process.execPath, [new URL(file, dir).pathname.replaceAll('%20', ' ')]);
      assert.equal(lines(stdout.trim()), lines(expected), file);
    }
  }
});
