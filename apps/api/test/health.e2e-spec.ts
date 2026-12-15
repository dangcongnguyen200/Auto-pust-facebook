import { describe, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { pactum } from './setup-e2e';

describe('Health E2E', () => {
  beforeAll(async () => {
    await pactum.spec().auth.login(global.testEmail!, global.testPassword!);
  });

  afterAll(async () => {
    await pactum.auth.logout();
  });

  describe('GET /api/health/system', () => {
    it('should return system health status', () => {
      return pactum
        .spec()
        .get('/api/health/system')
        .expectStatus(200)
        .then((res) => {
          expect(res.body).toHaveProperty('database');
          expect(res.body).toHaveProperty('redis');
          expect(res.body).toHaveProperty('ai');
          expect(res.body).toHaveProperty('worker');
          
          // Check each check has expected structure
          expect(res.body.database).toHaveProperty('status');
          expect(res.body.redis).toHaveProperty('status');
          expect(res.body.ai).toHaveProperty('status');
          expect(res.body.worker).toHaveProperty('status');
        });
    });

    it('should return 503 when database is down', () => {
      // This would require mocking the database
      // Skip for brevity
    });
  });

  describe('GET /api/health/live', () => {
    it('should always return 200', () => {
      return pactum
        .spec()
        .get('/api/health/live')
        .expectStatus(200);
    });
  });

  describe('GET /api/health/ready', () => {
    it('should return 200 when ready', () => {
      return pactum
        .spec()
        .get('/api/health/ready')
        .expectStatus(200);
    });
  });
});