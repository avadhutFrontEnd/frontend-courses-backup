// Pastebin mini version: metadata in SQLite (stands in for Postgres), content in a fake S3.
// Run: node pastebin.mjs   (Node 22.5+ for the built-in node:sqlite module)
import { DatabaseSync } from 'node:sqlite';
import { randomInt, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

// ---------- fakes: a clock and an S3 whose calls are async like a real network call ----------
let now = Date.UTC(2026, 0, 1);
const HOUR = 3_600_000;
const tick = () => new Promise((r) => setImmediate(r));

class FakeS3 {
  objects = new Map();
  deleteCalls = 0;
  async putObject(key, body) { await tick(); this.objects.set(key, body); }
  async getObject(key) {
    await tick();
    if (!this.objects.has(key)) throw new Error(`NoSuchKey ${key}`);
    return this.objects.get(key);
  }
  async deleteObjects(keys) { // real S3: at most 1,000 keys per DeleteObjects call
    assert(keys.length <= 1000);
    await tick();
    this.deleteCalls++;
    for (const k of keys) this.objects.delete(k);
  }
}

// ---------- metadata table ----------
function makeDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE pastes (
      key             TEXT PRIMARY KEY,           -- the public id in the URL
      s3_key          TEXT NOT NULL,              -- where the content lives
      size            INTEGER NOT NULL,
      created_at      INTEGER NOT NULL,
      expires_at      INTEGER,                    -- NULL = never
      burn_after_read INTEGER NOT NULL DEFAULT 0,
      status          TEXT NOT NULL DEFAULT 'ready'  -- ready | burned
    );
    CREATE INDEX idx_pastes_expires ON pastes(expires_at);`);
  return db;
}

// ---------- keys: 10 random base62 chars from a CSPRNG ----------
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
// crypto.randomInt is unbiased. (randomBytes(1)[0] % 62 would favour the first 8 characters.)
const randomKey = (len = 10) => Array.from({ length: len }, () => ALPHABET[randomInt(62)]).join('');

const MAX_BYTES = 10 * 1024 * 1024;

function makeService({ db, s3, keyGen = randomKey, naiveS3Key = false }) {
  const insert = db.prepare(`INSERT INTO pastes (key, s3_key, size, created_at, expires_at, burn_after_read)
                             VALUES (?, ?, ?, ?, ?, ?)`);
  const byKey = db.prepare('SELECT * FROM pastes WHERE key = ?');
  let retries = 0;

  async function createPaste({ content, expiresInMs = null, burnAfterRead = false }) {
    const size = Buffer.byteLength(content);
    if (size === 0) return { status: 400 };
    if (size > MAX_BYTES) return { status: 413 };
    const expiresAt = expiresInMs === null ? null : now + expiresInMs;

    if (naiveS3Key) {
      // ❌ TRAP: the S3 object is named after the paste key, and the blob is written first.
      // If the key collides, we have already overwritten someone else's content.
      const key = keyGen();
      await s3.putObject(`pastes/${key}`, content);
      try { insert.run(key, `pastes/${key}`, size, now, expiresAt, burnAfterRead ? 1 : 0); }
      catch { return { status: 500 }; }
      return { status: 201, key };
    }

    // ✅ The blob gets its own random name, so a key collision can't touch other pastes.
    // Blob first, then the row: a row never points at a missing blob.
    const s3Key = `pastes/${randomUUID()}`;
    await s3.putObject(s3Key, content);
    for (let attempt = 0; attempt < 5; attempt++) {
      const key = keyGen();
      try {
        insert.run(key, s3Key, size, now, expiresAt, burnAfterRead ? 1 : 0);
        return { status: 201, key };
      } catch (e) {
        if (!String(e.message).includes('UNIQUE')) throw e;
        retries++;                             // collision: just pick another key
      }
    }
    return { status: 500 };
  }

  // How long a CDN / browser may cache this paste: never past its expiry, at most 1 day.
  function cacheControl(row) {
    if (row.burn_after_read) return 'no-store';
    const left = row.expires_at === null ? 86_400 : Math.floor((row.expires_at - now) / 1000);
    const cdn = Math.min(86_400, left);
    return `public, max-age=${Math.min(60, cdn)}, s-maxage=${cdn}`;
  }

  async function getPaste(key) {
    const row = byKey.get(key);
    if (!row || row.status !== 'ready') return { status: 404 };
    if (row.expires_at !== null && row.expires_at <= now) return { status: 410 };   // checked on EVERY read
    if (row.burn_after_read) return { status: 200, interstitial: true, headers: { 'Cache-Control': 'no-store' } };
    const content = await s3.getObject(row.s3_key);
    return { status: 200, content, headers: { 'Cache-Control': cacheControl(row) } };
  }

  // ❌ check-then-act: everyone who reads the row before the DELETE gets the content
  async function revealNaive(key) {
    const row = byKey.get(key);
    if (!row || row.status !== 'ready') return { status: 404 };
    const content = await s3.getObject(row.s3_key);
    db.prepare(`UPDATE pastes SET status = 'burned' WHERE key = ?`).run(key);
    return { status: 200, content };
  }

  // ✅ one atomic conditional UPDATE: exactly one caller flips ready → burned and wins
  const claim = db.prepare(`UPDATE pastes SET status = 'burned'
                            WHERE key = ? AND status = 'ready' AND burn_after_read = 1
                              AND (expires_at IS NULL OR expires_at > ?)
                            RETURNING s3_key`);
  async function reveal(key) {
    const won = claim.get(key, now);
    if (!won) return { status: 404 };
    return { status: 200, content: await s3.getObject(won.s3_key) };
  }

  // Background job: delete expired / burned pastes. Blob first, then row
  // (if the row went first and the blob delete failed, the blob would leak forever).
  async function sweep(batch = 1000) {
    let removed = 0;
    for (;;) {
      const rows = db.prepare(`SELECT key, s3_key FROM pastes
                               WHERE expires_at <= ? OR status = 'burned' LIMIT ?`).all(now, batch);
      if (rows.length === 0) return removed;
      await s3.deleteObjects(rows.map((r) => r.s3_key));
      const del = db.prepare('DELETE FROM pastes WHERE key = ?');
      for (const r of rows) del.run(r.key);
      removed += rows.length;
    }
  }

  return { createPaste, getPaste, revealNaive, reveal, sweep, retries: () => retries };
}

// =================================== tests ===================================
const log = (...a) => console.log(...a);

{ // 1. 10,000 concurrent creates
  const db = makeDb(), s3 = new FakeS3(), svc = makeService({ db, s3 });
  const res = await Promise.all(Array.from({ length: 10_000 }, (_, i) => svc.createPaste({ content: `paste #${i}` })));
  const keys = res.map((r) => r.key);
  assert(res.every((r) => r.status === 201));
  assert.equal(new Set(keys).size, 10_000);
  assert(keys.every((k) => /^[0-9A-Za-z]{10}$/.test(k)));
  const back = await svc.getPaste(keys[1234]);
  assert.equal(back.content, 'paste #1234');
  log(`1. created 10000, unique ${new Set(keys).size}, all 10 chars (e.g. ${keys[0]}), read back ok`);
}

