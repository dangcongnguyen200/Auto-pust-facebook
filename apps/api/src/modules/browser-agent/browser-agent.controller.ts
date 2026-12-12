import {
  Controller,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { BrowserAgentService } from './browser-agent.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';

interface ReqUser {
  userId: string;
  organizationId: string;
}

@Controller('browser-agent')
@UseGuards(JwtAuthGuard)
export class BrowserAgentController {
  constructor(private readonly service: BrowserAgentService) {}

  @Post('analyze')
  @ApiOperation({ summary: 'Analyze website structure' })
  @ApiResponse({ status: 200, description: 'Analysis result' })
  @HttpCode(HttpStatus.OK)
  async analyzeWebsite(
    @Body() body: { url: string; userSession?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.analyzeWebsite(body.url, body.userSession);
  }

  @Post('form-fields')
  @ApiOperation({ summary: 'Analyze form fields' })
  @ApiResponse({ status: 200, description: 'Form fields analysis' })
  @HttpCode(HttpStatus.OK)
  async analyzeFormFields(
    @Body() body: { url: string; userSession?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.analyzeFormFields(body.url, body.userSession);
  }

  @Post('read-filled-form')
  @ApiOperation({ summary: 'Read filled form data' })
  @ApiResponse({ status: 200, description: 'Filled form data' })
  @HttpCode(HttpStatus.OK)
  async readFilledForm(
    @Body() body: { url: string; userSession?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.readFilledForm(body.url, body.userSession);
  }

  @Post('extract-listing')
  @ApiOperation({ summary: 'Extract rental listing data' })
  @ApiResponse({ status: 200, description: 'Extracted listing data' })
  @HttpCode(HttpStatus.OK)
  async extractListing(
    @Body() body: { filledData: any },
    @CurrentUser() user: ReqUser,
  ) {
    return this.service.extractRentalListingData(body.filledData);
  }
}