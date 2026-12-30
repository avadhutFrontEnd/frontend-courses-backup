# 06. Node.js architecture and the event loop

If you can explain this chapter calmly, you are ahead of most candidates with three years of experience. More detail: lessons [01](../Nodejs%20Backend%20Kit/01-what-nodejs-is.md), [06](../Nodejs%20Backend%20Kit/06-the-event-loop-phases.md), [07](../Nodejs%20Backend%20Kit/07-libuv-the-thread-pool.md) and [09](../Nodejs%20Backend%20Kit/09-microtasks-vs-macrotasks.md).

## The mental model

Think of a restaurant with **one waiter** (the JavaScript thread).
- The waiter takes an order and gives it to the kitchen (operating system or thread pool). Then the waiter goes to the next table and does not stand there waiting.
- When food is ready, a bell rings (a callback goes into a queue), and the waiter serves it.
- One waiter serves many tables, because most of the time is *waiting for the kitchen*.
- If a guest asks the waiter to peel 10,000 potatoes (CPU work), **all tables wait**.

```text
your code → V8 (runs JavaScript) → Node APIs (fs, http, crypto) → libuv
                                                                  ├─ operating system: network sockets, never needs a thread
                                                                  └─ thread pool (4 threads): files, dns.lookup, some crypto, zlib
```

---

### 1. What is Node.js?
**Say it:** Node.js is a runtime that lets JavaScript run outside the browser. It joins V8, which runs the JavaScript, with libuv, which provides the event loop and asynchronous input and output. It is a good fit for servers that spend most of their time waiting for databases and networks.

**It is not** a language or a framework.
**When would you not choose it?** For heavy calculation such as video encoding. You can use worker threads, but Go, Rust or a separate service may fit better.

### 2. How does Node.js handle asynchronous operations?
**Say it:** When I call something like a database query, Node hands the waiting to the operating system or a helper thread and goes on with other code. When the result is ready, its callback is put in a queue. The event loop runs the callback when the main thread is free.

**Event-driven** means code runs in reaction to events. **Non-blocking** means the thread does not stand still while it waits. This is why one process can hold thousands of open connections: a waiting connection costs a little memory, not a thread.

### 3. Is Node.js single-threaded?
**Say it:** My JavaScript runs on one main thread. The process itself has more threads: libuv keeps a pool of four for file access, some crypto and DNS lookup, and V8 uses threads for garbage collection. I can also start worker threads to run JavaScript in parallel.

**The benefit of one thread:** two pieces of my code never run at the same moment, so no locks are needed for normal variables.
**But race conditions still exist.** Between two `await`s, other requests run:

```js
const user = await getUser(id);      // both requests read balance 100
user.balance -= 80;                  // both think there is enough money
await saveUser(user);                // the second save overwrites the first
```
Fix this in the database with one atomic update or a lock. See chapter [11](11-postgresql-concepts.md).

### 4. What is the event loop?
**Say it:** The event loop is a loop in libuv that decides which callback runs next. It goes through phases in a fixed order, and each phase has its own queue. After each callback, Node empties the nextTick queue and the promise queue before it goes on. When there is nothing left to wait for, the process ends.

### 5. Explain the phases

| Phase | What runs |
|---|---|
| **Timers** | `setTimeout` and `setInterval` callbacks whose time has come |
| **Pending callbacks** | A few system callbacks delayed from the last round, such as some TCP errors |
| Idle, prepare | Internal only |
| **Poll** | Input and output callbacks: incoming requests, file reads, database answers. If nothing else is due, the loop waits here |
| **Check** | `setImmediate` callbacks |
| **Close callbacks** | Such as `socket.on('close')` |

**Between every two callbacks:** first all `process.nextTick` callbacks, then all promise callbacks (microtasks).

**Memory line:** *Timers, Pending, Poll, Check, Close. Ticks and promises after each callback.*

### 6. `process.nextTick()` or `setImmediate()`?
**Say it:** nextTick runs right after the current code, before promises and before the loop continues. setImmediate runs in the check phase, after the loop has had a chance to handle input and output. The names are the wrong way round: nextTick is sooner than setImmediate.

**Danger:** a nextTick that keeps scheduling another nextTick blocks the loop for good (starvation). A setImmediate that schedules itself does not, because other phases run in between. To split long work into pieces, use `setImmediate`.

