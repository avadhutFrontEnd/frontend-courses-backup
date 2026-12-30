// #region module
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User])], // makes Repository<User> available in this module
  providers: [UsersService],                   // created and owned by this module
  exports: [UsersService],                     // the only thing other modules may use
})
export class UsersModule {}
// #endregion
