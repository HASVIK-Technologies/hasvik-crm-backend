import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsInt,
  IsMongoId,
  Min,
} from 'class-validator';

export class RegisterDeviceDto {
  @ApiProperty({
    description: 'Firebase FCM registration token',
    example: 'firebase-fcm-device-token',
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({
    description: 'Unique device identifier',
    example: 'web-device-123',
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  deviceId!: string;
}

export class RemoveDeviceDto {
  @ApiProperty({
    description: 'Unique device identifier',
    example: 'web-device-123',
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  deviceId!: string;
}

export class ListPushNotificationDto {
  @ApiPropertyOptional({
    description: 'Page number for pagination',
    example: 1,
    default: 1,
    minimum: 1,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;
}

export class ReadPushNotificationDto {
  @ApiProperty({
    description: 'Unique notification ID',
    example: '674adf23ab12345678901234',
    required: true,
  })
  @IsMongoId()
  @IsNotEmpty()
  id!: string;
}