---
title: "Config, hooks, jobs and microservices"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 08. Config, hooks, jobs and microservices

*9 min. Short topics that often come as follow-ups. Know the idea of each one, not the details.*

## 1. Configuration

`ConfigModule` reads the environment and gives it to you through `ConfigService`. Check the values at startup, so a missing one stops the deploy and not a customer:

<!-- code: src/config/env.ts#env -->
```ts
export function validateEnv(env: Record<string, unknown>) {
  const secret = String(env.JWT_SECRET ?? '');
  if (secret.length < 32) throw new Error('JWT_SECRET must have at least 32 characters');
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is missing');
  return { ...env, PORT: Number(env.PORT ?? 3000) };
}
```

It is registered in the root module with `ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })`. Use `config.getOrThrow('JWT_SECRET')` for required values. `get` would return `undefined` silently.

> **Q: How do you manage configuration?**  
> A: I use the config module, make it global, and validate all variables at startup with a function or a schema such as Zod or Joi. So if a secret is missing, the application does not start, and I notice it during the deploy. In the code I inject the config service and never read `process.env` in different places. Secrets come from the environment or a secrets manager, never from Git.

## 2. Lifecycle hooks and graceful shutdown

| Hook | When | Use |
|---|---|---|
| `onModuleInit` | The dependencies of the module are ready | Connect to something |
| `onApplicationBootstrap` | All modules are ready, before listening | Start work that needs everything |
| `onModuleDestroy` | Shutdown begins, HTTP is still open | Stop taking new jobs |
| `beforeApplicationShutdown` | After that, before the HTTP server closes | Finish work |
| `onApplicationShutdown` | The HTTP server is closed | Close Redis or the database |

The shutdown hooks react to SIGTERM only if you call `app.enableShutdownHooks()`.

> **Q: How do you shut down a Nest application gracefully?**  
> A: I call `enableShutdownHooks`, so Nest reacts to SIGTERM, which Docker and Kubernetes send during a deploy. Nest first calls `onModuleDestroy` and `beforeApplicationShutdown`, where I stop queue workers. Then it closes the HTTP server, which waits for running requests. Last it calls `onApplicationShutdown`, where I close Redis, because by then no request needs it. The TypeORM module closes its own connection in this last step.

## 3. Scheduled jobs and queues

```ts
@Cron('0 2 * * *')                      // @nestjs/schedule: every day at 02:00
async cleanUp() {}

@Processor('email')                     // @nestjs/bullmq: a worker for the "email" queue
export class EmailProcessor extends WorkerHost {
  async process(job: Job<{ orderId: number }>) { /* send it */ }
}
// add a job: await this.emailQueue.add('receipt', { orderId }, { attempts: 5, backoff: { type: 'exponential', delay: 1000 } });
```

> **Q: Where do you do slow work, such as sending emails?**  
> A: Not in the request, because the user would wait, and a problem at the mail server would break the order. I add a job to a queue with BullMQ, which stores it in Redis, and answer the user directly. A worker takes the job, and if it fails, it is tried again with growing pauses. A job can run twice, so I make it idempotent, for example by saving that the receipt for this order was already sent.

> **Q: You run three instances. What happens to a `@Cron` job?**  
> A: It runs three times, because each instance has its own timer. I would use a lock in Redis or PostgreSQL so that only one instance does the work, or a repeatable job in the queue, or an external scheduler such as a Kubernetes CronJob.

## 4. Caching and rate limiting

- **Cache:** `CacheModule` from `@nestjs/cache-manager`. Inject `CACHE_MANAGER`, or use `CacheInterceptor` for GET routes. With several instances, use Redis as the store. **Careful:** the interceptor uses the URL as the key, so never put it on routes with private user data.
- **Rate limit:** `ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }])`, and `ThrottlerGuard` as a global guard. The time is in milliseconds. It answers 429. With several instances, it also needs a shared store.

## 5. Microservices

Nest can talk over TCP, Redis, NATS, RabbitMQ, Kafka or gRPC, with the same style of code:

```ts
@MessagePattern({ cmd: 'get_user' })    // request and answer:  client.send(...)
getUser(@Payload() id: number) {}

@EventPattern('order_created')          // tell and forget:     client.emit(...)
handleOrder(@Payload() data: OrderCreated) {}
```

> **Q: What is the difference between `@MessagePattern` and `@EventPattern`?**  
> A: A message pattern is for request and response. The caller uses `send` and waits for an answer, for example to get a user. An event pattern is for information. The sender uses `emit`, does not wait, and several services can react, for example email and stock when an order is created. I prefer events when I need no answer, because then the sender still works when the other service is down. One detail: `send` returns a cold Observable, so nothing is sent until I subscribe or use `firstValueFrom`.

**Several services in one app:** a *hybrid application* listens to HTTP and to a queue, with `app.connectMicroservice(...)` and `app.startAllMicroservices()`.

## 6. WebSockets

```ts
@WebSocketGateway()
export class ChatGateway {
  @WebSocketServer() server: Server;
  @SubscribeMessage('message')
  onMessage(@MessageBody() text: string) { this.server.emit('message', text); }
}
```

A gateway is like a controller for sockets. With several instances you need the Redis adapter of Socket.IO, so that users on different servers reach each other.

## 7. Swagger

`@nestjs/swagger` creates the API documentation from your controllers and DTOs. With its CLI plugin, you need `@ApiProperty()` only for extra details.

## Cheat-card

- Config: validate at startup, `getOrThrow`, `isGlobal: true`.
- Shutdown: `enableShutdownHooks()`.
- Slow work → BullMQ. Cron on three instances → runs three times → lock.
- `send` + `@MessagePattern` = answer. `emit` + `@EventPattern` = no answer.
- Several instances → cache, throttler and sockets need Redis.
