import katex from 'katex'

export type ConstraintSegment =
  | { type: 'text'; value: string }
  | { type: 'math'; value: string; html: string }
  | { type: 'math-error'; value: string }

export type ParsedConstraint = {
  segments: ConstraintSegment[]
  error: string | null
}

function getErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : 'Công thức không hợp lệ.'
  return message.replace(/^KaTeX parse error:\s*/i, '').split('\n')[0]
}

export function parseConstraint(src: string): ParsedConstraint {
  const parts = src.split('$')
  const hasUnclosedFormula = parts.length % 2 === 0
  const segments: ConstraintSegment[] = []
  let error: string | null = null

  for (let index = 0; index < parts.length; index += 1) {
    const value = parts[index]
    if (!value) continue

    if (index % 2 === 0 || (hasUnclosedFormula && index === parts.length - 1)) {
      segments.push({ type: 'text', value })
      continue
    }

    try {
      segments.push({
        type: 'math',
        value,
        html: katex.renderToString(value, { throwOnError: true, trust: false }),
      })
    } catch (caughtError) {
      segments.push({ type: 'math-error', value })
      error ??= getErrorMessage(caughtError)
    }
  }

  if (hasUnclosedFormula) {
    error ??= 'Thiếu dấu $ đóng công thức.'
  }

  return { segments, error }
}
