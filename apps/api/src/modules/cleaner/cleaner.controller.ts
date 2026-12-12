import { Controller, Get, Post, Body, Param, Delete, UseGuards } from '@nestjs/common';
import { CleanerService } from './cleaner.service';
import { CreateCheckDto, ApproveDto, RejectDto } from './cleaner.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
@Controller('cleaner')
@UseGuards(JwtAuthGuard)
export class CleanerController {
  constructor(private readonly cleanerService: CleanerService) {}
  @Get('checks')
  async findAll() {
    return this.cleanerService.findAll();
  }
  @Get('checks/:id')
  async findOne(@Param('id') id: string) {
    return this.cleanerService.findOne(id);
  }
  @Post('checks')
  async create(@Body() dto: CreateCheckDto) {
    return this.cleanerService.create(dto);
  }
  @Post('checks/:id/approve')
  async approve(@Param('id') id: string, @Body() dto: ApproveDto) {
    return this.cleanerService.approve(id, dto);
  }
  @Post('checks/:id/reject')
  async reject(@Param('id') id: string, @Body() dto: RejectDto) {
    return this.cleanerService.reject(id, dto);
  }
  @Delete('checks/:id')
  async remove(@Param('id') id: string) {
    return this.cleanerService.remove(id);
  }
}
