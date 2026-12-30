import { type DynamicModule, forwardRef, Inject, Injectable, Module, Scope } from '@nestjs/common';

// #region token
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
// #endregion

// #region recipes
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
// #endregion

// #region scope
@Injectable() // default: one instance for the whole app
export class SingletonCounter { count = 0; }

@Injectable({ scope: Scope.REQUEST }) // a new instance for each request
export class RequestCounter { count = 0; }
// #endregion

// #region dynamic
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
// #endregion

@Injectable()
export class MailService {
  constructor(@Inject('MAIL_OPTIONS') readonly options: { from: string }) {}
}

// #region circular
@Injectable()
export class CatService {
  constructor(@Inject(forwardRef(() => DogService)) readonly dogs: unknown) {}
}
@Injectable()
export class DogService {
  constructor(@Inject(forwardRef(() => CatService)) readonly cats: unknown) {}
}
// #endregion
