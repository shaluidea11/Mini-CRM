import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { join } from 'path';

dotenv.config();

const baseDir = process.cwd().endsWith('apps/backend')
  ? process.cwd()
  : join(process.cwd(), 'apps/backend');

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'customer360',
  entities: [join(baseDir, 'src/**/*.entity{.ts,.js}')],
  migrations: [join(baseDir, 'src/migrations/*{.ts,.js}')],
  synchronize: false,
});
