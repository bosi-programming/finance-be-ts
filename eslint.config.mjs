// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const LOGGER = { name: '@nestjs/common', importNames: ['Logger'] };

const HTTP_EXCEPTIONS = [
  'HttpException',
  'BadRequestException',
  'UnauthorizedException',
  'NotFoundException',
  'ForbiddenException',
  'NotAcceptableException',
  'RequestTimeoutException',
  'ConflictException',
  'GoneException',
  'PayloadTooLargeException',
  'UnsupportedMediaTypeException',
  'UnprocessableEntityException',
  'InternalServerErrorException',
  'NotImplementedException',
  'HttpVersionNotSupportedException',
  'BadGatewayException',
  'ServiceUnavailableException',
  'GatewayTimeoutException',
  'ImATeapotException',
  'MethodNotAllowedException',
  'MisdirectedException',
  'PreconditionFailedException',
];

const SERVICE_TRANSPORT_IMPORTS = {
  name: '@nestjs/common',
  importNames: [
    'Logger',
    ...HTTP_EXCEPTIONS,
    'Req',
    'Res',
    'Request',
    'Response',
  ],
  message:
    'AR-DEP-02: services must not know HTTP, and AR-ERR-02: only src/common/ and src/main.ts may log.',
};

const FORWARD_REF = {
  selector: "CallExpression[callee.name='forwardRef']",
  message: 'AR-DEP-04: fix the cycle instead of using forwardRef.',
};

const TOO_MANY_PARAMS = {
  selector:
    ":matches(:function, TSEmptyBodyFunctionExpression, TSDeclareFunction)[params.length>3]:not(MethodDefinition[kind='constructor'] > FunctionExpression)",
  message:
    'AR-PAT-10: at most 3 parameters; constructors are exempt because they take DI.',
};

const NEW_PROVIDER = {
  selector: 'NewExpression[callee.name=/(Service|Repository|Guard)$/]',
  message: 'AR-PAT-03: let the Nest container create providers.',
};

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs', 'dist/**', 'coverage/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'max-lines-per-function': ['error', { max: 30 }],
      'max-lines': ['error', { max: 200 }],
      complexity: ['error', 8],
      'max-depth': ['error', 3],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-syntax': [
        'error',
        FORWARD_REF,
        NEW_PROVIDER,
        TOO_MANY_PARAMS,
      ],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/common/**', 'src/main.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              ...LOGGER,
              message:
                'AR-ERR-02: only src/common/ and src/main.ts may use the Logger.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.service.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            SERVICE_TRANSPORT_IMPORTS,
            {
              name: 'express',
              message: 'AR-DEP-02: services must not import express.',
            },
          ],
          patterns: [
            {
              group: ['express/*'],
              message: 'AR-DEP-02: services must not import express.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.spec.ts', 'test/**/*.ts'],
    rules: {
      'max-lines-per-function': 'off',
      'max-lines': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      'no-restricted-syntax': ['error', FORWARD_REF, TOO_MANY_PARAMS],
    },
  },
);
