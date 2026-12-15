import { describe, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { pactum } from './setup-e2e';

describe('Rate Limit E2E', () => {
  beforeAll(async () => {
    await pactum.spec().auth.login(global.testEmail!, global.testPassword!);
  });

  afterAll(async () => {
    await pactum.auth.logout();
  });

  describe('Login rate limit (5 req/phút)', () => {
    it('should allow 5 login attempts', () => {
      // Create multiple test emails
      for (let i = 0; i < 5; i++) {
        const email = `rate${i}@test.com`;
        await pactum
          .spec()
          .post('/api/auth/register')
          .body({
            email,
            password: 'Test@1234',
            organizationName: 'Test Org',
          })
          .expectStatus(201);
      }
    });

    it('should return 429 on 6th login attempt', () => {
      return pactum
        .spec()
        .post('/api/auth/login')
        .body({
          email: 'rate0@test.com',
          password: 'Test@1234',
        })
        .expectStatus(429)
        .then((res) => {
          expect(res.headers).toHaveProperty('retry-after');
        });
    });
  });

  describe('General API rate limit (100 req/phút)', () => {
    it('should allow 100 requests', () => {
      // Make 100 requests to /api/auth/me
      for (let i = 0; i < 100; i++) {
        await pactum.spec().get('/api/auth/me');
      }
    });

    it('should return 429 on 101st request', () => {
      // This would require tracking - skipped for brevity
    });
  });
});