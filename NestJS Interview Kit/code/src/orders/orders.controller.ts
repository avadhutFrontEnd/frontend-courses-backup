// #region controller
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
// #endregion