### 7. What are microtasks and macrotasks?
**Say it:** Microtasks are promise callbacks, code after `await`, and queueMicrotask. Macrotasks are timers, immediates and input/output callbacks. After each macrotask, all microtasks run, including new ones added on the way. Then comes the next macrotask.

**Precise order after synchronous code in CommonJS:** nextTick queue, then microtasks, then timers or immediates.

### 8. What happens with `setTimeout(fn, 0)`?
**Say it:** The function does not run at once. Node treats 0 as 1 millisecond and puts it in the timer list. It runs in the timers phase, after the current code, all ticks and all promises. The number is a minimum. If the thread is busy, it runs later.

### 9. What is libuv?
**Say it:** A C library that gives Node its event loop, its thread pool, and one interface to the different systems for async work: epoll on Linux, kqueue on macOS, IOCP on Windows.

### 10. What is the libuv thread pool?
**Say it:** Four threads by default, for work the operating system cannot do asynchronously in a uniform way: file system calls, `dns.lookup`, async crypto such as pbkdf2 and scrypt, and zlib. Network traffic does not use it.

**Why it matters:** if you start five slow `crypto.pbkdf2` calls together, the fifth waits for a free thread. File reads wait in the same line. You can raise the number with `UV_THREADPOOL_SIZE` before the process starts, up to 1024. More threads than CPU cores does not help CPU work.
**bcrypt** (the native package) also uses this pool, so many logins at once can slow down file reads.

### 11. Synchronous or asynchronous I/O?
**Say it:** Synchronous means the thread stops until the result is there, like `readFileSync`. Asynchronous means the thread continues and gets the result later. In a server, one synchronous call stops *all* users. I use sync functions only at startup or in small scripts.

### 12. What are worker threads?
**Say it:** Real threads that run JavaScript in parallel inside one process. Each has its own V8 and event loop. They talk by messages. I use them for CPU-heavy work such as image processing or large calculations, not for database calls, which are already non-blocking.

Code is in chapter [14](14-performance-scalability.md). Starting a worker takes time and memory, so use a pool (for example `piscina`) when you have many small tasks.

### 13. What is clustering?
**Say it:** One Node process uses about one CPU core for JavaScript. The cluster module starts several processes that share one port, so all cores are used. Each process has its own memory, so sessions and caches must live outside, for example in Redis.

| | Cluster | Worker threads | Several containers |
|---|---|---|---|
| Unit | Process | Thread | Process on any machine |
| Memory | Separate | Separate, can share `SharedArrayBuffer` | Separate |
| Best for | More requests on one machine | CPU work | More requests, and safety when a machine fails |

With Kubernetes or ECS, one process per container and more containers is the usual choice.

---

# Predict the output

Every answer here was produced by running the file five times. Cover the answer, write yours down, then compare.

**The method**
1. Run all synchronous lines, top to bottom. The function given to `new Promise(...)` is synchronous. An `async` function is synchronous until its first `await`.
2. Empty the nextTick queue.
3. Empty the microtask queue, in the order things were added.
4. If microtasks added ticks, empty those too, and repeat until both are empty.
5. Take one timer, immediate or I/O callback, then go back to step 2.

## Puzzle 1: the classic from your list

<!-- code: node/output/01-classic.cjs#code -->
```js
console.log('Start');

setTimeout(() => console.log('Timeout'), 0);
Promise.resolve().then(() => console.log('Promise'));
process.nextTick(() => console.log('NextTick'));
setImmediate(() => console.log('Immediate'));

console.log('End');
```

<!-- code: node/output/01-classic.cjs#output -->
```text
Start
End
NextTick
Promise
Timeout
Immediate
```

`Start` and `End` are synchronous. NextTick runs before promises. Then the loop starts.

**The senior detail:** the order of the last two lines is **not guaranteed**. `setTimeout(0)` really means 1 ms. If the loop starts before that millisecond is over, `Immediate` comes first. Inside an I/O callback the order is fixed (puzzle 6).

## Puzzle 2: nested promises

<!-- code: node/output/02-nested-promises.cjs#code -->
```js
Promise.resolve()
  .then(() => {
    console.log('A1');
    Promise.resolve().then(() => console.log('A-inner'));
  })
  .then(() => console.log('A2'));

Promise.resolve()
  .then(() => console.log('B1'))
  .then(() => console.log('B2'));
```

