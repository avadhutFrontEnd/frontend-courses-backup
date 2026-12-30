# 08. Modules, memory, buffers and streams

More detail: lessons [11](../Nodejs%20Backend%20Kit/11-commonjs-modules.md), [12](../Nodejs%20Backend%20Kit/12-es-modules.md), [25](../Nodejs%20Backend%20Kit/25-buffer-working-with-binary-data.md) and [35 to 38](../Nodejs%20Backend%20Kit/35-streams-overview.md).

---

### 1. What is CommonJS?
**Say it:** Node's original module system. `require` loads a file synchronously and returns its `module.exports`. Each file gets its own scope, because Node wraps it in a function that provides `require`, `module`, `exports`, `__filename` and `__dirname`.

**Trap:** `exports = { a }` does nothing. It only changes a local variable. Use `module.exports = { a }` or `exports.a = a`.

### 2. What are ES modules?
**Say it:** The standard JavaScript module system, with `import` and `export`. Imports are found before the code runs, so tools can remove unused code, and top-level await works. In Node, I turn it on with `"type": "module"` or the `.mjs` ending.

### 3. CommonJS or ES modules?

| | CommonJS | ES modules |
|---|---|---|
| Syntax | `require`, `module.exports` | `import`, `export` |
| Loading | Synchronous, at the line where it is called | Resolved before the code runs |
| Conditional load | `if (x) require('y')` | `await import('y')` |
| Exports are | A copy of the reference when you destructure | Live bindings: importers see updates |
| Top-level `await` | No | Yes |
| Folder path | `__dirname` | `import.meta.dirname` |
| Strict mode | You turn it on | Always |

**New and useful:** since Node 22.12, `require()` can load an ES module, if that module does not use top-level await.

### 4. What is module caching?
**Say it:** A module runs once, at its first load. Later requires return the same object from `require.cache`. That is why exporting one database pool gives the whole app the same pool: a simple singleton.

**Traps:** the cache key is the resolved file path, so two installed versions of a package are two modules. Shared state between tests also comes from this cache.

### 5. What is the global object?
**Say it:** The object whose properties are available everywhere. In Node it is `global`, in browsers `window`, and `globalThis` works in both. I avoid adding my own globals, because dependencies become hidden and tests affect each other.

### 6. What is a Buffer?
**Say it:** A fixed-size piece of raw bytes, outside the normal V8 heap. Files, sockets and crypto work with bytes, not with text. I convert with an encoding, such as `buffer.toString('utf8')`.

```js
Buffer.from('é').length // 2: one character, two bytes in UTF-8
```
**Trap:** `Buffer.allocUnsafe` is faster but can contain old memory. Use it only if you fill it completely.

### 7. What are Streams?
**Say it:** A way to process data piece by piece, without loading all of it. Memory stays flat for a file of 10 MB or 10 GB, and the first bytes reach the user sooner.

### 8 to 11. The four types

| Type | Meaning | Examples |
|---|---|---|
| **Readable** | You read from it | `fs.createReadStream`, `req` on a server |
| **Writable** | You write to it | `fs.createWriteStream`, `res` on a server |
| **Duplex** | Both, and the two sides are independent | A TCP socket |
| **Transform** | A Duplex where the output is made from the input | `zlib.createGzip()`, a CSV formatter |

**Say it for Duplex and Transform:** In a duplex stream, what I write and what I read are not related, like a phone call. In a transform stream, what comes out is a changed version of what went in, like a filter.

### 12. What is a memory leak?
**Say it:** Memory that is no longer needed but still referenced, so the garbage collector cannot free it. Memory grows until the process becomes slow and crashes.

**The usual causes in Node**
1. A global `Map` or array used as a cache without a limit.
2. Event listeners added per request and never removed (`MaxListenersExceededWarning` is the hint).
3. `setInterval` never cleared.
4. Closures that hold a large object.
5. Promises that never settle, and keep their request in memory.

How to find one: chapter [14](14-performance-scalability.md), question 4.

### 13. How does garbage collection work?
**Say it:** V8 starts from the roots, such as globals and the current call stack, and marks everything it can reach. The rest is freed. Most objects die young, so V8 has a small area for new objects, cleaned often and quickly, and a large area for objects that survive, cleaned less often.

