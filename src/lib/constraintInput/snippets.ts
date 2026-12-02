export type LatexSnippet = {
  id: string
  value: string
  display: string
  title: string
  ariaLabel: string
  hasCursorMarker?: boolean
  replaceRange?: [number, number]
}

export const commonLatexSnippets: LatexSnippet[] = [
  {
    id: 'less-or-equal',
    value: '\\le',
    display: '≤',
    title: '\\le',
    ariaLabel: 'Chèn ký hiệu nhỏ hơn hoặc bằng',
  },
  {
    id: 'greater-or-equal',
    value: '\\ge',
    display: '≥',
    title: '\\ge',
    ariaLabel: 'Chèn ký hiệu lớn hơn hoặc bằng',
  },
  {
    id: 'subscript',
    value: 'x_{|}',
    display: 'xᵢ',
    title: 'x_{|}',
    ariaLabel: 'Chèn mẫu chỉ số dưới',
  },
  {
    id: 'superscript',
    value: 'x^{|}',
    display: 'xⁿ',
    title: 'x^{|}',
    ariaLabel: 'Chèn mẫu số mũ',
  },
  {
    id: 'fraction',
    value: '\\frac{|}{}',
    display: 'a/b',
    title: '\\frac{|}{}',
    ariaLabel: 'Chèn mẫu phân số',
  },
  {
    id: 'square-root',
    value: '\\sqrt{|}',
    display: '√',
    title: '\\sqrt{|}',
    ariaLabel: 'Chèn mẫu căn bậc hai',
  },
]

export const moreLatexSnippets: LatexSnippet[] = [
  {
    id: 'sum',
    value: '\\sum_{i=1}^{n}',
    display: '∑',
    title: '\\sum_{i=1}^{n}',
    ariaLabel: 'Chèn ký hiệu tổng từ i bằng 1 đến n',
  },
  {
    id: 'not-equal',
    value: '\\ne',
    display: '≠',
    title: '\\ne',
    ariaLabel: 'Chèn ký hiệu khác',
  },
  {
    id: 'in',
    value: '\\in',
    display: '∈',
    title: '\\in',
    ariaLabel: 'Chèn ký hiệu thuộc',
  },
  {
    id: 'dot',
    value: '\\cdot',
    display: '·',
    title: '\\cdot',
    ariaLabel: 'Chèn dấu nhân',
  },
  {
    id: 'floor',
    value: '\\lfloor |\\rfloor',
    display: '⌊x⌋',
    title: '\\lfloor |\\rfloor',
    ariaLabel: 'Chèn mẫu phần nguyên dưới',
  },
  {
    id: 'absolute-value',
    value: '|a_{i}|',
    display: '|aᵢ|',
    title: '|a_{i}|',
    ariaLabel: 'Chèn mẫu giá trị tuyệt đối',
    hasCursorMarker: false,
    replaceRange: [1, 6],
  },
  {
    id: 'log',
    value: '\\log n',
    display: 'log n',
    title: '\\log n',
    ariaLabel: 'Chèn logarit của n',
  },
  {
    id: 'mod',
    value: '\\bmod',
    display: 'mod',
    title: '\\bmod',
    ariaLabel: 'Chèn phép modulo',
  },
  {
    id: 'infinity',
    value: '\\infty',
    display: '∞',
    title: '\\infty',
    ariaLabel: 'Chèn ký hiệu vô cực',
  },
]

export const constraintSamples = [
  '$1 \\le n \\le 10^{5}$',
  '$|a_i| \\le 10^{9}$',
  '$\\sum n \\le 2\\cdot10^{5}$',
  '$a_i \\le a_{i+1}$ với mọi $i$',
]
