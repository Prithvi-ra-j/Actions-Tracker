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
  {
    files: ['app/**/*.tsx', 'src/ui/**/*.tsx'],
    ignores: ['src/ui/AppText.tsx', 'src/ui/AppTextInput.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "ImportDeclaration[source.value='react-native'] > ImportSpecifier[imported.name=/^(Text|TextInput)$/]",
          message: 'Use AppText or AppTextInput so this surface uses the shared type scale.',
        },
        {
          selector: 'Property[key.name=/^(fontFamily|fontSize|lineHeight|letterSpacing)$/]',
          message: 'Choose an AppText variant or a named typography token.',
        },
        {
          selector: 'JSXAttribute[name.name=/^(allowFontScaling|maxFontSizeMultiplier|adjustsFontSizeToFit)$/]',
          message: 'Let user text scale and adapt the layout when needed.',
        },
      ],
    },
  },
];