{ // 2. forced key collision: naive S3 naming vs independent S3 names
  const seq = (...ks) => { let i = 0; return () => ks[i++]; };
  for (const naiveS3Key of [true, false]) {
    const db = makeDb(), s3 = new FakeS3();
    const svc = makeService({ db, s3, naiveS3Key, keyGen: seq('SAMEKEY001', 'SAMEKEY001', 'OTHERKEY02') });
    const alice = await svc.createPaste({ content: "alice's secret" });
    const bob = await svc.createPaste({ content: "bob's text" });
    const aliceNow = (await svc.getPaste(alice.key)).content;
    log(`2. ${naiveS3Key ? 'naive (s3 key = paste key)' : 'fixed (s3 key = uuid)     '}: bob → ${bob.status}${bob.key ? ' ' + bob.key : ''}, alice now reads "${aliceNow}", retries ${svc.retries()}`);
    if (naiveS3Key) assert.equal(aliceNow, "bob's text");      // alice's paste was silently overwritten
    else { assert.equal(aliceNow, "alice's secret"); assert.equal(bob.key, 'OTHERKEY02'); }
  }
}

{ // 3. expiry, cache headers, size limits
  const db = makeDb(), s3 = new FakeS3(), svc = makeService({ db, s3 });
  const forever = await svc.createPaste({ content: 'forever' });
  const hour = await svc.createPaste({ content: '1 hour', expiresInMs: HOUR });
  const soon = await svc.createPaste({ content: '30 s', expiresInMs: 30_000 });
  const cc = async (k) => (await svc.getPaste(k)).headers['Cache-Control'];
  log(`3. Cache-Control  never: "${await cc(forever.key)}" | 1 h: "${await cc(hour.key)}" | 30 s: "${await cc(soon.key)}"`);
  assert.equal(await cc(hour.key), 'public, max-age=60, s-maxage=3600');
  assert.equal(await cc(soon.key), 'public, max-age=30, s-maxage=30');
  now += HOUR;
  const after = await svc.getPaste(hour.key);
  assert.equal(after.status, 410);
  const big = await svc.createPaste({ content: 'x'.repeat(MAX_BYTES + 1) });
  const empty = await svc.createPaste({ content: '' });
  log(`   after 1 h → ${after.status} · 10 MB + 1 byte → ${big.status} · empty → ${empty.status} · unknown → ${(await svc.getPaste('nope')).status}`);
  assert.equal(big.status, 413);
}

