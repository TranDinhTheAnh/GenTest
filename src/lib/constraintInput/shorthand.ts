export type ShorthandResult = {
  value: string
  cursor: number
}

function normalizeShorthand(value: string) {
  return value
    .replace(/([ \t]*)<=[ \t]*/g, '$1\\le ')
    .replace(/([ \t]*)>=[ \t]*/g, '$1\\ge ')
    .replace(/([ \t]*)!=[ \t]*/g, '$1\\ne ')
    .replace(/\^(\d{2,})/g, '^{$1}')
}

export function applyConstraintShorthand(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): ShorthandResult {
  const beforeCursor = normalizeShorthand(value.slice(0, selectionStart))
  const afterSelection = normalizeShorthand(value.slice(selectionEnd))
  return {
    value: beforeCursor + afterSelection,
    cursor: beforeCursor.length,
  }
}
