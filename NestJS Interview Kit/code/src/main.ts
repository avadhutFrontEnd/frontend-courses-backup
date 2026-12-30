// #region main
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp } from './setup.js';

const app = await NestFactory.create(AppModule); // builds the whole object graph
setupApp(app);
await app.listen(process.env.PORT ?? 3000);
// #endregion