<!-- code: node/output/02-nested-promises.cjs#output -->
```text
A1
B1
A-inner
A2
B2
```

A `.then` is queued only when the promise before it is done. While A1 runs, it queues `A-inner`. When A1 returns, `A2` is queued. B1 was already waiting, and queues `B2` last.

## Puzzle 3: nested nextTick

<!-- code: node/output/03-nested-nexttick.cjs#code -->
```js
setTimeout(() => console.log('timeout'), 0);
Promise.resolve().then(() => console.log('promise'));

process.nextTick(() => {
  console.log('tick 1');
  process.nextTick(() => console.log('tick nested'));
});
process.nextTick(() => console.log('tick 2'));
```

<!-- code: node/output/03-nested-nexttick.cjs#output -->
```text
tick 1
tick 2
tick nested
promise
timeout
```

The nextTick queue must be **completely** empty, new ones included, before promises start.

## Puzzle 4: nextTick inside a promise

<!-- code: node/output/04-tick-inside-promise.cjs#code -->
```js
Promise.resolve().then(() => {
  console.log('promise 1');
  process.nextTick(() => console.log('tick from promise'));
});
Promise.resolve().then(() => console.log('promise 2'));
process.nextTick(() => console.log('tick'));
```

<!-- code: node/output/04-tick-inside-promise.cjs#output -->
```text
tick
promise 1
promise 2
tick from promise
```

Many people expect `tick from promise` before `promise 2`. But once Node is emptying the promise queue, it finishes that queue first.

## Puzzle 5: `setTimeout` inside a promise

<!-- code: node/output/05-timeout-in-promise.cjs#code -->
```js
setTimeout(() => {
  console.log('timeout 1');
  Promise.resolve().then(() => console.log('promise in timeout'));
}, 0);

Promise.resolve().then(() => {
  console.log('promise');
  setTimeout(() => console.log('timeout 2'), 0);
});
```

<!-- code: node/output/05-timeout-in-promise.cjs#output -->
```text
promise
timeout 1
promise in timeout
timeout 2
```

After the callback `timeout 1`, microtasks run before the next timer.

## Puzzle 6: inside an I/O callback

<!-- code: node/output/06-immediate-in-io.cjs#code -->
```js
const fs = require('node:fs');

fs.readFile(__filename, () => {
  console.log('file read');
  setTimeout(() => console.log('timeout'), 0);
  setImmediate(() => console.log('immediate'));
  Promise.resolve().then(() => console.log('promise'));
  process.nextTick(() => console.log('nextTick'));
});
```

<!-- code: node/output/06-immediate-in-io.cjs#output -->
```text
file read
nextTick
promise
immediate
timeout
```

We are in the poll phase, and check comes right after it. So `setImmediate` **always** beats `setTimeout(0)` here.

## Puzzle 7: async and await

<!-- code: node/output/07-async-await.cjs#code -->
```js
async function async1() {
  console.log('async1 start');
  await async2();
  console.log('async1 end');
}
async function async2() {
  console.log('async2');
}

console.log('script start');
setTimeout(() => console.log('timeout'), 0);
async1();
new Promise((resolve) => {
  console.log('promise executor');
  resolve();
}).then(() => console.log('promise then'));
console.log('script end');
```

<!-- code: node/output/07-async-await.cjs#output -->
```text
script start
async1 start
async2
promise executor
script end
async1 end
promise then
timeout
```

`async2` runs at once. The rest of `async1` after `await` becomes a microtask, queued before `promise then`.

## Puzzle 8: the executor

<!-- code: node/output/08-executor-after-resolve.cjs#code -->
```js
console.log(1);
new Promise((resolve) => {
  console.log(2);
  resolve();
  resolve('ignored');
}).then(() => console.log(3));
console.log(4);
```

<!-- code: node/output/08-executor-after-resolve.cjs#output -->
```text
1
2
4
3
```

`resolve()` does not stop the function, and a second `resolve` does nothing.

## Puzzle 9: errors in a chain

<!-- code: node/output/09-chain-errors.cjs#code -->
```js
Promise.reject(new Error('boom'))
  .then(() => console.log('skipped'))
  .catch((error) => {
    console.log('caught', error.message);
    return 'recovered';
  })
  .then((value) => console.log(value))
  .finally(() => {
    console.log('finally');
    return 'ignored';
  })
  .then((value) => console.log(value));
```

