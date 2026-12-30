---
title: "Guards, JWT and roles"
course: NestJS Interview Kit
tags: [nestjs, interview]
---

# 05. Guards, JWT and roles

*14 min*

## Say it in 30 seconds

A guard decides if a request may reach the handler. It returns true or false, or throws. I use two global guards. The first checks the JWT and puts the user on the request. The second compares the user's role with the roles that a route asks for through a `@Roles` decorator. Routes that need no login get a `@Public` decorator.

## Why it matters

Authentication asks *who are you?* and fails with **401**. Authorization asks *may you do this?* and fails with **403**. In Nest both are guards. "How did you implement auth in NestJS?" is close to certain, if Nest is on your CV.

## The flow

```text
POST /auth/login  →  check password with bcrypt  →  signed JWT { sub: 7, role: 'user' }

GET /orders  with  Authorization: Bearer <token>
   → JwtAuthGuard: token valid? request.user = { id: 7, role: 'user' }     no → 401
   → RolesGuard:   does the route have @Roles? does the role match?        no → 403
   → handler gets the user with @CurrentUser()
```

## How it works

### Step 1: login creates the token

<!-- code: src/auth/auth.service.ts#service -->
```ts
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersService, private readonly jwt: JwtService) {}

  async register(email: string, password: string) {
    return this.users.create(email, await bcrypt.hash(password, 12));
  }

  async login(email: string, password: string) {
    const user = await this.users.findForLogin(email);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Email or password is wrong'); // never say which one
    }
    return { accessToken: await this.jwt.signAsync({ sub: user.id, role: user.role }) };
  }
}
```

`sub` (subject) is the standard name for the user id. A JWT is signed, not encrypted: anyone can read it, so put no secrets in it.

### Step 2: small decorators that store information

<!-- code: src/auth/decorators.ts#decorators -->
```ts
import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';

export interface RequestUser { id: number; role: string }

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestUser => context.switchToHttp().getRequest().user,
);
```

`SetMetadata` attaches a value to the handler and does nothing else. A guard must read it. `createParamDecorator` makes your own `@CurrentUser()`, which is cleaner than `@Req()`.

### Step 3: the authentication guard

<!-- code: src/auth/jwt-auth.guard.ts#guard -->
```ts
import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC } from './decorators.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Missing token');
    try {
      const payload = await this.jwt.verifyAsync(token, { algorithms: ['HS256'] });
      request.user = { id: payload.sub, role: payload.role };
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
```

**The `Reflector`** reads the metadata. `getAllAndOverride` looks at the method first, then at the class, so a method can overrule its controller.

### Step 4: the roles guard

<!-- code: src/auth/roles.guard.ts#guard -->
```ts
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES } from './decorators.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<string[]>(ROLES, [context.getHandler(), context.getClass()]);
    if (!roles) return true; // no @Roles on this route
    const { user } = context.switchToHttp().getRequest();
    return roles.includes(user?.role); // false becomes 403 Forbidden
  }
}
```

### Step 5: make both global

<!-- code: src/auth/auth.module.ts#module -->
```ts
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { RolesGuard } from './roles.guard.js';

@Module({
  imports: [
    UsersModule,
    JwtModule.registerAsync({ // Async: the secret comes from another provider
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '15m' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    { provide: APP_GUARD, useClass: JwtAuthGuard }, // global guards, in this order
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
```

**Secure by default:** each new route needs a login, unless somebody writes `@Public()`. If you put guards on single routes instead, one forgotten guard is an open door.

**The order matters.** `JwtAuthGuard` is registered first, because `RolesGuard` needs `request.user`.

## What about Passport?

Many projects use `@nestjs/passport`. You write a *strategy* that says how to check the token, and `AuthGuard('jwt')` runs it:

```ts
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.getOrThrow('JWT_SECRET'),
    });
  }
  validate(payload: { sub: number; role: string }) {
    return { id: payload.sub, role: payload.role }; // becomes request.user
  }
}
```

For JWT alone, your own guard is about 15 lines and has fewer parts. Passport is worth it when you have several logins, such as Google and GitHub.

## Common mistakes

- **A role check is not an ownership check.** User 7 with a valid token can still ask for order 1 of user 8. Put the owner in the query: `where: { id, userId }`. In this kit, someone else's order gives 404.
- **`jwt.decode` instead of `verify`.** `decode` does not check the signature.
- **Long-lived access tokens.** You cannot easily cancel a JWT. Keep it to about 15 minutes and add a refresh token.
- **The secret written in the code.** Read it from the config (`registerAsync`).

## ⭐ Interview lens

> **Q: What is a guard?**  
> A: A guard is a class with a `canActivate` method, and it decides if a request may continue. It runs after middleware and before interceptors and pipes. If it returns false, Nest answers 403, and if I throw an UnauthorizedException, it answers 401. The advantage over middleware is the execution context: the guard knows which handler will run, so it can read metadata like the required roles. I use guards for authentication, roles and sometimes feature flags.

> **Q: How would you implement JWT authentication in NestJS?**  
> A: On login I look up the user, compare the password with the bcrypt hash, and sign a short-lived JWT that contains the user id and role. Then I write a guard that takes the token from the Authorization header, verifies it with the JwtService, and stores the user on the request. I register it globally with `APP_GUARD`, so all routes are protected by default, and mark login and registration with a `@Public` decorator. For longer sessions I add a refresh token, which is stored as a hash in the database, so I can cancel it.

> **Q: How do you implement role-based access control?**  
> A: I create a `@Roles` decorator with `SetMetadata`, so I can write `@Roles('admin')` on a route. A RolesGuard reads this metadata with the Reflector and compares it with the role of the logged-in user. If there is no such metadata, the route is open to every logged-in user. The roles guard must run after the authentication guard, because it needs the user. For larger systems I would check permissions instead of role names, so that a new role does not mean changing many routes.

> **Q: What is the Reflector?**  
> A: It is a helper class that reads the metadata which decorators put on classes and methods. For example, `@Roles('admin')` only stores a list. The guard asks the Reflector for it, normally with `getAllAndOverride`, which checks the method first and then the controller.

> **Q: How do you invalidate a JWT?**  
> A: A JWT is valid until it expires, so real logout needs something on the server. I keep access tokens short and store refresh tokens in the database, where I can cancel them. If an access token must stop working at once, I put its id on a deny list in Redis until it would have expired. That costs one lookup per request, so it is a trade-off between speed and control.

## Cheat-card

- Guard → `canActivate(context)` → `true`, `false` (403), or throw (401).
- `SetMetadata` stores, `Reflector` reads, `getAllAndOverride([handler, class])`.
- `APP_GUARD` twice: **JWT first, roles second**. `@Public()` for open routes.
- `@CurrentUser()` = `createParamDecorator`.
- Role ≠ ownership. Add `userId` to the query.
- 401 = who are you? 403 = not allowed.
