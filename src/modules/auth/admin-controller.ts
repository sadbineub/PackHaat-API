import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { PaginationQuery } from '../../common/pagination.dto.js';
import { AdminService } from './admin-service.js';
import { Permissions, Roles } from './auth-guards.js';
import { RBAC } from './rbac-policy.js';

class IdDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  id!: string;
}

class StatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED'] })
  @IsIn(['ACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'SUSPENDED';
}

class RoleNameDto {
  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @Length(1, 100)
  @Matches(/\S/)
  name!: string;
}

class CreateRoleDto extends RoleNameDto {
  @ApiProperty({ pattern: '^[A-Z][A-Z0-9_]{1,63}$' })
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{1,63}$/)
  code!: string;
}

class AssignmentDto {
  @ApiProperty({ type: [String], maxItems: 50 })
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  ids!: string[];
}

@ApiTags('administration')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(private readonly service: AdminService) {}

  @Get('users')
  @Permissions(RBAC.usersView)
  users(@Query() query: PaginationQuery) {
    return this.service.users(query);
  }

  @Get('users/:id')
  @Permissions(RBAC.usersView)
  user(@Param() param: IdDto) {
    return this.service.user(param.id);
  }

  @Patch('users/:id/status')
  @Roles('SUPER_ADMIN')
  @Permissions(RBAC.usersSuspend)
  @HttpCode(204)
  async status(@Param() param: IdDto, @Body() body: StatusDto) {
    await this.service.status(param.id, body.status);
  }

  @Get('roles')
  @Permissions(RBAC.rolesView)
  roles(@Query() query: PaginationQuery) {
    return this.service.roles(query);
  }

  @Post('roles')
  @Roles('SUPER_ADMIN')
  @Permissions(RBAC.rolesManage)
  createRole(@Body() body: CreateRoleDto) {
    return this.service.createRole(body.code, body.name.trim());
  }

  @Patch('roles/:id')
  @Roles('SUPER_ADMIN')
  @Permissions(RBAC.rolesManage)
  @HttpCode(204)
  async updateRole(@Param() param: IdDto, @Body() body: RoleNameDto) {
    await this.service.renameRole(param.id, body.name.trim());
  }

  @Get('permissions')
  @Permissions(RBAC.permissionsView)
  permissions(@Query() query: PaginationQuery) {
    return this.service.permissions(query);
  }

  @Put('users/:id/roles')
  @Roles('SUPER_ADMIN')
  @Permissions(RBAC.rolesManage)
  @HttpCode(204)
  async assignRoles(@Param() param: IdDto, @Body() body: AssignmentDto) {
    await this.service.assignRoles(param.id, body.ids);
  }

  @Put('roles/:id/permissions')
  @Roles('SUPER_ADMIN')
  @Permissions(RBAC.permissionsManage)
  @HttpCode(204)
  async assignPermissions(@Param() param: IdDto, @Body() body: AssignmentDto) {
    await this.service.assignPermissions(param.id, body.ids);
  }
}
