---
title: "Dependency injection"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 02. Dependency injection

*14 min. The most important lesson.*

## Say it in 30 seconds

Dependency injection means a class does not create the things it needs. It asks for them in its constructor, and somebody else provides them. In Nest, that somebody is the IoC container. At startup it reads the constructor types, creates each provider once, and passes it in. So my classes are loosely connected, and in a test I can replace the real database with a fake.

## Why it matters

Without injection, a class builds its own dependencies:

```ts
class OrdersService {
  private users = new UsersService(new Repository(/* and so on */)); // fixed forever
}
```

You cannot test this without a database, and every change in `UsersService` breaks it. With injection you only write what you need:

```ts
@Injectable()
class OrdersService {
  constructor(private readonly users: UsersService) {}
}
```

## The concept, simply

The container is like a big box with labels. The label is called a **token**. When you write `private users: UsersService`, the class itself is the token. Nest looks for that label and gives you what is stored there.

**How does Nest know the type at run time?** TypeScript types normally disappear. But with `emitDecoratorMetadata` turned on, the compiler stores the constructor types of decorated classes, and Nest reads them with `reflect-metadata`. That is why a decorator such as `@Injectable()` is needed.

**IoC**, inversion of control, is the general idea: the framework creates and calls my code, not the other way round. Dependency injection is one way to do it.

## How it works

### Tokens: when the type is an interface

An interface does not exist at run time, so it cannot be a label. Create your own token:

<!-- code: src/demo/providers.ts#token -->
```ts
export interface PaymentGateway { charge(amount: number): Promise<string> }
export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY'); // interfaces are gone at run time, so use a token

@Injectable()
export class FakeGateway implements PaymentGateway {
  async charge(amount: number) { return `paid ${amount}`; }
}

@Injectable()
export class CheckoutService {
  constructor(@Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway) {}
  pay(amount: number) { return this.gateway.charge(amount); }
}
```

Now `CheckoutService` does not know if the gateway is Stripe, Razorpay or a fake. This is the "D" in SOLID.

### Four ways to define a provider

<!-- code: src/demo/providers.ts#recipes -->
```ts
@Module({
  providers: [
    CheckoutService, // short for { provide: CheckoutService, useClass: CheckoutService }
    { provide: PAYMENT_GATEWAY, useClass: FakeGateway },           // which class to create
    { provide: 'APP_NAME', useValue: 'shop' },                     // a ready value
    { provide: 'GREETING', inject: ['APP_NAME'],                   // built by a function, may be async
      useFactory: async (name: string) => `Welcome to ${name}` },
    { provide: 'GATEWAY_ALIAS', useExisting: PAYMENT_GATEWAY },    // second name, same instance
  ],
  exports: [CheckoutService],
})
export class CheckoutModule {}
```

| Recipe | Use it when |
|---|---|
| `useClass` | You want to choose the class, for example a fake one in development |
| `useValue` | You already have the object: a constant, or a mock in a test |
| `useFactory` | Creating it needs code, other providers or `await` |
| `useExisting` | You need a second name for the same instance |

### Scopes: how long an instance lives

<!-- code: src/demo/providers.ts#scope -->
```ts
@Injectable() // default: one instance for the whole app
export class SingletonCounter { count = 0; }

@Injectable({ scope: Scope.REQUEST }) // a new instance for each request
export class RequestCounter { count = 0; }
```

| Scope | Instances |
|---|---|
| `DEFAULT` | One for the whole app |
| `REQUEST` | A new one for each request |
| `TRANSIENT` | A new one for each class that injects it |

**Request scope spreads.** If a service is request-scoped, each class that injects it, including the controller, is also created again for every request. That costs time. To carry a request id or a tenant, `AsyncLocalStorage` is usually better.

### Dynamic modules

A normal module is fixed. A dynamic module takes options, for example `ConfigModule.forRoot({ ... })`. It is only a static method that returns a module object:

