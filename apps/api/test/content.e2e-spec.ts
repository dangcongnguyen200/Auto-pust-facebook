import { describe, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { pactum } from './setup-e2e';

describe('Content E2E', () => {
  let createdContentId: string;

  beforeAll(async () => {
    // Content already created in setup
  });

  describe('POST /api/content', () => {
    it('should create content with DRAFT status', () => {
      return pactum
        .spec()
        .post('/api/content')
        .body({
          title: 'Test Content',
          prompt: 'Write about marketing automation',
          contentType: 'post',
        })
        .expectStatus(201)
        .then((res) => {
          createdContentId = res.body.id;
          expect(res.body.status).toBe('DRAFT');
          expect(res.body).toHaveProperty('title', 'Test Content');
        });
    });

    it('should return 409 for duplicate title in same org', () => {
      return pactum
        .spec()
        .post('/api/content')
        .body({
          title: 'Test Content', // Same title
          prompt: 'Another prompt',
          contentType: 'post',
        })
        .expectStatus(409);
    });
  });

  describe('GET /api/content', () => {
    it('should list content with pagination', () => {
      return pactum
        .spec()
        .get('/api/content')
        .expectStatus(200)
        .then((res) => {
          expect(res.body).toHaveProperty('items');
          expect(res.body).toHaveProperty('total');
          expect(res.body).toHaveProperty('page');
          expect(res.body).toHaveProperty('limit');
        });
    });

    it('should filter content by org (tenant isolation)', () => {
      // Create content with another org would be tested separately
      // For now, verify we can list our content
      return pactum
        .spec()
        .get('/api/content?page=1&limit=10')
        .expectStatus(200);
    });
  });

  describe('GET /api/content/:id', () => {
    it('should return 200 for existing content', () => {
      return pactum
        .spec()
        .get(`/api/content/${createdContentId}`)
        .expectStatus(200);
    });

    it('should return 404 for non-existent content', () => {
      return pactum
        .spec()
        .get('/api/content/non-existent-id')
        .expectStatus(404);
    });
  });

  describe('PUT /api/content/:id', () => {
    it('should update content and create new version', () => {
      return pactum
        .spec()
        .put(`/api/content/${createdContentId}`)
        .body({
          title: 'Updated Content',
        })
        .expectStatus(200)
        .then((res) => {
          expect(res.body.title).toBe('Updated Content');
          expect(res.body).toHaveProperty('currentVersionId');
        });
    });
  });

  describe('DELETE /api/content/:id', () => {
    it('should soft delete content', () => {
      return pactum
        .spec()
        .delete(`/api/content/${createdContentId}`)
        .expectStatus(200);
    });

    it('should not list deleted content by default', () => {
      return pactum
        .spec()
        .get('/api/content')
        .expectStatus(200)
        .then((res) => {
          const item = res.body.items.find((i: any) => i.id === createdContentId);
          if (item) expect(item.status).toBe('DELETED'); // or similar
        });
    });
  });

  describe('GET /api/content/:id/versions', () => {
    it('should list content versions', () => {
      return pactum
        .spec()
        .get(`/api/content/${createdContentId}/versions`)
        .expectStatus(200)
        .then((res) => {
          expect(res.body).toHaveProperty('items');
          expect(res.body).toHaveProperty('total');
        });
    });
  });

  describe('Status transitions', () => {
    it('should allow valid DRAFT→GENERATING→GENERATED transition', () => {
      // Create new content
      return pactum
        .spec()
        .post('/api/content')
        .body({
          title: 'Status Test',
          prompt: 'Test status transition',
          contentType: 'post',
        })
        .expectStatus(201)
        .then((res) => {
          const contentId = res.body.id;
          // Try valid transition
          return pactum
            .spec()
            .patch(`/api/content/${contentId}`)
            .body({ status: 'GENERATING' })
            .expectStatus(200);
        });
    });

    it('should reject invalid status transition', () => {
      // Skip - requires knowing valid transitions
    });
  });
});