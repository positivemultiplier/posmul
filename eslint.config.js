const js = require('@eslint/js');
const ts = require('@typescript-eslint/eslint-plugin');
const tsParser = require('@typescript-eslint/parser');

// housing-pro 패키지에는 eslint-plugin-react-hooks / @next/eslint-plugin-next가 없으므로
// CI(--frozen-lockfile) 환경에서도 eslint-disable 주석이 오류를 유발하지 않도록 인라인 호환 객체를 제공합니다.
const reactHooksCompatPlugin = {
  rules: {
    'exhaustive-deps': { meta: { type: 'suggestion', schema: [] }, create: () => ({}) },
    'rules-of-hooks': { meta: { type: 'problem', schema: [] }, create: () => ({}) },
  },
};

const nextCompatPlugin = {
  rules: {
    'no-img-element': { meta: { type: 'suggestion', schema: [] }, create: () => ({}) },
  },
};

module.exports = [
  {
    files: ['**/*.ts', '**/*.tsx'],
    ignores: [
      'node_modules/**',
      'dist/**',
      '.next/**',
      'coverage/**',
      '.turbo/**',
      'out/**',
      'supabase/**',
      '**/*.d.ts',
      'apps/posmul-web/**',
    ],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
      globals: {
        console: 'readonly',
        global: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        module: 'readonly',
        require: 'readonly',
        exports: 'readonly',
      },
    },
    plugins: {
      '@typescript-eslint': ts,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...ts.configs.recommended.rules,
      // TypeScript 환경에서는 tsc --noEmit이 DOM/Browser/Node 심볼을 정확히 검증하므로 no-undef 비활성화
      'no-undef': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Housing-Pro 전용 설정: 기존 레거시 호환(warn) + God File(500줄) 경고
  {
    files: ['apps/housing-pro/**/*.ts', 'apps/housing-pro/**/*.tsx'],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      '@typescript-eslint': ts,
      'react-hooks': reactHooksCompatPlugin,
      '@next/next': nextCompatPlugin,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-useless-escape': 'warn',
      'max-lines': [
        'warn',
        { max: 500, skipBlankLines: true, skipComments: true },
      ],
    },
  },
  // Housing-Pro Clean Architecture 가드레일: UI 컴포넌트에서 supabaseAdmin 직접 import 차단
  {
    files: [
      'apps/housing-pro/src/components/**/*.ts',
      'apps/housing-pro/src/components/**/*.tsx',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/lib/supabase/admin', '**/lib/supabase/admin*'],
              message:
                'Housing-Pro Clean Architecture 위반: UI 컴포넌트는 supabaseAdmin을 직접 import할 수 없습니다. Server Action(src/app/actions/)을 경유하세요.',
            },
          ],
        },
      ],
    },
  },
  // Game-SLG 전용 설정: DDD Clean Architecture + 500줄 제한
  {
    files: ['apps/game-slg/**/*.ts', 'apps/game-slg/**/*.tsx'],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      '@typescript-eslint': ts,
      'react-hooks': reactHooksCompatPlugin,
      '@next/next': nextCompatPlugin,
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'max-lines': [
        'warn',
        { max: 500, skipBlankLines: true, skipComments: true },
      ],
    },
  },
  // Game-SLG DDD 순수성 가드레일: Domain 계층은 외부 프레임워크/인프라/UI import 금지
  {
    files: ['apps/game-slg/src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-*',
                'next',
                'next/*',
                '@supabase/*',
                '@/infrastructure/*',
                '@/application/*',
                '@/presentation/*',
                '@/app/*',
              ],
              message:
                'Game-SLG DDD 위반: Domain 계층(src/domain)은 순수 TypeScript만 허용됩니다. 외부 프레임워크/DB/상위 계층을 import할 수 없습니다.',
            },
          ],
        },
      ],
    },
  },
  // Game-SLG Presentation 가드레일: UI에서 supabaseAdmin 직접 import 차단
  {
    files: [
      'apps/game-slg/src/presentation/**/*.ts',
      'apps/game-slg/src/presentation/**/*.tsx',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/infrastructure/supabase/admin', '**/supabase/admin*'],
              message:
                'Game-SLG Clean Architecture 위반: Presentation 계층은 supabaseAdmin을 직접 import할 수 없습니다. Server Action을 경유하세요.',
            },
          ],
        },
      ],
    },
  },
];
