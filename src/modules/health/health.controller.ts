import { Controller, Get, Header, HttpStatus } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { ApiException } from '../../common/api-errors.js';
import { RawResponse } from '../../common/api-response.js';
import { Public } from '../auth/auth-guards.js';

class LivenessResponse {
  @ApiProperty({ enum: ['ok'] })
  readonly status = 'ok';
}

@ApiTags('health')
@Controller('health')
@RawResponse()
@Public()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Check whether the API process can serve requests' })
  @ApiOkResponse({ type: LivenessResponse })
  live(): LivenessResponse {
    return { status: 'ok' };
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Check whether the API can query its database' })
  @ApiOkResponse({ type: LivenessResponse })
  @ApiServiceUnavailableResponse({ description: 'Database unavailable' })
  async ready(): Promise<LivenessResponse> {
    try {
      await this.prisma.checkConnection();
    } catch {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'DATABASE_UNAVAILABLE',
        'Database unavailable',
      );
    }
    return { status: 'ok' };
  }
}
