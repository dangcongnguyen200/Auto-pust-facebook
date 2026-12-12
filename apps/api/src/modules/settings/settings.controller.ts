import { Controller, Get, Patch, Body, UseGuards } from "@nestjs/common";
import { SettingsService } from "./settings.service";
import { UpdateGeneralDto, UpdateBrandDto, UpdateAiDto } from "./settings.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller("settings")
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get("general")
  async getGeneral(@CurrentUser() user: ReqUser) {
    return this.settingsService.getGeneral(user.organizationId);
  }

  @Patch("general")
  async updateGeneral(
    @Body() dto: UpdateGeneralDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.settingsService.updateGeneral(user.organizationId, dto);
  }

  @Get("brand")
  async getBrand(@CurrentUser() user: ReqUser) {
    return this.settingsService.getBrand(user.organizationId);
  }

  @Patch("brand")
  async updateBrand(@Body() dto: UpdateBrandDto, @CurrentUser() user: ReqUser) {
    return this.settingsService.updateBrand(user.organizationId, dto);
  }

  @Get("ai")
  async getAi() {
    return this.settingsService.getAi();
  }

  @Patch("ai")
  async updateAi(@Body() dto: UpdateAiDto, @CurrentUser() user: ReqUser) {
    return this.settingsService.updateAi(user.organizationId, dto);
  }
}
