import assert from 'node:assert/strict'
import test from 'node:test'
import { strToU8, zipSync } from 'fflate'
import { AIServiceError } from '../src/services/ai-service.js'
import { extractSolverAttachment } from '../src/services/solver-attachment.js'

function createTextPdf(text: string): Buffer {
  const stream = `BT /F1 12 Tf 12 100 Td (${text}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ]
  let content = '%PDF-1.4\n'
  const offsets = [0]
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(content))
    content += `${index + 1} 0 obj\n${object}\nendobj\n`
  }
  const xrefOffset = Buffer.byteLength(content)
  content += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets.slice(1)) {
    content += `${String(offset).padStart(10, '0')} 00000 n \n`
  }
  content += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  return Buffer.from(content)
}

function createDocx(text: string): Buffer {
  return Buffer.from(
    zipSync({
      '[Content_Types].xml': strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
          '</Types>',
      ),
      '_rels/.rels': strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
          '</Relationships>',
      ),
      'word/document.xml': strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
          `<w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
      ),
    }),
  )
}

test('attachment reader extracts text from PDF and DOCX files', async () => {
  const pdf = await extractSolverAttachment(
    'statement.pdf',
    createTextPdf('Find the smallest value'),
  )
  const docx = await extractSolverAttachment(
    'statement.docx',
    createDocx('Find the largest value'),
  )

  assert.equal(pdf.kind, 'text')
  assert.equal(docx.kind, 'text')
  if (pdf.kind === 'text' && docx.kind === 'text') {
    assert.match(pdf.text, /Find the smallest value/)
    assert.match(docx.text, /Find the largest value/)
  }
})

test('attachment reader sends supported image bytes as a data URL', async () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0])
  const attachment = await extractSolverAttachment('problem.png', png)

  assert.deepEqual(attachment, {
    kind: 'image',
    name: 'problem.png',
    mimeType: 'image/png',
    dataUrl: `data:image/png;base64,${png.toString('base64')}`,
  })
})

test('attachment reader rejects oversized and unsupported files', async () => {
  await assert.rejects(
    extractSolverAttachment('large.pdf', Buffer.alloc(8 * 1024 * 1024 + 1)),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.statusCode === 413 &&
      /8 MB/.test(error.message),
  )
  await assert.rejects(
    extractSolverAttachment('statement.txt', Buffer.from('text')),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.code === 'AI_INVALID_ATTACHMENT',
  )
})
