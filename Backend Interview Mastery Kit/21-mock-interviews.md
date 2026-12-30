# 21. Mock interviews and speaking practice

Reading feels like learning, but **speaking and writing without notes** is what works. Do these rounds with a timer.

**Rules**
- Hide all answers. Speak out loud. Record yourself once.
- 60 to 90 seconds per concept. 20 to 25 minutes per coding task.
- Stuck for five minutes? Say what you know, write the simple version, then look.
- Afterwards, write down the *one* thing you missed, and repeat it after two days.

---

## Round 1: JavaScript coding (60 min)
1. Group users by department. Then without `reduce`. Then for any key function. ([01](01-js-arrays-objects.md))
2. Longest substring without repeating characters. Trace `"abba"`. ([02](02-js-strings.md))
3. `Promise.all` by hand. *Why is the order kept?* ([03](03-js-advanced.md))
4. Debounce. *How do you use it in React?* ([03](03-js-advanced.md))

## Round 2: Node.js internals (45 min)
1. Is Node single-threaded? *Then how can it have race conditions?* ([06](06-node-architecture-event-loop.md))
2. Puzzles 1, 4, 6 and 7. Explain each line. ([06](06-node-architecture-event-loop.md))
3. Read a 5 GB log file and count the errors. *What is backpressure?* ([08](08-modules-memory-streams.md))
4. 100 requests, at most five at a time. *And if one fails?* ([07](07-async-programming.md))
5. SIGTERM arrives. What do you do, in which order? ([09](09-error-handling.md))

## Round 3: build an API (75 min, code it)
1. CRUD for users with PostgreSQL, validation and errors. ([10](10-express.md))
2. Add JWT authentication and an admin-only route.
3. Add filters, sorting and pages. *How do you stop injection in `sort`?*
4. Write two Supertest tests: one success, one 401. ([17](17-testing-debugging.md))

## Round 4: database (60 min)
1. Users without orders. *Why not `NOT IN`?* ([12](12-sql-coding.md))
2. Latest order for each user, in two ways.
3. Users with orders in consecutive months.
4. A query is slow. What do you look at in the plan? ([11](11-postgresql-concepts.md))
5. Create an order and reduce stock in one transaction. *Ten buyers, one item?* ([12b](12b-database-integration.md))

## Round 5: security (45 min)
1. Sessions or JWT for our React app? ([13](13-auth-security.md))
2. The refresh token was stolen. What happens?
3. User A opens `/orders/124`, which belongs to user B. ([18](18-scenarios.md))
4. XSS and CSRF: explain the difference, and how cookies change it.

## Round 6: scenarios (60 min)
1. The user pays twice. *And if the provider times out?* ([18](18-scenarios.md))
2. The dashboard takes eight seconds.
3. Memory grows until the process restarts.
4. The email provider is down for an hour.
5. We deploy, and some users see 502.

## Round 7: design (45 min)
Notification service, or URL shortener. Use the plan in chapter [20](20-aws-devops-system-design.md).

---

## How to behave in a coding round

1. **Repeat the task** and give one example.
2. **Ask** about empty input, size and duplicates.
3. **Say your plan** before you type: "I will use a map, so it is one pass."
4. **Talk while you write,** but not about every bracket.
5. **Test by hand** with your example and one edge case.
6. **Say the complexity.**
7. A hint is help, not an attack. Use it: "Right, then I can skip…"

**If you do not know:** "I have not used Kafka directly. I know it as a log where each consumer keeps its position. To choose between it and SQS, I would check if we need to read old messages again." Honest, and still useful.

---

## Project and behaviour questions

Prepare **your own true stories**. Do not learn made-up ones: two follow-up questions uncover them. Write a few sentences for each, in this form: **Situation, Task, Action, Result.** Say "I" for what you did, and "we" for the team.

| Question | Write down before the interview |
|---|---|
| Tell me about yourself | 60 seconds: now, one strong project, why this job |
| Explain your project | Users, architecture in one drawing, *your* part, one hard problem |
| Hardest bug | How you found it. The method matters more than the bug |
| A disagreement in the team | What you did to understand the other side |
| A mistake you made | What happened, what you changed afterwards |
| Something you improved | A number, if you have a real one |
| Why this technology? | An alternative, and why you did not choose it |

**For each line on your CV,** be ready for: *Why did you choose it? What was the problem? What would you do differently now?*

**Questions you can ask them**
- How does code get from a pull request to production here?
- What was the last incident, and what did you change after it?
- What would you expect from me in the first three months?
