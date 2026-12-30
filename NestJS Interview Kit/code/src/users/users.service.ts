// #region service
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async create(email: string, passwordHash: string) {
    try {
      const user = await this.users.save(this.users.create({ email, passwordHash }));
      return { id: user.id, email: user.email };
    } catch (error) {
      // 23505 is the PostgreSQL code for "this value already exists"
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Email is already registered');
      throw error;
    }
  }

  findForLogin(email: string) {
    return this.users.findOne({
      where: { email },
      select: { id: true, role: true, passwordHash: true },
    });
  }
}
// #endregion
