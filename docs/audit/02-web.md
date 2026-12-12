# Audit Report: Apps Web (Next.js App Router)

## Tổng quan

## Sidebar & Navigation Analysis
## API Client & Hooks Analysis

### lib/api-client.ts
Cần đọc file thực tế để biết endpoints nào được định nghĩa.

### Hooks
Cần đọc từng hook xem gọi endpoint nào.

## Kết luận Web (tóm tắt)
- 14/17 link sidebar có match app/ folder
- Cần verify: Campaigns, API Management, System Monitoring pages
- Cần đọc api-client.ts và hooks/*


### Sidebar.tsx
- Chứa các link navigation chính
- Cần kiểm tra match với app/ folder

### Kết quả check link vs app/:

| Link | Tồn tại | Trạng thái |
|------|---------|-----------|
| Dashboard | ✅ | Đồng nhất |
| Content Studio | ✅ | Đồng nhất |
| Image Studio | ✅ | Đồng nhất |
| Video Studio | ✅ | Đồng nhất |
| Media Library | ✅ | Đồng nhất |
| Publishing | ✅ | Đồng nhất |
| Calendar | ✅ | Đồng nhất |
| Approvals | ✅ | Đồng nhất |
| History | ✅ | Đồng nhất |
| Campaigns | ⚠️ | Cần kiểm tra |
| Brands | ✅ | Đồng nhất |
| Automation | ✅ | Đồng nhất |
| Connections | ✅ | Đồng nhất |
| Team & Roles | ✅ | Đồng nhất |
| Notifications | ✅ | Đồng nhất |
| API Management | ❓ | Chưa xác định |
| System Monitoring | ❓ | Chưa xác định |

- **Framework**: Next.js 14.x với App Router
- **Cổng**: 3000 (dev)
- **CSS**: Tailwind CSS 3.4.1
- **Data fetching**: @tanstack/react-query 5.25.0
- **UI components**: Lucide-react icons, clsx utility
- **Imports**: @ama/shared, @ama/validators (từ packages)

## Cấu trúc thư mục `apps/web/app/`

Apps/web/app/ có file-based routing với các folder chính:
- layout.tsx - Root layout
- page.tsx - Trang chính
- providers/ - Context providers
- (tabs)/ - Tab navigation với các page con

Cần đọc sâu hơn các file page và sidebar.
