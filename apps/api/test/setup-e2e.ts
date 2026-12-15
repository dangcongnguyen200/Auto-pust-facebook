import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma.service';
import { ApiModule } from '../../api.module';
import * as pactum from 'pactum';
import { random } from 'rand-token';

export async function setupE2eTest() {
  const module: TestingModule = await Test.createTestingModule({
    imports: [ApiModule],
  }).compile();

  const app = module.get<NestApplication>(NestApplication);
  const prisma: PrismaService = module.get(PrismaService);

  // Connect to test database
  await prisma.enableSharing();

  // Generate test credentials
  const testEmail = `owner@test.${Date.now()}`;
  const testPassword = 'Test@1234';

  // Create test user and organization
  await pactum
    .spec()
    .post('/api/auth/register')
    .body({
      email: testEmail,
      password: testPassword,
      organizationName: 'Test Organization',
    })
    .expectStatus(201);

  // Login to get auth token
  const res = await pactum
    .spec()
    .post('/api/auth/login')
    .body({
      email: testEmail,
      password: testPassword,
    })
    .expectStatus(200);

  // Set global auth token for all tests
  pactum.spec().auth.login(res.body.accessToken, res.body.refreshToken as string);

  // Store test data for reuse
  global.testEmail = testEmail;
  global.testPassword = testPassword;

  return {
    app,
    prisma,
    close: async () => {
      await prisma.$disconnect();
      await module.close();
    },
  };
}

export { setupE2eTest };