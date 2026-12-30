import 'reflect-metadata';
// #region dto
import { IsInt, IsString, Length, Max, Min } from 'class-validator';

export class CreateOrderDto {
  @IsInt() @Min(1)
  productId!: number;

  @IsInt() @Min(1) @Max(100)
  quantity!: number;

  @IsString() @Length(2, 200)
  address!: string;
}
// #endregion

// #region service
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
// #endregion

// #region guard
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
// #endregion

// #region interceptor
import { CallHandler, NestInterceptor } from '@nestjs/common';
import { map, Observable } from 'rxjs';

@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((data) => ({ success: true, data }))); // runs after the handler
  }
}
// #endregion

// #region controller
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
// #endregion

// #region module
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
// #endregion
