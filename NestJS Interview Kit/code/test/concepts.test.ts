// Proves claims made in the lessons: request order, scopes, dynamic modules, common errors, hooks
import { type ArgumentsHost, type CallHandler, type CanActivate, Catch, Controller, type ExceptionFilter, Get, Global, Injectable, Module, type NestInterceptor, type OnApplicationBootstrap, type OnModuleDestroy, type OnModuleInit, Param, type PipeTransform, UseFilters, UseGuards, UseInterceptors } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { map, tap } from 'rxjs';
import { expect, it } from 'vitest';
import { CatService, CheckoutModule, CheckoutService, DogService, MailModule, MailService, PAYMENT_GATEWAY, RequestCounter, SingletonCounter } from '../src/demo/providers.js';

const log: string[] = [];
const guard = (n: string) => { @Injectable() class G implements CanActivate { canActivate(c: any) { log.push(`guard ${n}`); return c.switchToHttp().getRequest().query.deny !== n; } } return G; };
const inter = (n: string) => { @Injectable() class I implements NestInterceptor { intercept(_: any, next: CallHandler) { log.push(`before ${n}`); return next.handle().pipe(tap({ next: () => log.push(`after ${n}`), error: () => log.push(`interceptor saw error ${n}`) })); } } return I; };
@Injectable() class LogPipe implements PipeTransform { transform(v: unknown) { log.push('pipe'); return v; } }
@Catch() class LogFilter implements ExceptionFilter { catch(_: unknown, h: ArgumentsHost) { log.push('filter'); h.switchToHttp().getResponse().status(500).end(); } }
@Injectable() class Svc { run(id: string) { log.push('service'); if (id === 'boom') throw new Error('x'); return id; } }
@Controller() @UseGuards(guard('controller')) @UseInterceptors(inter('controller')) @UseFilters(LogFilter)
class C { constructor(private s: Svc) {} @Get('x/:id') @UseGuards(guard('route')) @UseInterceptors(inter('route')) h(@Param('id', LogPipe) id: string) { log.push('handler'); return { v: this.s.run(id) }; } }

it('request order', async () => {
  const m = await Test.createTestingModule({ controllers: [C], providers: [Svc] }).compile(); const app = m.createNestApplication({ logger: false });
  app.use((_: any, __: any, n: () => void) => { log.push('middleware'); n(); }); app.useGlobalGuards(new (guard('global'))()); app.useGlobalInterceptors(new (inter('global'))()); await app.init(); const s = app.getHttpServer();
  await request(s).get('/x/1').expect(200);
  expect(log).toEqual(['middleware', 'guard global', 'guard controller', 'guard route', 'before global', 'before controller', 'before route', 'pipe', 'handler', 'service', 'after route', 'after controller', 'after global']);
  log.length = 0; await request(s).get('/x/boom').expect(500); expect(log.slice(-5)).toEqual(['service', 'interceptor saw error route', 'interceptor saw error controller', 'interceptor saw error global', 'filter']);
  log.length = 0; await request(s).get('/x/1?deny=global'); expect(log).toEqual(['middleware', 'guard global', 'filter']);
  await app.close();
});
it('custom providers, dynamic, circular', async () => {
  const m = await Test.createTestingModule({ imports: [CheckoutModule, MailModule.forRoot({ from: 'a@b' })], providers: [CatService, DogService] }).compile();
  expect(await m.get(CheckoutService).pay(5)).toBe('paid 5'); expect(m.get('GREETING', { strict: false })).toBe('Welcome to shop'); expect(m.get('GATEWAY_ALIAS', { strict: false })).toBe(m.get(PAYMENT_GATEWAY, { strict: false })); expect(m.get(MailService, { strict: false }).options.from).toBe('a@b'); expect(m.get(CatService).dogs).toBe(m.get(DogService));
  const o = await Test.createTestingModule({ imports: [CheckoutModule] }).overrideProvider(PAYMENT_GATEWAY).useValue({ charge: async () => 'fake' }).compile(); expect(await o.get(CheckoutService).pay(1)).toBe('fake');
});
it('scopes: request scope spreads to the controller', async () => {
  let made = 0, madePlain = 0;
  @Controller() class Q { constructor(private a: SingletonCounter, private b: RequestCounter) { made++; } @Get('c') g() { return { s: ++this.a.count, r: ++this.b.count }; } }
  @Controller() class P { constructor(_a: SingletonCounter) { madePlain++; } @Get('p') g() { return 1; } }
  const m = await Test.createTestingModule({ controllers: [Q, P], providers: [SingletonCounter, RequestCounter] }).compile(); const app = m.createNestApplication({ logger: false }); await app.init(); const s = app.getHttpServer();
  expect((await request(s).get('/c')).body).toEqual({ s: 1, r: 1 }); expect((await request(s).get('/c')).body).toEqual({ s: 2, r: 1 }); await request(s).get('/p'); await request(s).get('/p'); expect(made).toBe(2); expect(madePlain).toBe(1); await app.close();
});
it('missing export gives the famous error; hooks run in order; two imports share one instance', async () => {
  @Injectable() class A { id = Math.random(); } @Module({ providers: [A] }) class Closed {} @Module({ providers: [A], exports: [A] }) class Open {}
  @Injectable() class B { constructor(readonly a: A) {} } await expect(Test.createTestingModule({ imports: [Closed], providers: [B] }).compile()).rejects.toThrow(/can't resolve dependencies of the B/);
  @Injectable() class B2 { constructor(readonly a: A) {} } @Module({ imports: [Open], providers: [B], exports: [B] }) class M1 {} @Module({ imports: [Open], providers: [B2], exports: [B2] }) class M2 {} const two = await Test.createTestingModule({ imports: [M1, M2] }).compile(); expect(two.get(B, { strict: false }).a).toBe(two.get(B2, { strict: false }).a);
  const h: string[] = []; @Injectable() class H implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy { onModuleInit() { h.push('init'); } onApplicationBootstrap() { h.push('bootstrap'); } onModuleDestroy() { h.push('destroy'); } beforeApplicationShutdown() { h.push('before'); } onApplicationShutdown() { h.push('shutdown'); } }
  const app = (await Test.createTestingModule({ providers: [H] }).compile()).createNestApplication({ logger: false }); await app.init(); await app.close(); expect(h).toEqual(['init', 'bootstrap', 'destroy', 'before', 'shutdown']);
  @Global() @Module({ providers: [A], exports: [A] }) class Gl {} @Module({ providers: [B], exports: [B] }) class NoImport {} const g = await Test.createTestingModule({ imports: [Gl, NoImport] }).compile(); expect(g.get(B, { strict: false }).a).toBeInstanceOf(A); void map;
});
