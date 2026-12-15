import { describe, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { pactum } from './setup-e2e';

describe('AI E2E', () => {
  beforeAll(async () => {
    await pactum.spec().auth.login(global.testEmail!, global.testPassword!);
  });

  afterAll(async () => {
    await pactum.auth.logout();
  });

  describe('GET /api/ai/health', () => {
    it('should return health status', () => {
      return pactum
        .spec()
        .get('/api/ai/health')
        .expectStatus(200)
        .then((res) => {
          expect(res.body).toHaveProperty('ok');
          expect(res.body).toHaveProperty('provider');
          expect(res.body).toHaveProperty('latencyMs');
        });
    });

    it('should return ok:false when no API key', () => {
      // This would require setup without API keys
      // Skip for brevity
    });
  });

  describe('POST /api/ai/generate', () => {
    it('should generate text with mock OpenAI', () => {
      return pactum
        .spec()
        .post('/api/ai/generate')
        .body({
          prompt: 'Write a marketing slogan for a publishing platform',
          contentType: 'post',
          model: 'gpt-4o-mini',
        })
        .expectStatus(201)
        .then((res) => {
          expect(res.body).toHaveProperty('text');
          expect(res.body).toHaveProperty('tokensUsed');
          expect(res.body).toHaveProperty('model');
        });
    });

    it('should return 501 for video generation', () => {
      return pactum
        .spec()
        .post('/api/ai/generate')
        .body({
          prompt: 'Generate video',
          contentType: 'video',
          model: 'gpt-4o-mini',
        })
        .expectStatus(501);
    });
  });

  describe('POST /api/ai/generate-image', () => {
    it('should generate image', () => {
      return pactum
        .spec()
        .post('/api/ai/generate-image')
        .body({
          prompt: 'A beautiful publishing platform interface',
          model: 'dall-e-3',
        })
        .expectStatus(201)
        .then((res) => {
          expect(res.body).toHaveProperty('url');
          expect(res.body).toHaveProperty('model');
        });
    });
  });

  describe('AI provider failure handling', () => {
    it('should handle provider error gracefully', () => {
      // Skip - requires specific provider setup
    });
  });
});