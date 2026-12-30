// #region entity
import { Column, Entity, OneToMany, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { Order } from '../orders/order.entity.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text', unique: true })
  email: string;

  @Column({ type: 'text', select: false }) // not loaded unless you ask for it
  passwordHash: string;

  @Column({ type: 'text', default: 'user' })
  role: string;

  @OneToMany(() => Order, (order) => order.user)
  orders: Relation<Order[]>;
}
// #endregion
