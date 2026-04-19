import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiSecurity,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { Response } from 'express';
import { UrlService } from './url.service';
import { ShortenUrlDto } from './dto/shorten-url.dto';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { AuthRequest } from '../common/types/auth-request.interface';

@ApiTags('URLs')
@Controller()
export class UrlController {
  constructor(private readonly urlService: UrlService) {}

  @Post('url/shorten')
  @UseGuards(ApiKeyGuard)
  @ApiSecurity('x-api-key')
  @ApiOperation({ summary: 'Shorten a URL' })
  @ApiCreatedResponse({ description: 'URL shortened successfully' })
  @ApiForbiddenResponse({ description: 'Quota exceeded or invalid API key' })
  shorten(@Body() dto: ShortenUrlDto, @Req() req: AuthRequest) {
    return this.urlService.shorten(dto, req.user);
  }

  @Get('url/:shortCode/stats')
  @UseGuards(ApiKeyGuard)
  @ApiSecurity('x-api-key')
  @ApiOperation({ summary: 'Get click stats for a URL (PRO only)' })
  @ApiNotFoundResponse({ description: 'Short URL not found' })
  @ApiForbiddenResponse({ description: 'PRO plan required or not your URL' })
  getStats(@Param('shortCode') shortCode: string, @Req() req: AuthRequest) {
    return this.urlService.getStats(shortCode, req.user);
  }

  @Get(':shortCode')
  @ApiOperation({ summary: 'Redirect to original URL' })
  @ApiNotFoundResponse({ description: 'Short URL not found' })
  async redirect(
    @Param('shortCode') shortCode: string,
    @Req() req: AuthRequest,
    @Res() res: Response,
  ): Promise<void> {
    const url = await this.urlService.findByCode(shortCode);

    const ip = (req.headers['x-forwarded-for'] as string) ?? req.ip ?? null;
    const userAgent = req.headers['user-agent'] ?? null;

    this.urlService.trackClick(url.id, ip, userAgent);

    res.redirect(302, url.originalUrl);
  }
}
