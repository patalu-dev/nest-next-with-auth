import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';

const TEST_PREFIX = `e2e_${Date.now()}`;
const TEST_USERNAME = `${TEST_PREFIX}_admin`;
const TEST_PASSWORD = 'E2ePassword1!';

function extractCookie(setCookie: string | string[] | undefined, name: string) {
  if (!setCookie) return undefined;
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  const match = list.find((cookie) => cookie.startsWith(`${name}=`));
  return match ? match.split(';')[0].split('=')[1] : undefined;
}

describe('Auth + RBAC (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let adminRoleId: number;
  let accessTokenCookie: string | undefined;
  let csrfToken: string | undefined;
  let agent: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    prisma = new PrismaClient();
    await prisma.$connect();

    const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
    if (!adminRole) {
      throw new Error('Missing seed data. Run: pnpm db:push && pnpm db:seed');
    }
    adminRoleId = adminRole.id;

    await prisma.user.deleteMany({
      where: { username: { startsWith: TEST_PREFIX } },
    });
    await prisma.user.create({
      data: {
        name: 'E2E Admin',
        username: TEST_USERNAME,
        password: await bcrypt.hash(TEST_PASSWORD, 10),
        isActive: true,
        mustChangePassword: false,
        roles: { connect: [{ id: adminRoleId }] },
      },
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    agent = request.agent(app.getHttpServer());
  });

  afterAll(async () => {
    if (app) await app.close();
    if (prisma) {
      await prisma.user.deleteMany({
        where: { username: { startsWith: TEST_PREFIX } },
      });
      await prisma.$disconnect();
    }
  });

  it('rejects unauthenticated access to protected routes', async () => {
    await request(app.getHttpServer()).get('/api/users').expect(401);
  });

  it('logs in and sets httpOnly auth cookies + CSRF cookie', async () => {
    const response = await agent
      .post('/api/auth/login')
      .send({ username: TEST_USERNAME, password: TEST_PASSWORD })
      .expect(200);

    expect(response.body.user.username).toBe(TEST_USERNAME);
    expect(response.body.user.mustChangePassword).toBe(false);

    accessTokenCookie = extractCookie(response.headers['set-cookie'], 'access_token');
    csrfToken = extractCookie(response.headers['set-cookie'], 'csrf_token');
    expect(accessTokenCookie).toBeTruthy();
    expect(csrfToken).toBeTruthy();
  });

  it('returns the current profile', async () => {
    const response = await agent.get('/api/auth/profile').expect(200);
    expect(response.body.username).toBe(TEST_USERNAME);
  });

  it('lists users and roles for an admin', async () => {
    const users = await agent.get('/api/users').expect(200);
    expect(Array.isArray(users.body.items)).toBe(true);

    const roles = await agent.get('/api/roles').expect(200);
    expect(Array.isArray(roles.body.items)).toBe(true);
  });

  it('lists audit logs for an admin', async () => {
    const response = await agent.get('/api/audit-logs').expect(200);
    expect(Array.isArray(response.body.items)).toBe(true);
  });

  it('blocks mutations without the CSRF header', async () => {
    await agent
      .post('/api/users')
      .send({
        name: 'No CSRF',
        username: `${TEST_PREFIX}_nocsrf`,
        isActive: true,
        roleIds: [adminRoleId],
      })
      .expect(403);
  });

  it('creates and soft-deletes a user with a valid CSRF token', async () => {
    const createResponse = await agent
      .post('/api/users')
      .set('X-CSRF-Token', csrfToken!)
      .send({
        name: 'E2E Created',
        username: `${TEST_PREFIX}_created`,
        isActive: true,
        roleIds: [adminRoleId],
      })
      .expect(201);

    expect(createResponse.body.username).toBe(`${TEST_PREFIX}_created`);
    const createdId = createResponse.body.id;

    await agent
      .patch(`/api/users/${createdId}`)
      .set('X-CSRF-Token', csrfToken!)
      .send({ name: 'E2E Updated' })
      .expect(200);

    const logs = await agent
      .get('/api/audit-logs?subject=User&limit=20')
      .expect(200);

    const createLog = logs.body.items.find(
      (log: any) => log.action === 'create' && log.targetId === String(createdId),
    );
    expect(createLog?.details?.snapshot?.username).toBe(
      `${TEST_PREFIX}_created`,
    );
    expect(createLog?.details?.snapshot?.password).toBeUndefined();
    expect(createLog?.details?.snapshot?.refreshToken).toBeUndefined();

    const updateLog = logs.body.items.find(
      (log: any) => log.action === 'update' && log.targetId === String(createdId),
    );
    expect(updateLog?.details?.changes?.name).toEqual({
      from: 'E2E Created',
      to: 'E2E Updated',
    });

    await agent
      .delete(`/api/users/${createdId}`)
      .set('X-CSRF-Token', csrfToken!)
      .expect(200);

    const logsAfterDelete = await agent
      .get('/api/audit-logs?subject=User&limit=20')
      .expect(200);
    const deleteLog = logsAfterDelete.body.items.find(
      (log: any) => log.action === 'delete' && log.targetId === String(createdId),
    );
    expect(deleteLog?.details?.snapshot?.username).toBe(
      `${TEST_PREFIX}_created`,
    );
    expect(deleteLog?.details?.snapshot?.password).toBeUndefined();
  });

  it('filters audit logs by subject case-insensitively', async () => {
    const response = await agent
      .get('/api/audit-logs?subject=user&limit=20')
      .expect(200);

    expect(response.body.items.length).toBeGreaterThan(0);
    expect(
      response.body.items.every((log: any) => log.subject === 'User'),
    ).toBe(true);
  });

  it('filters audit logs by detail with subject, case-insensitively', async () => {
    const term = `${TEST_PREFIX}_created`.toUpperCase();
    const response = await agent
      .get(
        `/api/audit-logs?subject=user&details=${encodeURIComponent(term)}&limit=20`,
      )
      .expect(200);

    expect(response.body.items.length).toBeGreaterThan(0);
    expect(
      response.body.items.every((log: any) => log.subject === 'User'),
    ).toBe(true);
  });

  it('requires subject for detail search', async () => {
    await agent.get('/api/audit-logs?details=alice').expect(400);
  });

  it('logs out and invalidates the session', async () => {
    await agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', csrfToken!)
      .expect(200);

    await agent.get('/api/auth/profile').expect(401);
  });
});
