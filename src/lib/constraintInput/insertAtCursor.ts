export type InsertAtCursorOptions = {
  value: string
  selectionStart: number
  selectionEnd: number
  snippet: string
  wrapInMath: boolean
  hasCursorMarker?: boolean
  replaceRange?: [number, number]
}

export type InsertAtCursorResult = {
  value: string
  cursor: number
}

export function isInsideMath(value: string, cursor: number) {
  const delimitersBeforeCursor = value.slice(0, cursor).match(/\$/g)?.length ?? 0
  return delimitersBeforeCursor % 2 === 1
}

export function insertAtCursor({
  value,
  selectionStart,
  selectionEnd,
  snippet,
  wrapInMath,
  hasCursorMarker = snippet.includes('|'),
  replaceRange,
}: InsertAtCursorOptions): InsertAtCursorResult {
  const selectedText = value.slice(selectionStart, selectionEnd)
  let insertion = snippet
  let cursorOffset = insertion.length

  if (hasCursorMarker) {
    const markerIndex = insertion.indexOf('|')
    if (markerIndex >= 0) {
      insertion =
        insertion.slice(0, markerIndex) +
        selectedText +
        insertion.slice(markerIndex + 1)
      cursorOffset = markerIndex + selectedText.length
    }
  } else if (replaceRange && selectedText) {
    insertion =
      insertion.slice(0, replaceRange[0]) +
      selectedText +
      insertion.slice(replaceRange[1])
    cursorOffset = replaceRange[0] + selectedText.length
  } else if (selectedText) {
    insertion = `${insertion} ${selectedText}`
    cursorOffset = insertion.length
  }

  const opening = wrapInMath ? '$' : ''
  const closing = wrapInMath ? '$' : ''
  const nextValue =
    value.slice(0, selectionStart) +
    opening +
    insertion +
    closing +
    value.slice(selectionEnd)

  return {
    value: nextValue,
    cursor: selectionStart + opening.length + cursorOffset,
  }
}
