# NestJS Interview Kit: the 2-hour version

Ten short lessons with only what interviewers ask about NestJS at three years of experience. Each lesson has the same parts as the Node.js kit: say it in 30 seconds, the idea, code, common mistakes, interview answers and a cheat-card.

## Your 2 hours

| Time | Lesson | Min |
|---|---|---|
| 0:00 | [01. Modules, controllers and providers](01-modules-controllers-providers.md), with folder structure | 14 |
| 0:14 | [02. Dependency injection](02-dependency-injection.md) | 14 |
| 0:28 | [03. The request lifecycle](03-request-lifecycle.md) | 9 |
| 0:37 | [04. DTOs, pipes and validation](04-dto-pipes-validation.md) | 9 |
| 0:46 | [05. Guards, JWT and roles](05-guards-jwt-roles.md) | 14 |
| 1:00 | Break | 5 |
| 1:05 | [06. Interceptors and exception filters](06-interceptors-exception-filters.md) | 11 |
| 1:16 | [07. Database with TypeORM](07-database-typeorm.md) | 14 |
| 1:30 | [08. Config, hooks, jobs and microservices](08-config-hooks-jobs-microservices.md) | 9 |
| 1:39 | [09. Testing](09-testing.md) | 7 |
| 1:46 | [10. Rapid-fire revision](10-rapid-fire.md) | 14 |

**Only 45 minutes?** Read 02, 03, 05, then 10.

## How to read it

1. Read each lesson once, from the top. Do not type the code. Look for the comments in it.
2. At **⭐ Interview lens**, cover the answer, say yours out loud, then compare.
3. Just before the interview, read only the cheat-cards and lesson 10.

## About the code

All lessons use one small orders API: users register, log in and buy products. The larger code blocks are copied from [code/](code/) by a script. That code was tested on Node 24, NestJS 12, TypeORM 1.1 and a real PostgreSQL. Short snippets inside the text were not run on their own.

**Your project is on NestJS 10 or 11?** The ideas and decorators in this kit are the same. What is new in version 12 is in lesson 10. The `.js` at the end of imports is there because this project uses ES modules. In a CommonJS project you leave it out.

To run it: `cd code && npm install && npm test`. You do not need this to study.
