import { createConfigForNuxt } from '@nuxt/eslint-config'
import prettier from 'eslint-config-prettier/flat'

export default createConfigForNuxt().append(
  {
    ignores: [
      'src/test/**',
      'src/tests/**',
      'tests/**',
      '**/__tests__/**',
      '**/*.test.*',
      '**/*.spec.*',
      'src/functions/lib/**'
    ]
  },
  prettier,
  {
    linterOptions: { reportUnusedDisableDirectives: 'warn' },
    rules: {
      // Keep existing code lintable while surfacing rules introduced by the new preset.
      'nuxt/prefer-import-meta': 'warn',
      'vue/no-unused-vars': 'warn',
      'prefer-const': 'warn',
      'vue/multi-word-component-names': 'warn',
      'import/first': 'warn',
      'preserve-caught-error': 'warn',
      'no-unused-vars': 'warn',
      'import/no-duplicates': 'warn',
      'no-empty': 'warn'
    }
  },
  {
    files: ['**/*.{ts,tsx,mts,cts,vue}'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/consistent-type-imports': 'warn',
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/no-empty-object-type': 'warn'
    }
  },
  {
    files: ['src/functions/**/*.ts'],
    rules: { 'import/namespace': 'off' }
  }
)
