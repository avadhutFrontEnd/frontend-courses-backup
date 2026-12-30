# 19. NestJS and TypeScript (added: it is on your CV)

If NestJS is on your CV, expect these. The code was compiled and tested: [orders.ts](code/nest/src/orders.ts).

---

### 1. What is NestJS, and why use it over Express?
**Say it:** A framework for Node with a fixed structure: modules, controllers, providers and dependency injection. By default it runs on Express. Express leaves all decisions to me. Nest makes them, so a large team writes code in the same style. The cost is more concepts and decorators, too much for a very small service.

### 2. The request lifecycle

```text
middleware → guards → interceptors (before) → pipes → controller → service → interceptors (after) → exception filters (on error)
```
**Memory line:** *Can I enter? (guard) Start the clock. (interceptor) Is the data right? (pipe) Do it. (handler) Wrap it. (interceptor)*

| Part | Job | Express version |
|---|---|---|
| Guard | Allow or refuse | `authenticate`, `authorize` |
| Pipe | Validate and convert input | `validate` |
| Interceptor | Around the handler: format, timing, cache | Changing `res.json` |
| Exception filter | Error to response | Error middleware |

### 3. Modules
**Say it:** A module groups one feature and says what it provides and what it exports. Another module can use a provider only if it is exported and the module is imported.

<!-- code: nest/src/orders.ts#module -->
```ts
import { Module } from '@nestjs/common';

@Injectable()
export class MemoryOrderRepository implements OrderRepository {
  private rows: Order[] = [];
  async create(order: Omit<Order, 'id'>) {
    const saved = { id: this.rows.length + 1, ...order };
    this.rows.push(saved);
    return saved;
  }
  async findById(id: number) {
    return this.rows.find((row) => row.id === id) ?? null;
  }
}

@Module({
  controllers: [OrdersController],
  providers: [OrdersService, { provide: ORDER_REPOSITORY, useClass: MemoryOrderRepository }],
})
export class OrdersModule {}
```

### 4. Providers and dependency injection
**Say it:** I mark a class with `@Injectable()`, and ask for it in a constructor. Nest creates it and passes it in. By default there is one instance for the whole app.

<!-- code: nest/src/orders.ts#service -->
```ts
import { Inject, Injectable, NotFoundException } from '@nestjs/common';

export interface Order { id: number; userId: number; productId: number; quantity: number }
export interface OrderRepository {
  create(order: Omit<Order, 'id'>): Promise<Order>;
  findById(id: number): Promise<Order | null>;
}
// Interfaces do not exist at run time, so the container needs a token to find the class
export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');

@Injectable()
export class OrdersService {
  constructor(@Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository) {}

  create(userId: number, dto: CreateOrderDto) {
    return this.orders.create({ userId, productId: dto.productId, quantity: dto.quantity });
  }

  async findOwn(userId: number, id: number) {
    const order = await this.orders.findById(id);
    if (!order || order.userId !== userId) throw new NotFoundException('Order not found');
    return order;
  }
}
```

**Why the symbol?** TypeScript interfaces disappear when the code is compiled, so Nest cannot search for `OrderRepository`. The token names it.
**Scopes:** `DEFAULT` is one instance, `REQUEST` a new one per request, `TRANSIENT` a new one per consumer. Request scope is slower and spreads to everything that uses it.
**Danger:** a singleton service must not store user data in `this`. All requests share it.

### 5. DTOs and validation

<!-- code: nest/src/orders.ts#dto -->
```ts
import { IsInt, IsString, Length, Max, Min } from 'class-validator';

export class CreateOrderDto {
  @IsInt() @Min(1)
  productId!: number;

  @IsInt() @Min(1) @Max(100)
  quantity!: number;

  @IsString() @Length(2, 200)
  address!: string;
}
```

```ts
app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
```
`whitelist` removes unknown fields, `forbidNonWhitelisted` refuses them, `transform` makes a class instance and converts types.
**Why a class and not an interface?** Validation runs when the program runs, and interfaces no longer exist then.

### 6. Guards and custom decorators

<!-- code: nest/src/orders.ts#guard -->
```ts
import { CanActivate, ExecutionContext, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const Roles = (...roles: string[]) => SetMetadata('roles', roles);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const [id, role] = (request.headers['x-demo-user'] ?? '').split(':'); // use a verified JWT in real code
    if (!id) throw new UnauthorizedException();
    request.user = { id: Number(id), role };

    const roles = this.reflector.getAllAndOverride<string[]>('roles', [context.getHandler(), context.getClass()]);
    return !roles || roles.includes(role); // false becomes 403
  }
}
```

`@Roles('admin')` only stores information. The guard reads it with the `Reflector`.

### 7. Interceptors

<!-- code: nest/src/orders.ts#interceptor -->
```ts
import { CallHandler, NestInterceptor } from '@nestjs/common';
import { map, Observable } from 'rxjs';

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((data) => ({ success: true, data }))); // runs after the handler
  }
}
```

### 8. The controller

<!-- code: nest/src/orders.ts#controller -->
```ts
import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Req, UseGuards, UseInterceptors } from '@nestjs/common';

@Controller('orders')
@UseGuards(AuthGuard)
@UseInterceptors(EnvelopeInterceptor)
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  @Post()
  create(@Req() request: { user: { id: number } }, @Body() dto: CreateOrderDto) {
    return this.service.create(request.user.id, dto);
  }

  @Get(':id')
  findOne(@Req() request: { user: { id: number } }, @Param('id', ParseIntPipe) id: number) {
    return this.service.findOwn(request.user.id, id);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  remove() {}
}
```

### 9. Circular dependencies
**Say it:** Module A needs B, and B needs A. `forwardRef` makes it work, but it usually shows a design problem. I would move the shared part to a third module, or use an event.

### 10. Testing
`Test.createTestingModule({...}).overrideProvider(ORDER_REPOSITORY).useValue(fake)` replaces a provider with a fake. That is the reward for dependency injection.

---

# TypeScript questions

### 11. `interface` or `type`?
Both describe object shapes. An interface can be extended and declared twice (merged). A type can also name unions, tuples and mapped types. Pick one style and keep it.

### 12. `any`, `unknown` or `never`?
**Say it:** `any` turns checking off. `unknown` also accepts everything, but I must check it before I use it, so it is right for data from outside. `never` means "cannot happen", and helps me check that a switch covers all cases.

```ts
type Status = 'paid' | 'pending';
function label(status: Status): string {
  switch (status) {
    case 'paid': return 'Paid';
    case 'pending': return 'Waiting';
    default: { const missing: never = status; return missing; } // a new status gives a compile error
  }
}
```

### 13. What are generics?
**Say it:** A type as a parameter. The function works for many types and keeps the connection between input and output.
```ts
function groupBy<T, K extends PropertyKey>(items: T[], keyOf: (item: T) => K) {
  return Object.groupBy(items, keyOf); // for users, the values are User[]
}
```

### 14. Useful utility types
`Partial<T>` for updates, `Pick` and `Omit` to choose fields, such as `Omit<User, 'passwordHash'>`, `Record<K, V>` for dictionaries, `Awaited<T>`, and `ReturnType<typeof fn>`.

### 15. Does TypeScript check data from an API?
**Say it:** No. Types disappear when the code is compiled. `(await res.json()) as User` is only a promise from me. At the border I check with Zod and get the type from the schema: `type User = z.infer<typeof userSchema>`.

### 16. What does `strict` do?
It turns on the important checks, above all `strictNullChecks`: a value that may be `undefined` must be checked first. I turn it on from the first day.
