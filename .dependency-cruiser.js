const ROOT_FILES = '^src/(main|app\\.module|instrument)\\.ts$';
const SPEC = '\\.spec\\.ts$';
const PRISMA = '(^|/)@prisma/(client|adapter-pg)(/|$)';
const SENTRY = '(^|/)@sentry/nestjs(/|$)';

module.exports = {
  forbidden: [
    {
      name: 'ar-bnd-01',
      comment:
        'AR-BND-01: code must live in a feature module or in src/common/, src/database/, src/main.ts, src/app.module.ts or src/instrument.ts.',
      severity: 'error',
      from: { path: '^src/[^/]+$', pathNot: [ROOT_FILES, SPEC] },
      to: {},
    },
    {
      name: 'ar-bnd-01-orphan',
      comment:
        'AR-BND-01: a file with no imports must also live in a feature module or a shared folder.',
      severity: 'error',
      from: { orphan: true, path: '^src/[^/]+$', pathNot: [ROOT_FILES, SPEC] },
      to: {},
    },
    {
      name: 'ar-dep-01',
      comment:
        'AR-DEP-01: controllers and tools must not import repositories, src/database/ or @prisma/client.',
      severity: 'error',
      from: { path: '\\.(controller|tools)\\.ts$' },
      to: {
        path: [
          '\\.(pg-)?repository\\.ts$',
          '^src/database/',
          '(^|/)@prisma/client(/|$)',
        ],
      },
    },
    {
      name: 'ar-dep-03',
      comment:
        'AR-DEP-03: repositories must not import services, controllers or tools.',
      severity: 'error',
      from: { path: '\\.(pg-)?repository\\.ts$' },
      to: {
        path: '\\.(service|controller|tools)\\.ts$',
        pathNot: '^src/database/',
      },
    },
    {
      name: 'ar-dep-04',
      comment: 'AR-DEP-04: the import graph must have no cycles.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'ar-dep-05',
      comment:
        'AR-DEP-05: only *.pg-repository.ts and src/database/ may import @prisma/client.',
      severity: 'error',
      from: {
        path: '^src/',
        pathNot: ['\\.pg-repository(\\.spec)?\\.ts$', '^src/database/'],
      },
      to: { path: PRISMA },
    },
    {
      name: 'ar-dep-06',
      comment:
        'AR-DEP-06: src/budgets/allocation/ must import nothing outside itself.',
      severity: 'error',
      from: { path: '^src/budgets/allocation/', pathNot: SPEC },
      to: { pathNot: '^src/budgets/allocation/' },
    },
    {
      name: 'ar-dep-07',
      comment:
        'AR-DEP-07: only src/instrument.ts, src/main.ts and src/common/ may import @sentry/nestjs.',
      severity: 'error',
      from: {
        path: '^src/',
        pathNot: ['^src/(instrument|main)(\\.spec)?\\.ts$', '^src/common/'],
      },
      to: { path: SENTRY },
    },
    {
      name: 'ar-api-01',
      comment:
        'AR-API-01: a module may import from another module only its <module>.module.ts or <module>.service.ts.',
      severity: 'error',
      from: { path: '^src/([^/]+)/', pathNot: SPEC },
      to: {
        path: '^src/[^/]+/',
        pathNot: [
          '^src/$1/',
          '^src/([^/]+)/\\1\\.(module|service)\\.ts$',
          '^src/(common|database)/',
          '^src/budgets/allocation/',
        ],
      },
    },
    {
      name: 'ar-api-01-spec',
      comment:
        "AR-API-01: a *.spec.ts file may also import another module's <module>.entity.ts and <module>.errors.ts, to fake its service.",
      severity: 'error',
      from: { path: '^src/([^/]+)/.*\\.spec\\.ts$' },
      to: {
        path: '^src/[^/]+/',
        pathNot: [
          '^src/$1/',
          '^src/([^/]+)/\\1\\.(module|service|entity|errors)\\.ts$',
          '^src/(common|database)/',
          '^src/budgets/allocation/',
        ],
      },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
  },
};
