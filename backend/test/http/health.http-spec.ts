import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { HealthController } from '../../src/health.controller';

describe('GET /api/health', () => {
  let app: INestApplication<App>;
  const query = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: DataSource, useValue: { query } }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('répond sans authentification quand PostgreSQL est disponible', async () => {
    query.mockResolvedValueOnce([{ '?column?': 1 }]);

    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200, { status: 'ok' });
  });

  it('renvoie 503 sans divulguer les détails de la panne PostgreSQL', async () => {
    query.mockRejectedValueOnce(new Error('ECONNREFUSED postgres:5432'));

    await request(app.getHttpServer())
      .get('/api/health')
      .expect(503, { status: 'unavailable' });
  });
});
