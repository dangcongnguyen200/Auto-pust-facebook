import { IsEmail, MinLength, IsString } from 'class-validator';
export class RegisterDto {
  @IsEmail()
  email!: string;
  @MinLength(8)
  password!: string;
  @IsString()
  organizationName!: string;
}
export class LoginDto {
  @IsEmail()
  email!: string;
  @IsString()
  password!: string;
}
export class RefreshDto {
  @IsString()
  refreshToken!: string;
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
  @MinLength(8)
  newPassword!: string;
}
export class ForgotPasswordDto {
  @IsEmail()
  email!: string;
}
export class ResetPasswordDto {
  @IsString()
  token!: string;
  @MinLength(8)
  newPassword!: string;
}
