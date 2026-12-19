const expoConfig = require('eslint-config-expo/flat');
const base = Array.isArray(expoConfig) ? expoConfig : [expoConfig];

module.exports = [
  ...base,
  {
    files: ['src/core/**/*.{ts,tsx}', 'src/data/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: ['react', 'react-native', 'expo-*', 'src/db'],
      }],
    },
  },
  {
    files: ['app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: ['src/db/sqlite', 'expo-sqlite'],
      }],
    },
  },
];
