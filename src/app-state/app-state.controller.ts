import { Body, Controller, Get, Put } from '@nestjs/common';
import { CurrentUserId } from '../common/session.decorators';
import { AppStateService } from './app-state.service';
import {
  type AppStateResponseDto,
  toAppStateResponse,
} from './dto/app-state-response.dto';
import { SaveAppStateDto } from './dto/save-app-state.dto';

@Controller('app-state')
export class AppStateController {
  constructor(private readonly appStateService: AppStateService) {}

  @Get()
  async load(@CurrentUserId() userId: number): Promise<AppStateResponseDto> {
    return toAppStateResponse(await this.appStateService.load(userId));
  }

  @Put()
  async save(
    @CurrentUserId() userId: number,
    @Body() body: SaveAppStateDto,
  ): Promise<AppStateResponseDto> {
    return toAppStateResponse(await this.appStateService.save(userId, body));
  }
}
