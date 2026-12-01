import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { IsString } from 'class-validator';
import { configureApp, createValidationPipe } from './configure-app';

class SpecDto {
  @IsString()
  name!: string;
}

const metadata = { type: 'body' as const, metatype: SpecDto };

describe('createValidationPipe', () => {
  it('rejects a property the DTO does not declare', async () => {
    const pipe = createValidationPipe();

    await expect(
      pipe.transform({ name: 'a', extra: 1 }, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts a body that matches the DTO', async () => {
    const pipe = createValidationPipe();

    const result = await pipe.transform({ name: 'a' }, metadata);

    expect(result).toBeInstanceOf(SpecDto);
    expect(result.name).toBe('a');
  });
});

describe('configureApp', () => {
  it('configureApp registers the validation pipe', () => {
    const useGlobalPipes = jest.fn();
    const app = { useGlobalPipes } as unknown as INestApplication;

    const result = configureApp(app);

    expect(useGlobalPipes).toHaveBeenCalledTimes(1);
    expect(useGlobalPipes.mock.calls[0][0]).toBeInstanceOf(ValidationPipe);
    expect(result).toBe(app);
  });
});
