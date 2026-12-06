import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsInt,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class RegisterDeviceDto {
  @ApiProperty({
    description: 'Firebase FCM registration token',
    example: 'firebase-fcm-device-token',
  })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({
    example: 'web-device-123',
  })
  @IsString()
  @IsNotEmpty()
  deviceId: string;
}

export class RemoveDeviceDto {
  @ApiProperty({
    example: 'web-device-123',
  })
  @IsString()
  @IsNotEmpty()
  deviceId: string;
}

export class ListPushNotificationDto {
  @ApiPropertyOptional({
    example: 1,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;
}

export class ReadPushNotificationDto {
  @ApiProperty({
    example: '674adf23ab12345678901234',
  })
  @IsString()
  @IsNotEmpty()
  id: string;
}