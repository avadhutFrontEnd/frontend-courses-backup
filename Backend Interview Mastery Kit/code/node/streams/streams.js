import { createReadStream, createWriteStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { StringDecoder } from 'node:string_decoder';

// #region readLargeFile
export async function countLines(path) {
  let lines = 0;
  let bytes = 0;
  for await (const chunk of createReadStream(path)) { // each chunk is a Buffer, 64 KiB by default
    bytes += chunk.length;
    for (const byte of chunk) if (byte === 10) lines++; // 10 is "\n"
  }
  return { lines, bytes };
}
// #endregion

// #region readLines
export async function findErrors(path, onError) {
  const rl = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  for await (const line of rl) {
    if (line.includes('ERROR')) await onError(line);
  }
}
// #endregion

// #region copyFile
export async function copyFile(from, to) {
  await pipeline(createReadStream(from), createWriteStream(to));
}
// #endregion

// #region readable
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
// #endregion

// #region upperCase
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
// #endregion

// #region streamErrors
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
// #endregion

// #region backpressure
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
// #endregion

// #region slowWritable
export class SlowWritable extends Writable {
  peakBuffered = 0;
  received = 0;
  _write(chunk, encoding, callback) {
    this.peakBuffered = Math.max(this.peakBuffered, this.writableLength);
    this.received += chunk.length;
    setImmediate(callback); // calling back is how a Writable says "ready for the next one"
  }
}
// #endregion

// #region csvImport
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
// #endregion
