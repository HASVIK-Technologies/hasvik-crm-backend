import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Query,
  Header,
  BadRequestException,
  Body,
  Req,
  UseGuards,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';

import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

import {
  RegisterDeviceDto,
  RemoveDeviceDto,
  ListPushNotificationDto,
  ReadPushNotificationDto,
} from './dto/push.dto';

@ApiTags('Push Notifications')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class PushController {
  private readonly logger = new Logger(PushController.name);

  constructor(
    private readonly config: ConfigService,
  ) {}

  private async call(
    req: any,
    path: string,
    body: Record<string, unknown> = {},
  ) {
    // Check whether push notifications are enabled
    const pushEnabled =
      String(this.config.get('CB_PUSH')).toLowerCase() === 'true';

    if (pushEnabled) {
      throw new ServiceUnavailableException('Push disabled');
    }

    const url = this.config.get<string>(
      'NOTIFICATION_SERVICE_URL',
    );

    const token = this.config.get<string>(
      'NOTIFICATION_SERVICE_TOKEN',
    );

    if (!url || !token) {
      throw new ServiceUnavailableException(
        'Notification service unavailable',
      );
    }

    try {
      const response = await axios.post(
        `${url.replace(/\/$/, '')}/internal/v1/push/${path}`,
        {
          ...body,
          tenantId: req.user.tenantId,
          userId: req.user.userId,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        },
      );

      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        this.logger.error(
          `Push API failed: ${path}, Status: ${
            error.response?.status ?? 'NO_RESPONSE'
          }, Code: ${error.code ?? 'UNKNOWN'}`,
        );
      } else {
        this.logger.error(`Push API failed: ${path}`);
      }

      throw new ServiceUnavailableException(
        'Notification service unavailable',
      );
    }
  }

  @Post('devices')
  @ApiOperation({ summary: 'Register push notification device' })
  register(
    @Req() req: any,
    @Body() body: RegisterDeviceDto,
  ) {
    return this.call(req, 'register', {
      token: body.token,
      deviceId: body.deviceId,
    });
  }

  @Post('devices/remove')
  @ApiOperation({ summary: 'Remove registered device' })
  remove(
    @Req() req: any,
    @Body() body: RemoveDeviceDto,
  ) {
    return this.call(req, 'remove', {
      deviceId: body.deviceId,
    });
  }

  @Get('list')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List push notifications' })
  listQuery(@Req() req: any, @Query() query: ListPushNotificationDto) {
    return this.call(req, 'list', { page: query.page });
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  readAll(@Req() req: any) {
    return this.call(req, 'read', {});
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read (legacy)' })
  readAllLegacy(@Req() req: any) {
    return this.readAll(req);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark one notification as read' })
  readOne(@Req() req: any, @Param('id') id: string) {
    if (!/^[a-fA-F0-9]{24}$/.test(id)) {
      throw new BadRequestException('Invalid notification ID');
    }
    return this.call(req, 'read', { id });
  }

  @Post('list')
  @ApiOperation({ summary: 'List push notifications' })
  list(
    @Req() req: any,
    @Body() body: ListPushNotificationDto,
  ) {
    return this.call(req, 'list', {
      page: body.page,
    });
  }

  @Post('read')
  @ApiOperation({ summary: 'Mark notification as read' })
  read(
    @Req() req: any,
    @Body() body: ReadPushNotificationDto,
  ) {
    return this.call(req, 'read', {
      id: body.id,
    });
  }
}