<!-- code: node/output/09-chain-errors.cjs#output -->
```text
caught boom
recovered
finally
undefined
```

`catch` returns a normal value, so the chain is healthy again. `finally` gets no value, and what it returns is ignored. The last value is `undefined`, because the `then` before it returned nothing.

## Puzzle 10: `await` inside `forEach`

<!-- code: node/output/10-foreach-await.cjs#code -->
```js
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  console.log('start');
  [1, 2, 3].forEach(async (n) => {
    await wait(10);
    console.log(n);
  });
  console.log('done');
}
run();
```

<!-- code: node/output/10-foreach-await.cjs#output -->
```text
start
done
1
2
3
```

`forEach` ignores the promises, so `done` comes first. Use `for...of` with `await` for one by one, or `Promise.all(items.map(...))` for all together. This is a frequent bug in real code.

## Puzzle 11: `return` or `return await`

<!-- code: node/output/11-return-vs-return-await.cjs#code -->
```js
const fail = async () => { throw new Error('fail'); };

async function withAwait() {
  try { return await fail(); } catch (e) { console.log('inner caught:', e.message); }
}
async function withoutAwait() {
  try { return fail(); } catch (e) { console.log('never printed'); }
}

withAwait()
  .then(withoutAwait)
  .catch((e) => console.log('outer caught:', e.message));
```

<!-- code: node/output/11-return-vs-return-await.cjs#output -->
```text
inner caught: fail
outer caught: fail
```

Without `await`, the function has already left the `try` block when the promise fails.

## Puzzle 12: `var` and `let` in timers

<!-- code: node/output/12-var-let-timers.cjs#code -->
```js
for (var i = 0; i < 3; i++) setTimeout(() => console.log('var', i), 20);
for (let j = 0; j < 3; j++) setTimeout(() => console.log('let', j), 0);
```

<!-- code: node/output/12-var-let-timers.cjs#output -->
```text
let 0
let 1
let 2
var 3
var 3
var 3
```

## Puzzle 13: a blocked loop

<!-- code: node/output/13-blocking-timer.cjs#code -->
```js
const start = Date.now();
setTimeout(() => console.log('timer fired late:', Date.now() - start >= 100), 10);
Promise.resolve().then(() => console.log('promise'));

while (Date.now() - start < 100) {} // blocks the only JavaScript thread
console.log('loop finished');
```

<!-- code: node/output/13-blocking-timer.cjs#output -->
```text
loop finished
promise
timer fired late: true
```

The 10 ms timer waits for the 100 ms loop. A timer promises "not before", never "exactly at".

## Puzzle 14: everything together

<!-- code: node/output/14-everything.cjs#code -->
```js
console.log('1 sync');
setTimeout(() => {
  console.log('2 timeout');
  Promise.resolve().then(() => console.log('3 promise in timeout'));
}, 0);
Promise.resolve().then(() => {
  console.log('4 promise');
  process.nextTick(() => console.log('7 tick from promise'));
});
process.nextTick(() => console.log('5 nextTick'));
queueMicrotask(() => console.log('6 microtask'));
console.log('8 sync end');
```

<!-- code: node/output/14-everything.cjs#output -->
```text
1 sync
8 sync end
5 nextTick
4 promise
6 microtask
7 tick from promise
2 timeout
3 promise in timeout
```

## Puzzle 15: events are synchronous

<!-- code: node/output/15-emitter-sync.cjs#code -->
```js
const { EventEmitter } = require('node:events');
const bus = new EventEmitter();

bus.on('order', async () => {
  console.log('listener');
  await null;
  console.log('async part');
});

console.log('before');
bus.emit('order');
console.log('after');
```

<!-- code: node/output/15-emitter-sync.cjs#output -->
```text
before
listener
after
async part
```

`emit` runs the listener immediately. Only the part after `await` comes later.

## Puzzle 16: ES modules flip the order

<!-- code: node/output/16-esm-order.mjs#code -->
```js
// The same two lines in an ES module: the order flips
process.nextTick(() => console.log('nextTick'));
Promise.resolve().then(() => console.log('promise'));
console.log('sync');
```

<!-- code: node/output/16-esm-order.mjs#output -->
```text
sync
promise
nextTick
```

An ES module's top level already runs inside a microtask. So the promise queue is finished first, and nextTick comes after. If you practise in a `.mjs` file, you will see this. Mentioning it makes a strong impression.
