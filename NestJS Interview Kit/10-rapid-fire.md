---
title: "Rapid-fire revision"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 10. Rapid-fire revision

*14 min. Read this again right before the interview.*

## A. From Express to Nest

If you know Express, you already know most of Nest under other names.

| Express | NestJS |
|---|---|
| `express.Router()` | Controller |
| Controller function | Controller method |
| Service file you import | `@Injectable()` service, injected |
| `authenticate` middleware | Guard |
| `validate(schema)` middleware | DTO + `ValidationPipe` |
| Changing `res.json` | Interceptor |
| Error middleware with four parameters | Exception filter |
| Joining everything in `app.js` | Modules |

## B. Decorators to recognise

| Decorator | Meaning |
|---|---|
| `@Module` `@Global` | Group a feature; share its exports everywhere |
| `@Injectable` `@Inject(TOKEN)` | Nest can create this; inject by token |
| `@Body` `@Param` `@Query` `@Headers` `@Req` | Take input |
| `@UseGuards` `@UsePipes` `@UseInterceptors` `@UseFilters` | Bind to a controller or route |
| `@Catch` | Which errors a filter handles |
| `SetMetadata` `createParamDecorator` | Build your own |
| `applyDecorators` | Join several into one, such as `@Auth('admin')` |

## C. One-line answers

Cover the right side.

| Question | Answer |
|---|---|
| What is under Nest? | Express by default, or Fastify |
| Are providers singletons? | Yes, by default |
| Can a guard read the validated body? | No, pipes run after guards |
| Guard returns false? | 403 |
| Status of a successful `@Post`? | 201 |
| Where does the ValidationPipe find the rules? | In the DTO class, at run time |
| How do you exclude a field from the response? | `@Exclude()` with `ClassSerializerInterceptor`, or a response DTO |
| How do you apply middleware? | `configure(consumer)` in the module: `consumer.apply(X).forRoutes('orders')` |
| How do you version an API? | `app.enableVersioning()` and `@Version('2')` |
| How do you allow the frontend's origin? | `app.enableCors({ origin, credentials: true })` |
| How do you upload a file? | `@UseInterceptors(FileInterceptor('file'))` and `@UploadedFile()`, with Multer below |
| How do you get a provider without injecting it? | `ModuleRef.get()`; rarely a good idea |
| Events inside one app? | `@nestjs/event-emitter` with `@OnEvent('order.created')` |
| Create files quickly? | `nest g resource orders` |
| How do you speed Nest up? | Fastify adapter, avoid request scope, cache, fix the queries first |

## D. What is new in NestJS 12

Only if they ask "do you follow new versions?"

- The Nest packages are now ES modules. A CommonJS app can still use them on a recent Node version.
- `nest new` lets you choose CommonJS with Jest, or ES modules with Vitest.
- Validation with schemas such as Zod is built in: `@Body({ schema })` with `StandardSchemaValidationPipe`. `ValidationPipe` with class-validator still works.
- `nest upgrade` helps to move from version 11.

**Safe sentence:** "I know version 12 moved to ES modules and added schema validation. The main ideas, modules, injection and guards, did not change."

## E. Three scenarios

> **Q: Walk me through what happens when I call `POST /orders`.**  
> A: The request first passes middleware. Then the JWT guard checks the token and puts the user on the request, and the roles guard sees that no role is needed. The logging interceptor starts its timer. The ValidationPipe checks the body against the DTO and refuses unknown fields. The controller takes the user and the DTO and calls the service. The service opens a transaction, locks the product, checks the stock, reduces it and saves the order. On the way back, an interceptor puts the result into our response format. If the stock is too low, the service throws a ConflictException, the transaction rolls back, and the exception filter answers 409.

> **Q: How would you structure a large NestJS project?**  
> A: By feature, not by type. Orders, users and payments each get a folder with their module, controller, service, DTOs and entity. Shared parts, like the filter and interceptors, go into a common folder. Modules talk only through exported services, so the borders stay clear. If two features need to react to each other, I use events, so I do not get circular dependencies. With this structure, I could later move one feature into its own service, because its border already exists.

> **Q: A Nest API is slow. What do you check?**  
> A: I measure first. A logging interceptor or tracing shows which route is slow and where the time goes. Most often it is the database, so I turn on the SQL log and look for N+1 queries and missing indexes. Then I check if independent calls run one after another and could run together, and if there is heavy CPU work on the main thread. In Nest itself, I look for request-scoped providers, because they are created again for every request. After that I think about caching and more instances.

## F. If they ask about your project

Prepare these with your **own real** answers, one or two sentences each:

1. Which modules did your project have, and why those?
2. How did login work: guard, Passport, refresh token?
3. Which part of Nest helped you, and which was annoying?
4. What would you do differently now?

If you have not used something: "I have not used Nest microservices myself. I know the difference between message and event patterns, and I would start with RabbitMQ or Redis as the transport."

## G. The last five minutes

1. **Order:** Middleware → Guards → Interceptors → Pipes → Handler → Interceptors → Filters.
2. **DI:** token → container → one instance. Interface needs `@Inject(TOKEN)`.
3. **"Can't resolve dependencies":** providers, exports, imports.
4. **Auth:** global JWT guard, `@Public()`, `@Roles()` + `Reflector`, and check the owner.
5. **Validation:** DTO class, `whitelist`, `transform`.
6. **Database:** `forRootAsync`, `forFeature`, only `manager` in a transaction, no `synchronize`.
7. **Tests:** `createTestingModule`, `getRepositoryToken`, `overrideProvider`.

For more on the topics around Nest, use the [Backend Interview Mastery Kit](../Backend%20Interview%20Mastery%20Kit/README.md).
