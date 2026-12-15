import type { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthGuard } from '../../../src/identity/auth.guard';
import { UsersController } from '../../../src/identity/controllers/users.controller';
import { UsersService } from '../../../src/identity/services/users.service';
import { User, UserRole } from '../../../src/identity/user.entity';
import { UsersRepository } from '../../../src/identity/users.repository';

describe('Profil de l’utilisateur connecté (HTTP)', () => {
  let app: INestApplication<App>;
  let jwt: JwtService;
  const users: User[] = [
    {
      id: '550e8400-e29b-41d4-a716-446655440000',
      email: 'alice@example.com',
      name: 'Alice',
      role: UserRole.USER,
      password: 'stored-password-hash',
      createdAt: new Date('2026-09-25T10:00:00.000Z'),
    },
    {
      id: '550e8400-e29b-41d4-a716-446655440001',
      email: 'admin@example.com',
      name: 'Admin',
      role: UserRole.ADMIN,
      password: 'admin-password-hash',
      createdAt: new Date('2026-09-26T10:00:00.000Z'),
    },
  ];
  const repository = {
    findOne: jest.fn(),
    findOneBy: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'secret-de-test-uniquement-32-caracteres',
          signOptions: { algorithm: 'HS256', expiresIn: '1h' },
          verifyOptions: { algorithms: ['HS256'] },
        }),
      ],
      controllers: [UsersController],
      providers: [
        AuthGuard,
        UsersService,
        UsersRepository,
        { provide: getRepositoryToken(User), useValue: repository },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    jwt = moduleRef.get(JwtService);
    await app.init();
  });

  beforeEach(() => {
    repository.findOne
      .mockReset()
      .mockImplementation(async ({ where }: { where: { id: string } }) => {
        const user = users.find((candidate) => candidate.id === where.id);
        return user ? { id: user.id, role: user.role } : null;
      });
    repository.findOneBy
      .mockReset()
      .mockImplementation(async ({ id }: { id: string }) => {
        return users.find((user) => user.id === id) ?? null;
      });
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each(users)(
    '200 : retourne uniquement le profil public de $email',
    async (user) => {
      const token = await jwt.signAsync({ sub: user.id });
      const response = await request(app.getHttpServer())
        .get('/api/users/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body).toEqual({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        createdAt: user.createdAt.toISOString(),
      });
      expect(response.body).not.toHaveProperty('password');
      expect(response.text).not.toContain(user.password);
    },
  );

  it.each(['absent', 'invalide', 'signature incorrecte', 'expiré'])(
    '401 : refuse un token %s',
    async (kind) => {
      const call = request(app.getHttpServer()).get('/api/users/me');
      if (kind !== 'absent') {
        const token =
          kind === 'invalide'
            ? 'invalide'
            : await jwt.signAsync(
                { sub: users[0].id },
                kind === 'expiré'
                  ? { expiresIn: -1 }
                  : { secret: 'autre-secret' },
              );
        call.set('Authorization', `Bearer ${token}`);
      }

      const response = await call.expect(401);
      expect(response.body).toEqual({
        statusCode: 401,
        message: 'Unauthorized',
      });
    },
  );

  it('401 : refuse le token d’un utilisateur supprimé', async () => {
    const token = await jwt.signAsync({
      sub: '550e8400-e29b-41d4-a716-446655440002',
    });
    const response = await request(app.getHttpServer())
      .get('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);

    expect(response.body).toEqual({ statusCode: 401, message: 'Unauthorized' });
  });

  it('401 : refuse un profil supprimé après la vérification du token', async () => {
    repository.findOneBy.mockResolvedValue(null);
    const token = await jwt.signAsync({ sub: users[0].id });
    const response = await request(app.getHttpServer())
      .get('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);

    expect(response.body).toEqual({ statusCode: 401, message: 'Unauthorized' });
  });
});