<!-- code: src/demo/providers.ts#dynamic -->
```ts
@Module({})
export class MailModule {
  static forRoot(options: { from: string }): DynamicModule {
    return {
      module: MailModule,
      global: true,
      providers: [{ provide: 'MAIL_OPTIONS', useValue: options }, MailService],
      exports: [MailService],
    };
  }
}
```

**Names by convention:** `forRoot` is called once, in the root module, for global settings such as the database connection. `forFeature` is called in each feature, for example to register its entities. `register` is for settings that differ each time. The `Async` version, such as `forRootAsync`, gets its options from a factory, so it can read them from `ConfigService`.

### Circular dependencies

A needs B, and B needs A. Nest cannot decide which one to create first. `forwardRef` on both sides solves it:

<!-- code: src/demo/providers.ts#circular -->
```ts
@Injectable()
export class CatService {
  constructor(@Inject(forwardRef(() => DogService)) readonly dogs: unknown) {}
}
@Injectable()
export class DogService {
  constructor(@Inject(forwardRef(() => CatService)) readonly cats: unknown) {}
}
```

It works, but it is a warning about the design. Usually the shared part belongs in a third service, or one side should send an event.

## Common mistakes

- **Storing user data in a singleton:** `this.currentUser = user` in a service is shared by *all* requests, so users can see each other's data. Pass it as a parameter.
- **Injecting an interface without a token.** Nest fails at startup, because there is no such label.
- **Making a service request-scoped only to read the user.** Use a `@CurrentUser()` decorator (lesson 05).

## ⭐ Interview lens

> **Q: What is dependency injection, and how does Nest implement it?**  
> A: Dependency injection means a class receives what it needs instead of creating it. In Nest, I mark a class with `@Injectable`, list it in the providers of a module, and ask for it in a constructor. At startup, the IoC container reads the constructor types from the metadata that TypeScript creates, finds the matching provider for each token, creates the dependencies first, and then my class. By default each provider is created once and shared. The practical benefit is testing: I can replace a repository with a fake object, without changing the service.

> **Q: What are the provider scopes?**  
> A: There are three. The default is a singleton, one instance for the whole application, and it is right for almost everything, because services normally keep no state. Request scope creates a new instance for each request, and transient creates a new one for each class that injects it. Request scope has a cost: it spreads upward, so the controller that uses such a service is also created again for each request. I would use it only when really needed, for example for tenant-specific connections, and otherwise use AsyncLocalStorage.

> **Q: What is a custom provider? When do you need one?**  
> A: It is a provider where I tell Nest exactly how to get the value, with `useClass`, `useValue`, `useFactory` or `useExisting`. I need one when a plain class is not enough. For example, I inject a payment gateway by an interface. Interfaces do not exist at run time, so I create a symbol as a token and provide a class for it. Or I use a factory to create a Redis client, because it needs settings from the config service.

> **Q: How do you solve a circular dependency?**  
> A: The quick solution is `forwardRef` on both sides, which lets Nest resolve the reference later. But I see it as a sign that the responsibilities are mixed. My first choice is to move the shared logic into a third service that both can use, or to use an event, so that one side does not need to know the other.

> **Q: What is the difference between `forRoot` and `forFeature`?**  
> A: Both are static methods that return a dynamic module. `forRoot` is called once in the root module and sets up something global, like the database connection. `forFeature` is called in a feature module and registers only what that feature needs, such as the repository for the order entity. If the options come from another provider, like the config service, I use `forRootAsync` with a factory.

## Cheat-card

- Class asks in the constructor → container finds it **by token** → creates it once → injects it.
- Needs `@Injectable()` and `emitDecoratorMetadata`.
- Interface → own token + `@Inject(TOKEN)`.
- `useClass`, `useValue`, `useFactory`, `useExisting`.
- `DEFAULT` one, `REQUEST` per request (**spreads up**), `TRANSIENT` per consumer.
- `forRoot` once, `forFeature` per feature, `Async` = options from a factory.
- Circular: `forwardRef` works, better design is better.
