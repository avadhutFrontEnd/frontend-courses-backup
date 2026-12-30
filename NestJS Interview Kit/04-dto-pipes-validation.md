---
title: "DTOs, pipes and validation"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 04. DTOs, pipes and validation

*9 min*

## Say it in 30 seconds

A DTO, a data transfer object, is a class that describes the data a request must send. I put rules on its fields with class-validator decorators. The global ValidationPipe checks each request against the DTO before my handler runs, and answers 400 if something is wrong. I also turn on whitelist, so unknown fields cannot get in.

## The concept, simply

A **pipe** gets one value before the handler does. It can do two things:

1. **Convert** it: the text `"5"` becomes the number `5` (`ParseIntPipe`).
2. **Validate** it: let it pass, or throw a 400 error (`ValidationPipe`).

## How it works

**The DTOs**

<!-- code: src/orders/order.dto.ts#dto -->
```ts
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class CreateOrderDto {
  @IsInt()
  @Min(1)
  productId: number;

  @IsInt()
  @Min(1)
  @Max(100)
  quantity: number;
}

export class ListOrdersDto {
  @IsOptional()
  @Type(() => Number) // query values arrive as text: "2" becomes 2
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 10;
}
```

**The pipe, turned on once for the whole app**

<!-- code: src/setup.ts#setup -->
```ts
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { LoggingInterceptor } from './common/logging.interceptor.js';
import { ResponseInterceptor } from './common/response.interceptor.js';

export function setupApp(app: INestApplication) { // shared by main.ts and the tests
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,            // remove fields that are not in the DTO
    forbidNonWhitelisted: true, // or better: refuse them with 400
    transform: true,            // turn plain JSON into the DTO class
  }));
  app.useGlobalInterceptors(new LoggingInterceptor(), new ResponseInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();    // run onModuleDestroy and friends on SIGTERM
}
```

**The three options, asked very often**

| Option | Without it | With it |
|---|---|---|
| `whitelist` | `{ "role": "admin" }` reaches your code | Fields that have no decorator in the DTO are removed |
| `forbidNonWhitelisted` | They are removed silently | The client gets 400 and sees the mistake |
| `transform` | `dto` is a plain object | `dto` is a real `CreateOrderDto`, and defaults such as `page = 1` work |

**Why is a DTO a class and not an interface?** Validation happens at run time. Interfaces disappear when TypeScript is compiled, classes stay. So the pipe can find the class and read its rules.

**Built-in pipes:** `ParseIntPipe`, `ParseUUIDPipe`, `ParseBoolPipe`, `ParseEnumPipe`, `DefaultValuePipe`.

**DTOs for updates:** do not copy the fields. `PartialType` makes all of them optional and keeps the rules:

```ts
import { PartialType } from '@nestjs/mapped-types'; // or from @nestjs/swagger
export class UpdateOrderDto extends PartialType(CreateOrderDto) {}
```
There are also `PickType`, `OmitType` and `IntersectionType`.

**A pipe of your own**

```ts
@Injectable()
export class TrimPipe implements PipeTransform<string, string> {
  transform(value: string) {
    if (typeof value !== 'string') throw new BadRequestException('Text expected');
    return value.trim();
  }
}
// use it: @Query('search', TrimPipe) search: string
```

## Common mistakes

- **Nested objects are not checked.** A field that holds another DTO needs both `@ValidateNested()` and `@Type(() => AddressDto)`. For a list, use `@ValidateNested({ each: true })`.
- **Query numbers fail `@IsInt`.** Everything in a URL is text. Add `@Type(() => Number)`.
- **`import type { CreateOrderDto }`.** The class disappears from the compiled code and validation does nothing. Import it normally.
- **DTO and entity as one class.** The API and the database then cannot change separately, and private columns can leak.

## ⭐ Interview lens

> **Q: How do you validate requests in NestJS?**  
> A: I create a DTO class for each request and put class-validator decorators on the fields, like `@IsEmail` or `@Min`. Then I register the ValidationPipe globally. It runs before the handler, checks the body, query and params against the DTO, and answers 400 with the list of problems. I set `whitelist` and `forbidNonWhitelisted`, so a client cannot send extra fields such as a role, and `transform`, so I get a real instance of the class. My service then only sees checked data.

> **Q: What is a pipe? Which built-in ones do you know?**  
> A: A pipe works on a single input value just before the handler. It either converts the value or validates it, and throws an exception if it is not valid. For example, `ParseIntPipe` turns the id from the URL into a number, and answers 400 for "abc". Others are `ParseUUIDPipe`, `ParseEnumPipe`, `DefaultValuePipe`, and the `ValidationPipe` for whole DTOs. I can write my own by implementing `PipeTransform`.

> **Q: What does `whitelist: true` protect you from?**  
> A: From mass assignment. Say my registration code saves the whole body, and an attacker adds `"role": "admin"`. Without a whitelist, this field goes straight to the database. With it, all fields that are not declared in the DTO are removed before my code runs. With `forbidNonWhitelisted`, the request is refused, which also helps honest clients to find typing mistakes.

> **Q: What is the difference between a DTO and an entity?**  
> A: A DTO describes what travels over the API. An entity describes a table in the database. They often look similar at the start, but they change for different reasons. The entity has a password hash that must never be sent out, and the DTO has a password that must never be stored. So I keep them separate.

## Cheat-card

- Pipe = **convert** or **validate**, runs right before the handler.
- `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })`.
- DTO is a **class**, because interfaces do not exist at run time.
- Query numbers: `@Type(() => Number)`. Nested: `@ValidateNested()` + `@Type()`.
- Update DTO: `PartialType(CreateDto)`.
- DTO = API. Entity = table.
