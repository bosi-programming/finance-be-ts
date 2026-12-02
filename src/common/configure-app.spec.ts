import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsString, ValidateNested } from 'class-validator';
import { configureApp, createValidationPipe } from './configure-app';

class SpecDto {
  @IsString()
  name!: string;
}

class NestedSpecDto {
  @ValidateNested({ each: true })
  @Type(() => SpecDto)
  items!: SpecDto[];
}

const metadata = { type: 'body' as const, metatype: SpecDto };
const nestedMetadata = { type: 'body' as const, metatype: NestedSpecDto };

function deeplyNested(depth: number): object {
  const raw = `{"items":${'['.repeat(depth)}${']'.repeat(depth)}}`;
  return JSON.parse(raw) as object;
}

describe('createValidationPipe', () => {
  it('rejects a property the DTO does not declare', async () => {
    const pipe = createValidationPipe();

    await expect(
      pipe.transform({ name: 'a', extra: 1 }, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([1000, 49000])(
    'rejects a body nested %i arrays deep with a bad request',
    async (depth) => {
      const pipe = createValidationPipe();

      await expect(
        pipe.transform(deeplyNested(depth), nestedMetadata),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );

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
