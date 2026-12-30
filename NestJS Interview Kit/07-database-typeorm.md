---
title: "Database with TypeORM"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 07. Database with TypeORM

*14 min*

## Say it in 30 seconds

I connect the database once in the root module with `TypeOrmModule.forRootAsync`, and register the entities of each feature with `forFeature`. Then I inject a `Repository` into the service. For work that touches several tables I use a transaction, and I watch for the N+1 problem when I load relations. In production I never use `synchronize`. I use migrations.

## How it works

### Connect once

<!-- code: src/app.module.ts#module -->
```ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { validateEnv } from './config/env.js';
import { OrdersModule } from './orders/orders.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }), // stops at startup if a value is bad
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        url: config.getOrThrow<string>('DATABASE_URL'),
        autoLoadEntities: true,
        synchronize: config.get('NODE_ENV') === 'test', // never true in production: use migrations
      }),
    }),
    AuthModule,
    OrdersModule,
  ],
})
export class AppModule {}
```

`forRootAsync` waits for `ConfigService`, so the connection string comes from the checked configuration.

### An entity is a table

<!-- code: src/orders/order.entity.ts#entity -->
```ts
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { Product } from '../products/product.entity.js';
import { User } from '../users/user.entity.js';

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn()
  id: number;

  @Index() // PostgreSQL does not index foreign keys by itself
  @Column({ type: 'int' })
  userId: number;

  @ManyToOne(() => User, (user) => user.orders)
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;

  @ManyToOne(() => Product)
  product: Relation<Product>;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ type: 'int' })
  totalInPaise: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
```

**Relations:** `@ManyToOne` is the side with the foreign key: many orders belong to one user. `@OneToMany` is the other side and creates no column. `@ManyToMany` needs `@JoinTable()` on one side.

**Why `Relation<User>`?** Order imports User, and User imports Order. In an ES module project this circle can crash at startup. `Relation<>` prevents that. In CommonJS projects you often see plain `User`.

### Reading

<!-- code: src/orders/orders.service.ts#read -->
```ts
async findOwn(userId: number, id: number) {
  const order = await this.orders.findOne({ where: { id, userId }, relations: { product: true } });
  if (!order) throw new NotFoundException('Order not found'); // same answer for someone else's order
  return order;
}

async list(userId: number, { page, limit }: ListOrdersDto) {
  const [items, total] = await this.orders.findAndCount({
    where: { userId },
    relations: { product: true }, // one JOIN instead of one query per order
    order: { id: 'DESC' },
    take: limit,
    skip: (page - 1) * limit,
  });
  return { items, page, limit, total };
}
```

### A transaction

An order must reduce the stock **and** save the order. Both, or nothing.

<!-- code: src/orders/orders.service.ts#create -->
```ts
create(userId: number, dto: CreateOrderDto) {
  return this.dataSource.transaction(async (manager) => { // error inside = rollback
    const product = await manager.findOne(Product, {
      where: { id: dto.productId },
      lock: { mode: 'pessimistic_write' }, // SELECT ... FOR UPDATE: other buyers wait here
    });
    if (!product) throw new NotFoundException('Product not found');
    if (product.stock < dto.quantity) throw new ConflictException('Out of stock');

    product.stock -= dto.quantity;
    await manager.save(product); // always use manager in here, never this.orders
    return manager.save(manager.create(Order, {
      userId, product, quantity: dto.quantity, totalInPaise: product.priceInPaise * dto.quantity,
    }));
  });
}
```

**What to explain:**

1. An error inside the function rolls everything back. If it finishes, it commits.
2. **Use only `manager` inside.** `this.orders.save(...)` would use a different connection, outside the transaction. This is the most common mistake.
3. The lock makes other buyers of the same product wait. Without it, two buyers can both read "stock 1" and both buy. In the test, five buyers try to get the last item at the same time: one gets 201, four get 409.

### The N+1 problem

```ts
const orders = await this.orders.find();            // 1 query
for (const order of orders) {
  order.user = await this.users.findOneBy({ id: order.userId }); // + 1 query for each order
}
```

