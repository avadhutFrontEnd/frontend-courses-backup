// #region entity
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
// #endregion