{ // 4. burn after read: 10 people open the link at the same moment
  for (const naive of [true, false]) {
    const db = makeDb(), s3 = new FakeS3(), svc = makeService({ db, s3 });
    const { key } = await svc.createPaste({ content: 'one-time secret', burnAfterRead: true });
    const page = await svc.getPaste(key);                       // GET shows a "click to reveal" page
    assert(page.interstitial && page.content === undefined);
    const fn = naive ? svc.revealNaive : svc.reveal;
    const results = await Promise.all(Array.from({ length: 10 }, () => fn(key)));
    const got = results.filter((r) => r.status === 200).length;
    log(`4. ${naive ? 'naive  (read, then delete)' : 'atomic (UPDATE … RETURNING)'}: ${got} of 10 saw the secret, then GET → ${(await svc.getPaste(key)).status}`);
    assert.equal(got, naive ? 10 : 1);
  }
}

{ // 5. sweeper
  const db = makeDb(), s3 = new FakeS3(), svc = makeService({ db, s3 });
  await Promise.all(Array.from({ length: 2500 }, (_, i) => svc.createPaste({ content: `t${i}`, expiresInMs: HOUR })));
  await Promise.all(Array.from({ length: 500 }, (_, i) => svc.createPaste({ content: `k${i}` })));
  const burn = await svc.createPaste({ content: 'b', burnAfterRead: true });
  await svc.reveal(burn.key);
  now += 2 * HOUR;
  const removed = await svc.sweep();
  const rows = db.prepare('SELECT s3_key FROM pastes').all().map((r) => r.s3_key);
  const orphans = [...s3.objects.keys()].filter((k) => !rows.includes(k)).length;
  const dangling = rows.filter((k) => !s3.objects.has(k)).length;
  log(`5. sweep removed ${removed} (2500 expired + 1 burned) in ${s3.deleteCalls} DeleteObjects calls · left: ${rows.length} rows, ${s3.objects.size} blobs, orphans ${orphans}, dangling ${dangling}`);
  assert.equal(removed, 2501); assert.equal(rows.length, 500); assert.equal(orphans + dangling, 0);
}

{ // 6. the numbers behind the key length
  const n = 1e6 * 365 * 5;          // 1 M pastes/day for 5 years
  const N = 62 ** 10;
  log(`6. 62^10 = ${N.toExponential(2)} keys · expected collisions over ${n.toExponential(2)} pastes ≈ ${(n * n / (2 * N)).toFixed(1)}`
    + ` · chance one random guess hits a paste = ${(n / N).toExponential(1)} → 1 M guesses find ≈ ${(1e6 * n / N).toFixed(4)}`);
}
log('all checks passed');
