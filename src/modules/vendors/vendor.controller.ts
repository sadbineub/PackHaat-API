import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PaginationQuery } from '../../common/pagination.dto.js';
import { CurrentUser } from '../auth/auth-guards.js';
import { type AuthPrincipal } from '../auth/auth-service.js';
import { VendorApplicationId, VendorDraftDto } from './vendor.dto.js';
import { VendorApplications } from './vendor-applications.js';

@ApiTags('vendor applications')
@ApiBearerAuth()
@Controller('vendor-applications')
export class VendorController {
  constructor(private readonly applications: VendorApplications) {}

  @Get('me')
  @ApiOperation({ summary: 'List applications for the current user' })
  list(@CurrentUser() user: AuthPrincipal, @Query() query: PaginationQuery) {
    return this.applications.list(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Read an owned application' })
  detail(
    @CurrentUser() user: AuthPrincipal,
    @Param() route: VendorApplicationId,
  ) {
    return this.applications.detail(user.id, route.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a vendor application draft' })
  create(@CurrentUser() user: AuthPrincipal, @Body() body: VendorDraftDto) {
    return this.applications.create(user.id, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit an owned draft or requested correction' })
  edit(
    @CurrentUser() user: AuthPrincipal,
    @Param() route: VendorApplicationId,
    @Body() body: VendorDraftDto,
  ) {
    return this.applications.edit(user.id, route.id, body);
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  @ApiOperation({ summary: 'Withdraw an owned application' })
  withdraw(
    @CurrentUser() user: AuthPrincipal,
    @Param() route: VendorApplicationId,
  ) {
    return this.applications.withdraw(user.id, route.id);
  }
  @Post(':id/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Submit an owned application for review' })
  submit(
    @CurrentUser() user: AuthPrincipal,
    @Param() route: VendorApplicationId,
  ) {
    return this.applications.submit(user.id, route.id);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reopen an owned rejected application' })
  reopen(
    @CurrentUser() user: AuthPrincipal,
    @Param() route: VendorApplicationId,
  ) {
    return this.applications.reopen(user.id, route.id);
  }
}
