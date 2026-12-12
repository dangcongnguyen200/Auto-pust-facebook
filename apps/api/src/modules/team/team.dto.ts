import { IsString, IsEnum } from 'class-validator';
export class InviteDto {
  @IsString()
  email!: string;
  @IsEnum(['ADMIN', 'EDITOR', 'VIEWER'])
  role!: 'ADMIN' | 'EDITOR' | 'VIEWER';
}
export class ChangeRoleDto {
  @IsEnum(['ADMIN', 'EDITOR', 'VIEWER'])
  role!: 'ADMIN' | 'EDITOR' | 'VIEWER';
}
export class MemberResponse {
  id!: string;
  email!: string;
  name!: string | null;
  role!: string;
  status!: string;
  joinedAt!: Date;
  invitedBy!: string | null;
}
