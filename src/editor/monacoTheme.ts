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
    { token: '', foreground: 'ECEBE5' },
    { token: 'comment', foreground: 'A1A29A' },
    { token: 'keyword', foreground: 'C3BBA6' },
    { token: 'string', foreground: '8DBA9C' },
    { token: 'number', foreground: 'DBB577' },
    { token: 'type', foreground: 'A8B9AB' },
    { token: 'identifier', foreground: 'ECEBE5' },
    { token: 'invalid', foreground: 'E18880' },
  ],
  colors: {
    'editor.background': '#131413',
    'editor.foreground': '#ECEBE5',
    'editorLineNumber.foreground': '#A1A29A',
    'editorLineNumber.activeForeground': '#ECEBE5',
    'editorCursor.foreground': '#D5DDD5',
    'editor.selectionBackground': '#40554880',
    'editor.inactiveSelectionBackground': '#343B35',
    'editor.lineHighlightBackground': '#1D201D',
    'editorIndentGuide.background1': '#393B36',
    'editorIndentGuide.activeBackground1': '#7FBE95',
    'editorError.foreground': '#E18880',
    'editorWarning.foreground': '#E1B66D',
    'editorInfo.foreground': '#A8B9AB',
  },
}

export const testGeneratorMonacoLightTheme: MonacoThemeDefinition = {
  base: 'vs',
  inherit: false,
  rules: [
    { token: '', foreground: '252621' },
    { token: 'comment', foreground: '6E7069' },
    { token: 'keyword', foreground: '665D48' },
    { token: 'string', foreground: '286B4B' },
    { token: 'number', foreground: '825913' },
    { token: 'type', foreground: '405548' },
    { token: 'identifier', foreground: '252621' },
    { token: 'invalid', foreground: 'A3433C' },
  ],
  colors: {
    'editor.background': '#FAF9F5',
    'editor.foreground': '#252621',
    'editorLineNumber.foreground': '#6E7069',
    'editorLineNumber.activeForeground': '#252621',
    'editorCursor.foreground': '#405548',
    'editor.selectionBackground': '#DCE4DA',
    'editor.inactiveSelectionBackground': '#E9E8E2',
    'editor.lineHighlightBackground': '#F2F1EC',
    'editorIndentGuide.background1': '#D3D2CA',
    'editorIndentGuide.activeBackground1': '#66775E',
    'editorError.foreground': '#A3433C',
    'editorWarning.foreground': '#825913',
    'editorInfo.foreground': '#405548',
  },
}
