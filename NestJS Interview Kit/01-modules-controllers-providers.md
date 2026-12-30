---
title: "Modules, controllers and providers"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 01. Modules, controllers and providers

*14 min*

## Say it in 30 seconds

NestJS is a framework for building Node.js servers with a fixed structure. By default it runs on top of Express. A controller receives the request, a provider, usually called a service, holds the business logic, and a module groups the two for one feature. Nest creates these classes for me and passes them to each other through dependency injection. The benefit is that every project looks alike and is easy to test. The cost is more concepts to learn than plain Express.

## Why it matters

Express gives you routing and middleware, and leaves the rest to you. In a team, each person then builds a different structure. Nest makes these decisions once. "Why Nest and not Express?" is the most common first question.

## The concept, simply

Think of a restaurant.

- The **controller** is the waiter. It takes the order and brings the food. It does not cook.
- The **service** is the kitchen. It does the work and does not know who the waiter is.
- The **module** is the restaurant itself. It says who works here, and what it offers to others.

| Part | Decorator | Job |
|---|---|---|
| Module | `@Module()` | Groups a feature and controls what others can use |
| Controller | `@Controller()` | Maps a URL to a method, reads input, returns output |
| Provider | `@Injectable()` | Anything Nest can create and inject: service, repository, helper |

## How it works

**The controller**

<!-- code: src/orders/orders.controller.ts#controller -->
```ts
import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser, Roles } from '../auth/decorators.js';
import { CreateOrderDto, ListOrdersDto } from './order.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders') // every route here starts with /orders
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post() // POST answers 201 by default, everything else 200
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateOrderDto) {
    return this.orders.create(user.id, dto); // the returned value becomes the JSON response
  }

  @Get()
  list(@CurrentUser() user: RequestUser, @Query() query: ListOrdersDto) {
    return this.orders.list(user.id, query);
  }

  @Get(':id')
  findOne(@CurrentUser() user: RequestUser, @Param('id', ParseIntPipe) id: number) {
    return this.orders.findOwn(user.id, id);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.orders.remove(id);
  }
}
```

Look at how little it does. It takes the values it needs with `@Body`, `@Param` and `@Query`, calls the service and returns the result. Nest turns the returned object into JSON. It waits for promises by itself.

**The module**

<!-- code: src/users/users.module.ts#module -->
```ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User])], // makes Repository<User> available in this module
  providers: [UsersService],                   // created and owned by this module
  exports: [UsersService],                     // the only thing other modules may use
})
export class UsersModule {}
```

The four lists of a module:

- **imports:** other modules whose exported providers I need.
- **controllers:** the controllers of this feature.
- **providers:** the classes Nest creates for this module.
- **exports:** the providers other modules may use. **Everything else is private.**

**Starting the app**

<!-- code: src/main.ts#main -->
```ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp } from './setup.js';

const app = await NestFactory.create(AppModule); // builds the whole object graph
setupApp(app);
await app.listen(process.env.PORT ?? 3000);
```

`NestFactory.create` starts at the root module, follows all imports, creates every provider in the right order, and connects the routes.

## Folder structure, and why

**One folder per feature.** This is the structure of the orders API in this kit:

```text
src/
├── main.ts                      starts the app
├── app.module.ts                root module: joins all features
├── setup.ts                     global pipes, interceptors, filters
├── config/
│   └── env.ts                   checks environment variables
├── common/                      used by every feature, no business logic
│   ├── all-exceptions.filter.ts
│   ├── logging.interceptor.ts
│   └── response.interceptor.ts
├── auth/                        login, guards, @Roles, @CurrentUser
├── users/
│   ├── users.module.ts
│   ├── users.service.ts
│   └── user.entity.ts
├── products/
│   └── product.entity.ts
└── orders/                      everything about orders is here
    ├── orders.module.ts         what this feature uses and shares
    ├── orders.controller.ts     HTTP
    ├── orders.service.ts        business logic
    ├── order.dto.ts             shape of the requests
    └── order.entity.ts          database table
test/                            unit and e2e tests
```

