import {
  IsUrl,
  IsOptional,
  IsString,
  Length,
  IsDateString,
  Matches,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ShortenUrlDto {
  @ApiProperty({ example: 'https://example.com/very/long/url' })
  @IsUrl({}, { message: 'originalUrl must be a valid URL' })
  originalUrl!: string;

  @ApiPropertyOptional({
    example: 'my-link',
    description: 'PRO only: custom short code (6-20 alphanumeric chars)',
  })
  @IsOptional()
  @IsString()
  @Length(6, 20)
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: 'customCode must contain only alphanumeric characters, - or _',
  })
  customCode?: string;

  @ApiPropertyOptional({
    example: '2026-12-31T23:59:59Z',
    description: 'Optional expiration date for the short URL',
  })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
