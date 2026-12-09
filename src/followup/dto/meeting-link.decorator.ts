import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export const MEETING_LINK_MAX_LENGTH = 2048;

/**
 * Optional link for joining a meeting follow-up (Google Meet, Zoom, Teams...).
 * An empty string is allowed so the link can be removed with a PATCH.
 */
export function MeetingLink() {
  return applyDecorators(
    ApiPropertyOptional({
      example: 'https://meet.google.com/abc-defg-hij',
      description:
        'Link to join the meeting (http or https). Send an empty string on update to remove it.',
      maxLength: MEETING_LINK_MAX_LENGTH,
    }),
    IsOptional(),
    Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    IsString(),
    MaxLength(MEETING_LINK_MAX_LENGTH),
    Matches(/^(https?:\/\/\S+)?$/i, {
      message: 'meetingLink must be an http or https link',
    }),
  );
}
