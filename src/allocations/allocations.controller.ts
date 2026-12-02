import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AllocationsService } from './allocations.service';
import { AllocateDto } from './dto/allocate.dto';
import { type AllocationResponseDto } from './dto/allocation-response.dto';

@Controller('allocations')
export class AllocationsController {
  constructor(private readonly allocationsService: AllocationsService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  allocate(@Body() body: AllocateDto): AllocationResponseDto {
    return this.allocationsService.allocate(body);
  }
}
