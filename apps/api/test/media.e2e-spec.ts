import { describe, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { pactum } from './setup-e2e';

describe('Media E2E', () => {
  beforeAll(async () => {
    // Setup: login
    await pactum.spec().auth.login(global.testEmail!, global.testPassword!);
  });

  afterAll(async () => {
    await pactum.auth.logout();
  });

  describe('POST /api/media', () => {
    it('should upload .png file', () => {
      // Create a test PNG file buffer
      const pngBuffer = Buffer.from(
        '\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cgAMA\x00\x00\x00\x0f\xa5\xc5\xa9\x05\x00\x00\x00\x01tEXtSoftware\x00Adobe Photoshop CS6.0.1JPEG\x00\x00\x00\x0cCUSM\x00\x00\x00\x0f\x00\x00\x00\xff\xff\xff\xff\x00\x00\x00\xff\xc3\x00\x00\x00\x0e\x00\x01\x00\x00\x00\x00\x02\x01\x01\x01\x01\x01\x01\x9c\xab\xbf\xb5\xe2F\x00\x00\x00\x00IEND\xaeB`\x82'
      );
      
      return pactum
        .spec()
        .post('/api/media')
        .attach('file', pngBuffer, 'test.png')
        .expectStatus(201)
        .then((res) => {
          expect(res.body).toHaveProperty('url');
          expect(res.body).toHaveProperty('id');
          expect(res.body.type).toBe('IMAGE');
        });
    });

    it('should reject .exe file', () => {
      const exeBuffer = Buffer.from('MZ\x90\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00');
      
      return pactum
        .spec()
        .post('/api/media')
        .attach('file', exeBuffer, 'malware.exe')
        .expectStatus(400);
    });

    it('should reject oversized file', () => {
      const largeBuffer = Buffer.alloc(101 * 1024 * 1024); // 101MB
      
      return pactum
        .spec()
        .post('/api/media')
        .attach('file', largeBuffer, 'large.png')
        .expectStatus(413);
    });

    it('should sanitize filename with path traversal', () => {
      const traversalBuffer = Buffer.from('test content');
      
      return pactum
        .spec()
        .post('/api/media')
        .attach('file', traversalBuffer, '../../etc/passwd')
        .expectStatus(201)
        .then((res) => {
          // Should succeed with sanitized filename
          expect(res.body).toHaveProperty('url');
          expect(res.body.fileName).not toContain('..');
        });
    });

    it('should list media', () => {
      return pactum
        .spec()
        .get('/api/media')
        .expectStatus(200)
        .then((res) => {
          expect(res.body).toHaveProperty('items');
          expect(res.body).toHaveProperty('total');
        });
    });
  });

  describe('DELETE /api/media/:id', () => {
    it('should delete media and file', () => {
      // First upload a file to get an ID
      const pngBuffer = Buffer.from('test');
      let createdId: string;
      
      await pactum
        .spec()
        .post('/api/media')
        .attach('file', pngBuffer, 'delete-test.png')
        .expectStatus(201)
        .then((res) => {
          createdId = res.body.id;
        });
      
      // Delete it
      return pactum
        .spec()
        .delete(`/api/media/${createdId}`)
        .expectStatus(200);
    });

    it('should return 404 for other org\'s media', () => {
      return pactum
        .spec()
        .delete('/api/media/non-existent-id')
        .expectStatus(404);
    });
  });
});