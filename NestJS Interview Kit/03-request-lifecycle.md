---
title: "The request lifecycle"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 03. The request lifecycle

*9 min. Asked in almost every Nest interview.*

## Say it in 30 seconds

A request passes through middleware, then guards, then interceptors, then pipes, and then reaches the controller and the service. On the way back it passes through the interceptors again. If anything throws an error, an exception filter creates the response. Each step has one job: guards decide who may enter, pipes check the data, interceptors wrap the call, filters handle errors.

## The picture

```text
Request
   │
1. Middleware        logging, helmet, cookies             (plain Express functions)
2. Guards            may this user do this?               no → 401 or 403
3. Interceptors      before the handler: start a timer
4. Pipes             is the input valid? convert it       no → 400
5. Controller → Service
6. Interceptors      after the handler: change the result
   │
Response             error at any step → Exception filter → Response
```

**Memory line:** *My Good Intern Prepares Coffee In Fridays.* Middleware, Guards, Interceptors, Pipes, Controller, Interceptors, Filters.

**Another way to remember it, a nightclub:** the street (middleware), the bouncer (guard), a timer starts (interceptor), your bag is checked (pipe), you dance (handler), the timer stops (interceptor), and security comes if there is trouble (filter).

## The order inside each step

You can bind these at three levels: **global**, **controller** and **route**.

- **Guards and pipes:** global → controller → route.
- **Interceptors:** global → controller → route on the way in, and **the reverse** on the way out, like layers of an onion.
- **Filters:** the reverse. The closest one wins: route → controller → global. Only one filter handles the error.

A test in this kit writes down each step for a real request. This is the result:

```text
middleware
guard global → guard controller → guard route
before global → before controller → before route
pipe → handler → service
after route → after controller → after global
```

## Which one should I use?

| I want to | Use | Why |
|---|---|---|
| Add a request id, use an Express package | Middleware | Runs first, does not know the handler |
| Check login or role | Guard | Knows the handler, so it can read `@Roles()` |
| Validate or convert input | Pipe | Gets the single value |
| Measure time, wrap the response, cache | Interceptor | Runs before **and** after |
| Decide what an error looks like | Exception filter | Runs only for errors |

## Common mistakes

- **Authorization in middleware.** Middleware does not know which handler will run, so it cannot read `@Roles()`.
- **Reading a validated DTO in a guard.** Guards run *before* pipes, so the body is still raw data.
- **Expecting an interceptor to see a guard error.** Guards run before interceptors. A refused request goes straight to the filter.

## Global binding: two ways

```ts
app.useGlobalGuards(new RolesGuard(reflector));       // created by me: no injection
{ provide: APP_GUARD, useClass: RolesGuard }          // in a module: Nest injects everything
```

There are also `APP_PIPE`, `APP_INTERCEPTOR` and `APP_FILTER`. Use these when the class needs other providers.

## ⭐ Interview lens

> **Q: Explain the request lifecycle in NestJS.**  
> A: First comes middleware, for general work such as security headers. Then guards decide if the request may continue, usually authentication and roles. Then interceptors run their first part, for example to start a timer. Pipes validate and convert the input. After that the controller method runs and calls the service. On the way back, the interceptors run again in reverse order and can change the response. If an error is thrown anywhere, the rest is skipped and an exception filter builds the error response. For guards, pipes and interceptors, global ones run first, then the controller's, then the route's.

> **Q: What is the difference between middleware and a guard?**  
> A: Both run before the handler, but a guard has the execution context. It knows which controller and method will run, so it can read metadata such as the roles that a route needs. Middleware knows only the request and the response. So I use middleware for things that do not depend on the route, like helmet or cookie parsing, and guards for authentication and authorization.

> **Q: What is the difference between an interceptor and middleware?**  
> A: Middleware runs once, on the way in, before Nest has chosen the handler. An interceptor wraps the handler, so it runs before and after it, and it can see and change the returned value. That is why I use an interceptor for a common response format, for measuring time or for caching.

> **Q: What is `ExecutionContext`?**  
> A: It is an object that guards and interceptors receive. It tells me which class and which method will run, with `getClass` and `getHandler`, and gives me the request with `switchToHttp().getRequest()`. The same guard can also work for WebSockets or microservices, because I can ask the context for its type.

## Cheat-card

- **Middleware → Guards → Interceptors → Pipes → Handler → Interceptors → (Filters on error)**
- In: global → controller → route. Out: reversed. Filters: closest first.
- Guards run **before** pipes, so the body is not validated yet.
- Guard = may you? Pipe = is it valid? Interceptor = around. Filter = errors.
- Global with injection: `APP_GUARD`, `APP_PIPE`, `APP_INTERCEPTOR`, `APP_FILTER`.