**Names:** new space (Scavenge, very fast) and old space (Mark-Sweep-Compact, mostly done in parallel or in small steps). Collection can still pause your code, so creating fewer objects in hot code helps.

### 14. Stack or heap?
**Say it:** The stack holds function calls and local values. It is small, fast and cleans itself when a function returns. The heap holds objects and is managed by the garbage collector. Endless recursion fills the stack: "Maximum call stack size exceeded". Too many live objects fill the heap: "JavaScript heap out of memory".

You set the heap limit with `--max-old-space-size=1536` (in MB). In a container, stay well below the memory limit, because buffers and thread stacks need room too.

### 15. What is `process.env`?
**Say it:** The environment variables of the process. I use it for configuration and secrets, so the same code runs in every environment. Everything in it is a string.

**Traps:** `process.env.DEBUG === false` is never true, and `Boolean('false')` is `true`. I read all variables in one file, check them with a schema at startup and stop if something is missing:

<!-- code: api/src/config.js#config -->
```js
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.url(),
  JWT_SECRET: z.string().min(32, 'use at least 32 random characters'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
});

// Read process.env in one place, check it at startup, fail fast with a clear message
export function loadConfig(env = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) throw new Error(`Bad configuration:\n${z.prettifyError(result.error)}`);
  return Object.freeze(result.data);
}
```

Never commit `.env`. In AWS, use Secrets Manager or Parameter Store. Node can load a file itself: `node --env-file=.env server.js`.

---

# Coding questions

## 1. Read a large file without loading it all

<!-- code: node/streams/streams.js#readLargeFile -->
```js
export async function countLines(path) {
  let lines = 0;
  let bytes = 0;
  for await (const chunk of createReadStream(path)) { // each chunk is a Buffer, 64 KiB by default
    bytes += chunk.length;
    for (const byte of chunk) if (byte === 10) lines++; // 10 is "\n"
  }
  return { lines, bytes };
}
```

`fs.readFile` would put the whole file in memory. Here at most a few chunks are alive at a time.

If you need lines, use `readline`:

<!-- code: node/streams/streams.js#readLines -->
```js
export async function findErrors(path, onError) {
  const rl = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  for await (const line of rl) {
    if (line.includes('ERROR')) await onError(line);
  }
}
```

**Why not `chunk.toString().split('\n')`?** A chunk can end in the middle of a line, or in the middle of a character. `readline` handles both.

## 2. Copy a file with streams

<!-- code: node/streams/streams.js#copyFile -->
```js
export async function copyFile(from, to) {
  await pipeline(createReadStream(from), createWriteStream(to));
}
```

If you only need a copy, `fs.promises.copyFile` is simpler and lets the operating system do the work.

## 3. Create a readable stream

