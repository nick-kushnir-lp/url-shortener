import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiSecurity,
} from '@nestjs/swagger';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ApiKeyGuard } from '../common/guards/api-key.guard';
import { AuthRequest } from '../common/types/auth-request.interface';

@ApiTags('Users')
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new user and receive an API key' })
  @ApiCreatedResponse({ description: 'User created successfully' })
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Get('usage')
  @UseGuards(ApiKeyGuard)
  @ApiSecurity('x-api-key')
  @ApiOperation({ summary: 'Get current month URL usage' })
  @ApiForbiddenResponse({ description: 'Invalid API key' })
  getUsage(@Req() req: AuthRequest) {
    return this.userService.getUsage(req.user);
  }
}
