import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { TeamService } from './team.service';
import { InviteDto, ChangeRoleDto } from './team.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles, CurrentUser } from '../auth/roles.decorator';

interface ReqUser {
  userId: string;
  organizationId: string;
  role: string;
}

@Controller('team')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  @Get()
  async getMembers(@CurrentUser() user: ReqUser) {
    return this.teamService.getMembers(user.organizationId);
  }

  @Get('members')
  async getMembersAlias(@CurrentUser() user: ReqUser) {
    return this.teamService.getMembers(user.organizationId);
  }

  @Post('invite')
  @Roles('OWNER', 'ADMIN')
  async inviteMember(@Body() dto: InviteDto, @CurrentUser() user: ReqUser) {
    return this.teamService.inviteMember(user.organizationId, dto, user.userId);
  }

  @Patch(':id/role')
  @Roles('OWNER', 'ADMIN')
  async changeRole(
    @Param('id') id: string,
    @Body() dto: ChangeRoleDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.teamService.changeRole(
      user.organizationId,
      id,
      dto.role,
      user.userId,
    );
  }

  @Patch('members/:id/role')
  @Roles('OWNER', 'ADMIN')
  async changeRoleAlias(
    @Param('id') id: string,
    @Body() dto: ChangeRoleDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.teamService.changeRole(
      user.organizationId,
      id,
      dto.role,
      user.userId,
    );
  }

  @Post('members/:id/suspend')
  @Roles('OWNER', 'ADMIN')
  async suspendMember(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.teamService.setStatus(user.organizationId, id, 'SUSPENDED');
  }

  @Post('members/:id/activate')
  @Roles('OWNER', 'ADMIN')
  async activateMember(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.teamService.setStatus(user.organizationId, id, 'ACTIVE');
  }

  @Delete(':id')
  @Roles('OWNER', 'ADMIN')
  async removeMember(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.teamService.removeMember(user.organizationId, id, user.userId);
  }

  @Delete('members/:id')
  @Roles('OWNER', 'ADMIN')
  async removeMemberAlias(
    @Param('id') id: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.teamService.removeMember(user.organizationId, id, user.userId);
  }
}
