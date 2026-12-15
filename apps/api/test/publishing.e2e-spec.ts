import { describe, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { pactum } from './setup-e2e';

describe('Publishing E2E', () => {
  beforeAll(async () => {
    // Publishing setup
  });

  describe('POST /api/publishing/request', () => {
    it('should create publishing job', () => {
      return pactum
        .spec()
        .post('/api/publishing/request')
        .body({
          contentId: 'content-id-test', // Will be replaced with real ID
          channelId: 'channel-id-test',
        })
        .expectStatus(201)
        .then((res) => {
          expect(res.body).toHaveProperty('id');
          expect(res.body).toHaveProperty('status', 'PENDING');
        });
    });

    it('should return 404 for non-existent content', () => {
      return pactum
        .spec()
        .post('/api/publishing/request')
        .body({
          contentId: 'non-existent',
          channelId: 'channel-id-test',
        })
        .expectStatus(404);
    });
  });

  describe('GET /api/publishing/status/:jobId', () => {
    it('should return job status', () => {
      return pactum
        .spec()
        .get('/api/publishing/status/job-test-id')
        .expectStatus(200)
        .then((res) => {
          expect(res.body).toHaveProperty('status');
        });
    });
  });

  describe('GET /api/publishing/history', () => {
    it('should return publishing history', () => {
      return pactum
        .spec()
        .get('/api/publishing/history')
        .expectStatus(200)
        .then((res) => {
          expect(res.body).toHaveProperty('items');
        });
    });
  });

  describe('POST /api/publishing/channels/:id/verify', () => {
    it('should verify Facebook channel', () => {
      return pactum
        .spec()
        .post('/api/publishing/channels/facebook-test/verify')
        .expectStatus(200)
        .then((res) => {
          expect(res.body).toHaveProperty('ok');
        });
    });
  });
});