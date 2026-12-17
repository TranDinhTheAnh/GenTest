import assert from 'node:assert/strict'
import test from 'node:test'
import { htmlToText } from '../src/services/solver-html.js'

test('htmlToText: bỏ script/style, giữ chữ và ngắt dòng theo khối', () => {
  const text = htmlToText(
    '<!doctype html><html><head><style>p{color:red}</style></head><body>' +
      '<h2>Ý tưởng</h2><p>Ước nhỏ nhất &gt; 1 là <b>p</b>.</p>' +
      '<script>const secret = 1 < 2;</script><ul><li>n = x<sup>2</sup></li></ul></body></html>',
  )
  assert.equal(text, 'Ý tưởng\nƯớc nhỏ nhất > 1 là p.\nn = x^2')
  assert.doesNotMatch(text, /secret|color/)
})

test('htmlToText: cắt theo độ dài tối đa', () => {
  const text = htmlToText(`<p>${'a'.repeat(100)}</p>`, 10)
  assert.equal(text, `${'a'.repeat(10)}…`)
})
