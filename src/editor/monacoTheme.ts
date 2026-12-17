interface MonacoThemeDefinition {
  base: 'vs' | 'vs-dark'
  inherit: boolean
  rules: { token: string; foreground: string }[]
  colors: Record<string, string>
}

export const testGeneratorMonacoTheme: MonacoThemeDefinition = {
  base: 'vs-dark',
  inherit: false,
  rules: [
    { token: '', foreground: 'E2E8F0' },
    { token: 'comment', foreground: '7D8FA3' },
    { token: 'keyword', foreground: '60A5FA' },
    { token: 'string', foreground: '34D399' },
    { token: 'number', foreground: 'FBBF24' },
    { token: 'type', foreground: '38BDF8' },
    { token: 'identifier', foreground: 'E2E8F0' },
    { token: 'invalid', foreground: 'F87171' },
  ],
  colors: {
    'editor.background': '#0F151E',
    'editor.foreground': '#E2E8F0',
    'editorLineNumber.foreground': '#64748B',
    'editorLineNumber.activeForeground': '#E2E8F0',
    'editorCursor.foreground': '#60A5FA',
    'editor.selectionBackground': '#2563EB55',
    'editor.inactiveSelectionBackground': '#1E293B',
    'editor.lineHighlightBackground': '#172130',
    'editorIndentGuide.background1': '#243044',
    'editorIndentGuide.activeBackground1': '#3B82F6',
    'editorError.foreground': '#F87171',
    'editorWarning.foreground': '#FBBF24',
    'editorInfo.foreground': '#60A5FA',
  },
}

export const testGeneratorMonacoLightTheme: MonacoThemeDefinition = {
  base: 'vs',
  inherit: false,
  rules: [
    { token: '', foreground: '0F172A' },
    { token: 'comment', foreground: '64748B' },
    { token: 'keyword', foreground: '1D4ED8' },
    { token: 'string', foreground: '047857' },
    { token: 'number', foreground: 'B45309' },
    { token: 'type', foreground: '0369A1' },
    { token: 'identifier', foreground: '0F172A' },
    { token: 'invalid', foreground: 'DC2626' },
  ],
  colors: {
    'editor.background': '#F8FAFC',
    'editor.foreground': '#0F172A',
    'editorLineNumber.foreground': '#64748B',
    'editorLineNumber.activeForeground': '#0F172A',
    'editorCursor.foreground': '#1D4ED8',
    'editor.selectionBackground': '#BFDBFE88',
    'editor.inactiveSelectionBackground': '#E2E8F0',
    'editor.lineHighlightBackground': '#EFF6FF',
    'editorIndentGuide.background1': '#CBD5E1',
    'editorIndentGuide.activeBackground1': '#2563EB',
    'editorError.foreground': '#DC2626',
    'editorWarning.foreground': '#B45309',
    'editorInfo.foreground': '#1D4ED8',
  },
}
