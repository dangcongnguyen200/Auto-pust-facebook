import { z } from 'zod';

// Schema cho User
export const userSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(8, 'Mật khẩu phải ít nhất 8 ký tự'),
  role: z.enum(['OWNER', 'ADMIN', 'EDITOR', 'VIEWER']),
});

// Schema cho Organization
export const organizationSchema = z.object({
  name: z.string().min(2, 'Tên tổ chức phải ít nhất 2 ký tự'),
});

// Schema cho Brand
export const brandSchema = z.object({
  name: z.string().min(2, 'Tên thương hiệu phải ít nhất 2 ký tự'),
  voiceConfig: z
    .object({
      tone: z.string().optional(),
      language: z.string().optional(),
    })
    .optional(),
});

export type UserInput = z.infer<typeof userSchema>;
export type OrganizationInput = z.infer<typeof organizationSchema>;
export type BrandInput = z.infer<typeof brandSchema>;