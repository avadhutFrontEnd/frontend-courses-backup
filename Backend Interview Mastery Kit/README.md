# Backend Interview Mastery Kit

Complete answers for a full-stack developer with three years of experience: JavaScript, Node.js, Express, PostgreSQL, security, queues, testing, real scenarios, and also NestJS, AWS and system design.

**All JavaScript, TypeScript and SQL answers come from files in [code/](code/) that have tests.** A script copies them into these notes, so what you read is what ran. Small examples typed directly in the text, and the Dockerfile, are not part of the tests.

## Chapters

| # | Chapter | Your list | Priority |
|---|---|---|---|
| 01 | [Arrays and objects](01-js-arrays-objects.md) | 1A | Very high |
| 02 | [Strings](02-js-strings.md) | 1B | Very high |
| 03 | [Advanced JavaScript](03-js-advanced.md) | 1C | Very high |
| 04 | [Common algorithm patterns](04-js-common-patterns.md) | Added | High |
| 05 | [JavaScript core concepts](05-js-core-concepts.md) | Added | Very high |
| 06 | [Node architecture and event loop](06-node-architecture-event-loop.md) | 2A | Very high |
| 07 | [Async programming](07-async-programming.md) | 2B | Very high |
| 08 | [Modules, memory and streams](08-modules-memory-streams.md) | 2C | High |
| 09 | [Error handling](09-error-handling.md) | 2D | Very high |
| 10 | [Express](10-express.md) | 3 | Very high |
| 11 | [PostgreSQL concepts](11-postgresql-concepts.md) | 4 | Very high |
| 12 | [SQL coding](12-sql-coding.md) | 4 | Very high |
| 12b | [Database integration](12b-database-integration.md) | 4 | Very high |
| 13 | [Authentication and security](13-auth-security.md) | 5 | High |
| 14 | [Performance and scalability](14-performance-scalability.md) | 6A | High |
| 15 | [Events and queues](15-events-queues.md) | 6B | High |
| 16 | [API design and architecture](16-api-design-architecture.md) | 6C | High |
| 17 | [Testing and debugging](17-testing-debugging.md) | 7 | High |
| 18 | [Real-world scenarios](18-scenarios.md) | 8 | Very high |
| 19 | [NestJS and TypeScript](19-nestjs-typescript.md) | Added | High |
| 20 | [AWS, Docker, system design](20-aws-devops-system-design.md) | Added | High |
| 21 | [Mock interviews](21-mock-interviews.md) | 10, 11 | Very high |
| | [Tracker](TRACKER.md) | 9 | Use it daily |

## How to study

**For a concept:** read "Say it", close the page, say it in your own words, then read the traps and follow-ups.

**For a coding question**
1. Read only the task. Try for 20 minutes.
2. Compare with the answer. Find *one* difference that matters.
3. Close it and write it again from an empty file.
4. Write it again after two days, and after a week. Then tick it in the [tracker](TRACKER.md).

Copying code or only reading it feels good and teaches little.

## 30-day plan

About two to three hours a day. Each day: 60% new, 30% repeating, 10% speaking out loud.

| Day | Topic | Do |
|---|---|---|
| 1 | Arrays, part 1 | 01, Q1 to Q8 |
| 2 | Arrays, part 2, and strings | 01, Q9 to Q15; 02, Q1 to Q5 |
| 3 | Strings, core concepts | 02, Q6 to Q10; 05 |
| 4 | Closures and timers | 03, Q1 to Q4 |
| 5 | Promises by hand | 03, Q5 to Q13. **Mock round 1** |
| 6 | Architecture, event loop | 06, Q1 to Q8 |
| 7 | Output puzzles | 06, all 16 puzzles without help |
| 8 | Async | 07, with all four coding tasks |
| 9 | Modules, memory, streams | 08 |
| 10 | Errors and shutdown | 09. **Mock round 2** |
| 11 | Express concepts | 10, part A |
| 12 | CRUD from an empty folder | 10, task 1 |
| 13 | Auth, roles, validation | 10, tasks 2 to 4 |
| 14 | Pages, filters, upload, limits | 10, tasks 5 to 10 |
| 15 | Build all of it again, faster | **Mock round 3** |
| 16 | PostgreSQL concepts | 11, Q1 to Q12 |
| 17 | Transactions, locks, plans | 11, Q13 to Q27 |
| 18 | SQL | 12, Q1 to Q12 |
| 19 | More SQL, integration | 12, Q13 to Q20; 12b. **Mock round 4** |
| 20 | Performance and caching | 14 |
| 21 | Queues and events | 15 |
| 22 | Architecture | 16 |
| 23 | Patterns, and repeat weak points | 04 |
| 24 | Security concepts | 13, part A |
| 25 | Security code | 13, part B. **Mock round 5** |
| 26 | Testing | 17 |
| 27 | Scenarios 1 to 5 | 18, part A |
| 28 | The other scenarios | 18, parts B and C. **Mock round 6** |
| 29 | NestJS, TypeScript, AWS, design | 19 and 20. **Mock round 7** |
| 30 | Weak points and your own stories | 21 |

**Only one week?** 03, 06, 07, 10 (tasks 1 to 5), 12, 13, 18.

## Run the code

You need Node 24 or newer. No Docker, and no installed PostgreSQL.

```bash
cd "Backend Interview Mastery Kit/code"
npm install
npm test
```

- The first install downloads a PostgreSQL that is used only for the tests.
- The Redis and BullMQ tests need a running Redis. Without one they are skipped. Set `REDIS_URL` if yours is not on port 6399, and use an empty one, because the test **clears that Redis database**.
- Run one part: `node --test js/js.test.js`.
- Changed a code file? `node sync.mjs` updates the notes, and `node sync.mjs --check` compares them.

**Learn by breaking things:** remove `AND stock >= $2` from `createOrder`, or `WHERE … used_at IS NULL` from `refresh`, and see which test fails.

## Tested with

Node 24, Express 5, PostgreSQL 18, Redis 8, Zod 4, BullMQ 6, Jest 30, NestJS 12.

**Not run on this machine:** Docker, real AWS services, RabbitMQ, Kafka, a real browser, and a real payment or email provider. Those answers come from general knowledge of the tools.

## Good to remember

You do not need every detail. Interviewers at this level look for: working code, clear reasons, honest limits, and the question "what happens if this fails?" Ask it yourself, before they do.
