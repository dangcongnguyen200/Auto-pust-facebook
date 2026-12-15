import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
const prisma = new PrismaClient();
async function main() {
  console.log('🌱 Starting seed...');
  // Tạo Organization demo (upsert)
  const org = await prisma.organization.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'AMA Demo Organization',
    },
  });
  console.log('✅ Organization:', org.name);
  // Tạo User demo (upsert theo email)
  const pwHash = await bcrypt.hash('Admin@123', 10);
  const user = await prisma.user.upsert({
    where: { email: 'admin@ama.local' },
    // Reseed cũng kích hoạt lại admin seed (tránh kẹt PENDING -> login 403).
    update: { status: 'ACTIVE' },
    create: {
      email: 'admin@ama.local',
      passwordHash: pwHash,
      role: 'OWNER',
      organizationId: org.id,
      // User.status mặc định PENDING; seed admin phải ACTIVE mới đăng nhập được.
      status: 'ACTIVE',
      approvedAt: new Date(),
    },
  });
  console.log('✅ User:', user.email);
  // Tạo Brand demo (upsert theo id)
  const brand = await prisma.brand.upsert({
    where: { id: '00000000-0000-0000-0000-000000000002' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000002',
      organizationId: org.id,
      name: 'AMA Demo Brand',
      voiceConfig: { tone: 'friendly', language: 'vi' },
    },
  });
  console.log('✅ Brand:', brand.name);
  // Tạo Membership (upsert theo unique userId + organizationId)
  await prisma.membership.upsert({
    where: {
      userId_organizationId: {
        userId: user.id,
        organizationId: org.id,
      },
    },
    update: {},
    create: {
      userId: user.id,
      organizationId: org.id,
      role: 'OWNER',
      status: 'ACTIVE',
    },
  });
  console.log('✅ Membership created');
  console.log('🎉 Seed completed!');
}
main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