<!-- code: node/streams/streams.js#readable -->
```js
// Short way: any iterable or async generator becomes a stream, with backpressure handled
export async function* numbers(max) {
  for (let i = 1; i <= max; i++) yield `${i}\n`;
}
export const numberStream = (max) => Readable.from(numbers(max));

// Class way: Node calls _read when it wants data
export class CounterStream extends Readable {
  #current = 1;
  constructor(max, options) {
    super(options);
    this.max = max;
  }
  _read() {
    if (this.#current > this.max) this.push(null); // null means "no more data"
    else this.push(`${this.#current++}\n`);
  }
}
```

Prefer the generator. Know the class for the interview: `push(data)` gives data, `push(null)` ends the stream.

## 4. Transform to uppercase

<!-- code: node/streams/streams.js#upperCase -->
```js
export class UpperCaseTransform extends Transform {
  #decoder = new StringDecoder('utf8'); // holds back half a character at a chunk boundary
  _transform(chunk, encoding, callback) {
    callback(null, this.#decoder.write(chunk).toUpperCase());
  }
  _flush(callback) {
    callback(null, this.#decoder.end().toUpperCase());
  }
}
// Usage: await pipeline(createReadStream('in.txt'), new UpperCaseTransform(), createWriteStream('out.txt'));
```

**What each part does:** `_transform` handles one chunk and must call `callback` once. `_flush` runs at the end for what is left. The `StringDecoder` keeps the first byte of `é` until the second one arrives. Without it, you get `�` at some chunk borders. The test for this code sends one byte at a time.

## 5. Handle stream errors

<!-- code: node/streams/streams.js#streamErrors -->
```js
// Wrong: pipe() does not forward errors. If the source fails, the target stays open.
//   source.pipe(transform).pipe(target);

// Right: pipeline destroys every stream on failure and gives you one place to catch
export async function safeCopy(from, to) {
  try {
    await pipeline(createReadStream(from), new UpperCaseTransform(), createWriteStream(to));
    return { ok: true };
  } catch (error) {
    return { ok: false, code: error.code }; // ENOENT, EACCES, ENOSPC...
  }
}
```

**Say it:** `pipe` does not pass errors on, and a stream `error` event with no listener crashes the process. `pipeline` passes errors, closes all streams and works with await. I always use `pipeline`.

## 6. Explain and demonstrate backpressure

**Say it:** Backpressure is what happens when the reader is faster than the writer. Without control, the waiting data fills the memory. Node's signal is simple: `write()` returns false when the buffer is full, and `drain` says you may continue. `pipe` and `pipeline` do this for you.

<!-- code: node/streams/streams.js#backpressure -->
```js
// By hand: stop when write() returns false, continue on 'drain'
export async function writeMany(writable, count) {
  let pauses = 0;
  for (let i = 0; i < count; i++) {
    const hasRoom = writable.write(`row ${i}\n`);
    if (!hasRoom) {
      pauses++;
      await new Promise((resolve) => writable.once('drain', resolve));
    }
  }
  writable.end();
  return pauses;
}
```

A slow target that shows the effect:

<!-- code: node/streams/streams.js#slowWritable -->
```js
export class SlowWritable extends Writable {
  peakBuffered = 0;
  received = 0;
  _write(chunk, encoding, callback) {
    this.peakBuffered = Math.max(this.peakBuffered, this.writableLength);
    this.received += chunk.length;
    setImmediate(callback); // calling back is how a Writable says "ready for the next one"
  }
}
```

In the test, `writeMany` sends 5,000 rows to a slow writer with a 1 KB buffer. The buffer never grows past about 1 KB. If you ignore `false`, Node still accepts every write and keeps it all in memory.

**The buffer size** is called `highWaterMark`: 64 KiB for byte streams since Node 22, and 16 objects in object mode.

## 7. Read a CSV with one million rows

<!-- code: node/streams/streams.js#csvImport -->
```js
// One million rows: read line by line, save in batches, never hold more than one batch
export async function importCsv(path, saveBatch, batchSize = 1000) {
  const rl = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  let header;
  let batch = [];
  let total = 0;
  for await (const line of rl) {
    if (line === '') continue;
    const cells = line.split(','); // fine for simple data; quoted commas need a parser such as csv-parse
    if (!header) {
      header = cells;
      continue;
    }
    batch.push(Object.fromEntries(header.map((name, i) => [name, cells[i]])));
    if (batch.length === batchSize) {
      await saveBatch(batch); // the loop waits here, so the file is not read faster than we can save
      total += batch.length;
      batch = [];
    }
  }
  if (batch.length > 0) { // the last, smaller batch: forgetting it is the classic bug
    await saveBatch(batch);
    total += batch.length;
  }
  return total;
}
```

**Why this is right**
- One line at a time, and one batch in memory.
- Batches make the database fast: one `INSERT` with 1,000 rows instead of 1,000 round trips. For the fastest import use PostgreSQL `COPY`.
- `await saveBatch` slows the reading down when the database is slow. That is backpressure in an async loop.

The test imports 1,000,001 rows and checks that the last batch, with a single row, is not lost.

**Follow-ups**
- *Row 700,000 is invalid?* Write bad rows to an error file with their line number and go on.
- *It crashes half way?* Save the last line number, or make the insert repeatable with `ON CONFLICT DO NOTHING`.
- *Where should it run?* In a background job, never inside the request.
