import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Product } from '../products/product.entity.js';
import { CreateOrderDto, ListOrdersDto } from './order.dto.js';
import { Order } from './order.entity.js';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly dataSource: DataSource,
  ) {}

  // #region create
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
  // #endregion

  // #region read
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
  // #endregion

  async remove(id: number) {
    const { affected } = await this.orders.delete(id);
    if (!affected) throw new NotFoundException('Order not found');
  }
}
