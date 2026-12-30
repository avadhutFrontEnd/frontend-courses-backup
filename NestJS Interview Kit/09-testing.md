---
title: "Testing"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 09. Testing

*7 min*

## Say it in 30 seconds

I write two kinds of tests. In a unit test, I build a small testing module with the real service and fake dependencies, so it is fast and checks only the logic. In an end-to-end test, I start the whole application in memory, send real HTTP requests with Supertest, and use a real test database. Dependency injection makes both easy, because I can replace any provider.

## Unit test: real service, fake dependencies

<!-- code: test/unit.test.ts#unit -->
```ts
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Order } from '../src/orders/order.entity.js';
import { OrdersService } from '../src/orders/orders.service.js';

describe('OrdersService', () => {
  const orders = { findOne: vi.fn() }; // with Jest: jest.fn()
  const manager = { findOne: vi.fn(), save: vi.fn(async (x) => x), create: vi.fn((_entity, x) => x) };
  let service: OrdersService;

  beforeEach(async () => {
    vi.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: getRepositoryToken(Order), useValue: orders }, // fake instead of the real repository
        { provide: DataSource, useValue: { transaction: (work: Function) => work(manager) } },
      ],
    }).compile();
    service = moduleRef.get(OrdersService);
  });

  it('takes the total from the product price', async () => {
    manager.findOne.mockResolvedValue({ id: 1, priceInPaise: 500, stock: 5 });
    const order = await service.create(7, { productId: 1, quantity: 2 });
    expect(order).toMatchObject({ userId: 7, totalInPaise: 1000 });
  });

  it('refuses when there is not enough stock, and saves nothing', async () => {
    manager.findOne.mockResolvedValue({ id: 1, priceInPaise: 500, stock: 1 });
    await expect(service.create(7, { productId: 1, quantity: 2 })).rejects.toThrow(ConflictException);
    expect(manager.save).not.toHaveBeenCalled();
  });
});
```

**What to notice**

- `getRepositoryToken(Order)` gives the token behind `@InjectRepository(Order)`. You need it to replace a repository. People ask about this one.
- Each fake has only the functions the service really uses.
- The test checks what happens, and also what must **not** happen: nothing is saved.
- This project uses Vitest. In Jest it is the same with `jest.fn()`.

## End-to-end test: the real thing

<!-- code: test/app.e2e.test.ts#e2e -->
```ts
it('protects, validates and creates orders', async () => {
  const server = app.getHttpServer();
  await request(server).post('/orders').send({ productId: 1, quantity: 2 }).expect(401);
  await request(server).post('/orders').set(as(token)).send({ productId: 1, quantity: 0 }).expect(400);

  const response = await request(server).post('/orders').set(as(token)).send({ productId: 1, quantity: 2 }).expect(201);
  expect(response.body).toMatchObject({ success: true, data: { quantity: 2, totalInPaise: 1000 } });
});

it('sells the last item once, even with five buyers at the same time', async () => {
  const buy = () => request(app.getHttpServer()).post('/orders').set(as(token)).send({ productId: 2, quantity: 1 });
  const answers = await Promise.all([buy(), buy(), buy(), buy(), buy()]);
  expect(answers.map((a) => a.status).sort()).toEqual([201, 409, 409, 409, 409]);
});
```

The app is created like this:

```ts
const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(PaymentService).useValue(fakePayment) // replace only what is outside your control
  .compile();
app = moduleRef.createNestApplication();
setupApp(app);      // the same pipes and filters as in main.ts
await app.init();   // and afterAll: await app.close()
```

## Common mistakes

- **Forgetting the global pipes in the test.** `main.ts` does not run in tests, so without `setupApp`, no validation happens and tests pass that should fail.
- **Only testing with mocks.** A mock never finds wrong SQL. The test with five buyers above needs a real database.
- **Not calling `app.close()`.** The database connection stays open and the test run hangs.

## ⭐ Interview lens

> **Q: How do you unit test a service in NestJS?**  
> A: I use `Test.createTestingModule` with the real service, and give fake objects for its dependencies with `useValue`. For a TypeORM repository, I use `getRepositoryToken` with the entity as the token. Then I get the service from the module, tell the mocks what to return, call the method, and check the result and important calls. For example, I check that an order is refused when the stock is too low, and that nothing is saved. For a simple service I can also create it with `new` and pass the fakes, without Nest.

> **Q: What is the difference between a unit test and an e2e test here?**  
> A: A unit test checks one class with fake dependencies. It is very fast and shows exactly where the problem is. An e2e test starts the complete application and sends HTTP requests, so it also covers routing, guards, validation and the database. I write unit tests for logic with many cases, and e2e tests for the important flows, such as login and placing an order.

> **Q: How do you test a protected route?**  
> A: Either I log in inside the test and send the real token, which also tests the guard. Or I replace the guard with one that always returns true, using `overrideGuard`, when the test is about something else. For guards registered with `APP_GUARD`, `overrideGuard` works only if they are registered with `useExisting`. So for those I prefer the real token.

## Cheat-card

- `Test.createTestingModule({ providers })` → `.compile()` → `.get(Service)`.
- Fake repository: `{ provide: getRepositoryToken(Order), useValue: {...} }`.
- Replace: `.overrideProvider(X).useValue(y)`, `.overrideGuard(G).useValue(...)`.
- E2E: `createNestApplication()`, same global setup, `init()`, Supertest, `close()`.
- Mock what you do not control. Use a real database for SQL.
