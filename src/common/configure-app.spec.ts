import {
  BadRequestException,
  INestApplication,
  PipeTransform,
  ValidationPipe,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsString, ValidateNested } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import {
  configureApp,
  createCorsOptions,
  createValidationPipe,
} from './configure-app';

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

    const result = (await pipe.transform({ name: 'a' }, metadata)) as SpecDto;

    expect(result).toBeInstanceOf(SpecDto);
    expect(result.name).toBe('a');
  });
});

describe('createCorsOptions', () => {
  it('createCorsOptions allows only the given origin, GET POST PUT and the authorization and content-type headers', () => {
    expect(createCorsOptions('https://finance.example.com')).toEqual({
      origin: ['https://finance.example.com'],
      methods: ['GET', 'POST', 'PUT'],
      allowedHeaders: ['authorization', 'content-type'],
    });
  });
});

function fakeApp(origin: string) {
  const configGet = jest.fn((key: string) =>
    key === 'CORS_ORIGIN' ? origin : undefined,
  );
  const get = jest.fn(() => ({ get: configGet }));
  const useGlobalPipes = jest.fn<void, PipeTransform[]>();
  const enableCors = jest.fn();
  const app = {
    get,
    useGlobalPipes,
    enableCors,
  } as unknown as INestApplication;
  return { app, get, configGet, useGlobalPipes, enableCors };
}

describe('configureApp', () => {
  it('configureApp registers the validation pipe', () => {
    const { app, useGlobalPipes } = fakeApp('https://finance.example.com');

    const result = configureApp(app);

    expect(useGlobalPipes).toHaveBeenCalledTimes(1);
    expect(useGlobalPipes.mock.calls[0][0]).toBeInstanceOf(ValidationPipe);
    expect(result).toBe(app);
  });

  it('configureApp enables CORS for the CORS_ORIGIN from ConfigService', () => {
    const { app, get, configGet, enableCors } = fakeApp(
      'https://finance.example.com',
    );

    configureApp(app);

    expect(get).toHaveBeenCalledWith(ConfigService);
    expect(configGet.mock.calls[0][0]).toBe('CORS_ORIGIN');
    expect(enableCors).toHaveBeenCalledTimes(1);
    expect(enableCors).toHaveBeenCalledWith({
      origin: ['https://finance.example.com'],
      methods: ['GET', 'POST', 'PUT'],
      allowedHeaders: ['authorization', 'content-type'],
    });
  });
});
