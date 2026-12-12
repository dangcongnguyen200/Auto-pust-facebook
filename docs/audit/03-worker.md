# Audit Report: Apps Worker (BullMQ)

## Tổng quan

## Queues Analysis
## Producer/Consumer Balance

- 7 queues nhưng producer chỉ từ API
- Không có worker-produced jobs
- Rủi ro: nếu API down, không tạo job nổi

## Kết luận Worker

- ✅ 7 queues rõ ràng
- ✅ Mỗi worker có error handling
- ✅ Notification gửi cho user
- ⚠️ Publishing.publish worker chưa rõ
- ⚠️ Video.toImage chưa verify
- ⚠️ Default worker chỉ log thôi

## Gợi ý

- Kiểm tra publishing.publish consumer
- Verify video.toImage usage
- Xem default worker có nên xóa không

| Queue | Producer | Consumer | Balance |
|-------|----------|----------|---------|
| content.generate | API | Worker 2 | ✅ Cân bằng |
| image.generate | API | Worker 3 | ✅ Cân bằng |
| video.generate | API | Worker 4 | ✅ Cân bằng |
| video.fromImages | UI/API | Worker 4B | ⚠️ |
| video.toImage | UI/API | Worker 5 | ⚠️ |
| publishing.publish | ❓ Chưa rõ | ❓ Chưa rõ | ❓ |
| quality.check | Content gen xong | Worker | ✅ |

- **Framework**: BullMQ 5.5.0
- **Redis**: Cần cấu hình REDIS_URL hoặc REDIS_HOST+REDIS_PORT
- **Prisma Client**: Sử dụng trực tiếp để update status, create notifications
- **AI Provider**: Tương tác với @ama/ai-engine để resolve provider

## Queues (tóm tắt)

| Queue | Mô tả | Worker | Trạng thái |
|-------|-------|--------|-----------|
| content.generate | Tạo nội dung AI | Worker 2 | ✅ |
| image.generate | Tạo ảnh AI | Worker 3 | ✅ |
| video.generate | Render video | Worker 4 | ✅ |
| video.fromImages | Image-to-video | Worker 4B | ✅ |
| video.toImage | FFmpeg frame extraction | Worker 5 | ⚠️ |
| publishing.publish | Đăng bài tự động | ❓ | ❓ |
| quality.check | Check quality | Worker | ✅ |

## Worker 2: content.generate ( quan trọng )

- Xử lý tạo nội dung AI
- Tương tác với Prisma, @ama/ai-engine
- Có error handling, notification

Cần tiếp tục các section khác trong file sau.
