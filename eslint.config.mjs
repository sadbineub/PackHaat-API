import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [
  {
    ignores: [
      'dist/**',
      'coverage/**',
      '.npm-cache/**',
      'src/generated/prisma/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
];