`nest g resource orders` creates such a feature folder for you. It puts DTOs and entities in `dto/` and `entities/` subfolders, and unit tests next to the code as `orders.service.spec.ts`. Both ways are fine. Subfolders help when a feature has many files.

**Why by feature, and not one big `controllers/` and one big `services/` folder?**

- **A change stays in one place.** To add a field to an order, you open only `orders/`. With folders by type, you jump between four folders.
- **It matches Nest modules.** One folder is one module, so the border you see in the folders is the border Nest enforces with `exports`.
- **It grows well.** With 30 features, `services/` would hold 30 unrelated files.
- **It is easy to move or delete.** A feature can become its own service later, because its files are already together.

**Does Nest force this?** No. Nest looks only at `@Module()`, not at folder names. It is a convention, and the CLI follows it.

**What goes in `common/`?** Only technical things that every feature can use, such as filters and interceptors. If a file knows what an order is, it belongs in `orders/`.

## Common mistakes

- **"Nest can't resolve dependencies of the X."** The most famous Nest error. Nest does not know how to create something in the constructor. Check three things: is it in `providers`, does its module `export` it, and does my module `import` that module?
- **Adding `UsersService` to the providers of a second module.** This creates a second instance. Export it from `UsersModule` and import that module.
- **Business logic in the controller.** Then you cannot reuse it in a job, and tests need HTTP.
- **Using `@Res()` without need.** With `@Res()`, you must send the response yourself, and interceptors that change the result stop working. Use `@Res({ passthrough: true })` if you only want to set a cookie.

## ⭐ Interview lens

> **Q: What is NestJS, and why would you use it over Express?**  
> A: NestJS is a framework for Node.js servers, written in TypeScript, and by default it uses Express underneath. Express gives me routing and middleware, but the structure is my decision. Nest gives me the structure: modules for features, controllers for HTTP, services for logic, and dependency injection to connect them. It also has standard places for validation, authentication and error handling. So I would choose Nest for a larger application or a team, because everybody finds things in the same place. For a very small service with three endpoints, Express or Fastify is enough, and Nest would be extra weight.

> **Q: What is a module, and what do imports and exports do?**  
> A: A module is a class with the `@Module` decorator that groups everything for one feature. Providers are private to their module by default. If the orders feature needs the users service, the users module must export that service, and the orders module must import the users module. Both sides are needed. This keeps clear borders, because other features can only use what I decided to share. Modules are also singletons, so if five modules import the users module, they all get the same service instance.

> **Q: What is the difference between a controller and a provider?**  
> A: A controller handles HTTP. It has routes, reads the request and returns the response. A provider is any class that Nest can inject, and most often it is a service with business logic. A controller should be thin: take the input, call a service, return the result. The service should not know about requests or responses, so I can also call it from a scheduled job or a queue worker, and test it without a server.

> **Q: What does `@Global()` do?**  
> A: It makes the exports of a module available everywhere, without importing the module each time. The module still must be imported once, usually in the root module. I use it for things the whole app needs, such as configuration or logging. I avoid it for normal features, because then I cannot see from the imports what a module depends on.

> **Q: What folder structure do you use in NestJS, and why?**  
> A: I organise by feature. Orders, users and auth each have their own folder with the module, controller, service, DTOs and entity. Things that every feature uses, like the exception filter and interceptors, go into a common folder, and configuration has its own folder. The main reason is that a change to orders stays inside the orders folder. It also matches Nest's modules, so each folder has a clear border and shares only what its module exports. Nest does not force this structure, but the CLI creates it, so other Nest developers find their way quickly.

## Cheat-card

- Folders **by feature**, not by type. One folder = one module. Shared technical code in `common/`.
- **Controller** = HTTP. **Provider** = logic. **Module** = border around a feature.
- Providers are **private** until exported. `exports` on one side, `imports` on the other.
- Modules and providers are **singletons** by default.
- "Can't resolve dependencies" → providers, exports, imports.
- Runs on Express by default. Fastify is the other adapter.
- `@Post` answers 201, other methods 200. Change it with `@HttpCode`.