With 100 orders, this is 101 queries. Load the relation in one go with `relations: { user: true }`, or write a join with the query builder. To find the problem, turn on `logging: true` in development and count.

### Migrations

`synchronize: true` changes the tables at startup so they match the entities. If you rename a column, it can **drop the old one with its data**. Fine for a test, never in production. Instead:

```bash
typeorm migration:generate src/migrations/AddStatus -d src/data-source.ts
typeorm migration:run -d src/data-source.ts
```

A migration is a file with `up` and `down`. It is in Git, it is reviewed, and it runs once in each environment.

## TypeORM or Prisma?

| | TypeORM | Prisma |
|---|---|---|
| Model | Classes with decorators | One `schema.prisma` file |
| In Nest | Official package, `Repository` is injected | You write a small `PrismaService` |
| Type safety | Good | Very good, also for partial selects |
| Complex SQL | Query builder | Raw SQL |

**With Prisma**, the usual answer is: "I create a `PrismaService` that extends `PrismaClient`, connect in `onModuleInit`, disconnect in `onModuleDestroy`, and inject it in my services."

**Mongoose** follows the same pattern as TypeORM: `MongooseModule.forRoot(uri)`, `forFeature([{ name, schema }])`, and `@InjectModel(Order.name)`.

## Common mistakes

- `synchronize: true` in production.
- **"Entity metadata for Order#product was not found."** With `autoLoadEntities`, Nest knows only the entities listed in some `forFeature`. Here `OrdersModule` needs `forFeature([Order, Product])`.
- Using the injected repository inside a transaction.
- Returning entities directly, with private columns. Set `select: false` on the password hash.
- No index on foreign keys. PostgreSQL does not create one by itself.
- Calling a payment API inside a transaction. The lock is held until the API answers.

## ⭐ Interview lens

> **Q: How do you use a database in NestJS?**  
> A: With PostgreSQL I would use the TypeORM package. In the root module I set up the connection with `forRootAsync`, so the settings come from the config service. Each feature module registers its entities with `forFeature`, and then I inject the repository into the service with `@InjectRepository`. The controller never touches the repository. For schema changes I use migrations, and `synchronize` stays off in production, because it can delete columns.

> **Q: How do you handle transactions?**  
> A: I inject the DataSource and call `dataSource.transaction` with an async function. It gives me an entity manager, and I do all reads and writes with this manager. If the function throws, everything is rolled back, otherwise it is committed. For example, when a user buys something, I lock the product row, check the stock, reduce it and insert the order. The important detail is not to use the normal injected repository inside, because it works on another connection, outside the transaction.

> **Q: What is the N+1 problem, and how do you fix it?**  
> A: It happens when I load a list with one query and then run one more query for each item, for example 100 orders and then the user of each. That is 101 queries instead of one. In TypeORM I load the relation together with the list, using the `relations` option, or a left join in the query builder. In GraphQL I would use a DataLoader, which collects the ids and loads them in one query. I notice the problem by looking at the SQL log.

> **Q: Repository or QueryBuilder?**  
> A: I use the repository for normal work, because `find`, `save` and `delete` are short and easy to read. I change to the query builder when I need grouping, special joins or a dynamic filter. For a very complex report I write plain SQL with parameters. In all cases I pass values as parameters and never build the SQL from strings.

> **Q: How do two users not buy the same last item?**  
> A: The check and the update must not be separated. Either I lock the row with a pessimistic write lock inside a transaction, so the second buyer waits and then sees stock zero. Or I use one atomic update, "reduce the stock where stock is at least one", and look at the number of changed rows. The atomic update is faster, and the lock is easier when I have more logic to run between reading and writing.

## Cheat-card

- `forRootAsync` once, `forFeature([Entity])` per module, `@InjectRepository(Entity)`.
- `@ManyToOne` holds the foreign key.
- `dataSource.transaction(async (manager) => …)`, **only `manager` inside**.
- N+1 → `relations: { user: true }` or a join.
- Production: migrations, `synchronize: false`.
- Last item: `pessimistic_write` lock or atomic update.
