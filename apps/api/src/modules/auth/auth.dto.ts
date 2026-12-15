import {
  IsEmail,
  MinLength,
  IsString,
  IsOptional,
  Matches,
} from "class-validator";

/**
 * Yêu cầu độ phức tạp mật khẩu: ≥8 ký tự, có chữ HOA, chữ thường, số và ký tự đặc biệt.
 * Giữ trong export để unit test và FE có thể tái sử dụng cùng một nguồn.
 */
export const PASSWORD_COMPLEXITY_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/;

export const PASSWORD_COMPLEXITY_MESSAGE =
  "Mật khẩu phải có ít nhất 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt (@$!%*?&)";

export class RegisterDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8, { message: "Mật khẩu phải có ít nhất 8 ký tự" })
  @Matches(PASSWORD_COMPLEXITY_REGEX, { message: PASSWORD_COMPLEXITY_MESSAGE })
  password!: string;

  // Giữ tên `organizationName` — FE (useAuth.ts, register/page.tsx) đang gửi field này,
  // và ValidationPipe bật forbidNonWhitelisted nên đổi tên sẽ làm register trả 400.
  @IsString()
  @MinLength(2, { message: "Tên tổ chức phải có ít nhất 2 ký tự" })
  organizationName!: string;
}

export class LoginDto {
  @IsEmail()
  email!: string;

  // KHÔNG áp độ phức tạp ở đây: tài khoản cũ có mật khẩu yếu vẫn phải đăng nhập được.
  @IsString()
  @MinLength(1, { message: "Vui lòng nhập mật khẩu" })
  password!: string;
}

export class RefreshDto {
  // Optional: FE dùng httpOnly cookie, client cũ gửi body.
  @IsString()
  @IsOptional()
  refreshToken?: string;
}

export class LogoutDto {
  // Optional: có thể lấy từ httpOnly cookie thay vì body.
  @IsString()
  @IsOptional()
  refreshToken?: string;
}

export class MeDto {
  @IsString()
  id!: string;
  @IsEmail()
  email!: string;
  @IsString()
  role!: string;
}

export class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: "Mật khẩu phải có ít nhất 8 ký tự" })
  @Matches(PASSWORD_COMPLEXITY_REGEX, { message: PASSWORD_COMPLEXITY_MESSAGE })
  newPassword!: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  token!: string;

  @IsString()
  @MinLength(8, { message: "Mật khẩu phải có ít nhất 8 ký tự" })
  @Matches(PASSWORD_COMPLEXITY_REGEX, { message: PASSWORD_COMPLEXITY_MESSAGE })
  newPassword!: string;
}
