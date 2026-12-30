// #region unit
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
// #endregion
