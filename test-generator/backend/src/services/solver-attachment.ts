import { basename, extname } from 'node:path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import mammoth from 'mammoth'
import WordExtractor from 'word-extractor'
import type { SolverAttachment } from '../../../shared/src/solver.js'
import { AIServiceError } from './ai-service.js'

const maxFileSize = 8 * 1024 * 1024
const maxPdfPages = 30
const maxExtractedCharacters = 40000
const maxZipEntries = 1000
const maxZipUncompressedBytes = 50 * 1024 * 1024

function assertSafeZipArchive(buffer: Buffer): void {
  const minEocdSize = 22
  const maxCommentSize = 0xffff
  const searchStart = Math.max(0, buffer.length - minEocdSize - maxCommentSize)
  let eocdOffset = -1
  for (let i = buffer.length - minEocdSize; i >= searchStart; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset === -1) {
    throw invalidAttachment('Tệp DOCX không hợp lệ.')
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10)
  const cdSize = buffer.readUInt32LE(eocdOffset + 12)
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16)
  if (totalEntries === 0xffff || totalEntries > maxZipEntries) {
    throw invalidAttachment('Tệp DOCX có quá nhiều mục nén hoặc vượt giới hạn an toàn.')
  }
  if (cdOffset + cdSize > buffer.length) {
    throw invalidAttachment('Tệp DOCX bị lỗi cấu trúc ZIP.')
  }

  let offset = cdOffset
  let totalUncompressed = 0
  for (let entry = 0; entry < totalEntries; entry += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw invalidAttachment('Tệp DOCX bị lỗi cấu trúc ZIP.')
    }
    const uncompressedSize = buffer.readUInt32LE(offset + 24)
    if (uncompressedSize === 0xffffffff) {
      throw invalidAttachment('Tệp DOCX vượt quá giới hạn giải nén cho phép.')
    }
    totalUncompressed += uncompressedSize
    if (totalUncompressed > maxZipUncompressedBytes) {
      throw invalidAttachment(
        'Tệp DOCX sau giải nén vượt quá giới hạn an toàn 50 MB.',
        413,
      )
    }
    const fileNameLen = buffer.readUInt16LE(offset + 28)
    const extraLen = buffer.readUInt16LE(offset + 30)
    const commentLen = buffer.readUInt16LE(offset + 32)
    offset += 46 + fileNameLen + extraLen + commentLen
  }
}

const imageMimeByExtension = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
} as const

type SolverImageMimeType = Extract<
  SolverAttachment,
  { kind: 'image' }
>['mimeType']

function invalidAttachment(message: string, statusCode = 400): AIServiceError {
  return new AIServiceError(message, 'AI_INVALID_ATTACHMENT', statusCode)
}

function detectImageMime(buffer: Buffer): SolverImageMimeType | null {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return 'image/png'
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'image/jpeg'
  }
  if (
    buffer.length >= 6 &&
    ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6))
  ) {
    return 'image/gif'
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}

function extractTextFromPdf(buffer: Buffer): Promise<string> {
  return (async () => {
    let destroyDocument: (() => Promise<void>) | undefined
    try {
      const loadingTask = getDocument({
        data: new Uint8Array(buffer),
        useSystemFonts: true,
        disableFontFace: true,
        // Keep isEvalSupported disabled for older pdfjs builds; omitted from v6 types.
        isEvalSupported: false,
      } as Parameters<typeof getDocument>[0])
      destroyDocument = () => loadingTask.destroy()
      const document = await loadingTask.promise
      if (document.numPages > maxPdfPages) {
        throw invalidAttachment(
          `PDF có quá ${maxPdfPages} trang. Hãy tách tệp rồi thử lại.`,
        )
      }

      const pages: string[] = []
      let totalCharacters = 0
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber)
        const content = await page.getTextContent()
        const text = content.items
          .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
          .filter(Boolean)
          .join(' ')
          .trim()
        totalCharacters += text.length
        if (totalCharacters > maxExtractedCharacters) {
          throw invalidAttachment(
            'Nội dung PDF quá dài để xử lý trong một lần. Hãy tách hoặc rút gọn tệp.',
          )
        }
        pages.push(text)
        page.cleanup()
      }

      const extracted = pages.filter(Boolean).join('\n\n')
      if (!extracted) {
        throw invalidAttachment(
          'PDF không có lớp văn bản đọc được. Tệp scan cần chuyển thành ảnh trước khi đính kèm.',
        )
      }
      return extracted
    } catch (error) {
      if (error instanceof AIServiceError) throw error
      throw invalidAttachment(
        'Không đọc được PDF. Hãy kiểm tra tệp hoặc chuyển nội dung sang văn bản.',
        422,
      )
    } finally {
      await destroyDocument?.()
    }
  })()
}

export async function extractSolverAttachment(
  filename: string,
  buffer: Buffer,
): Promise<SolverAttachment> {
  if (buffer.length === 0) {
    throw invalidAttachment('Tệp đính kèm đang rỗng.')
  }
  if (buffer.length > maxFileSize) {
    throw invalidAttachment('Tệp vượt quá giới hạn 8 MB.', 413)
  }

  const extension = extname(filename).toLowerCase()
  const safeName = basename(filename).slice(0, 200) || 'attachment'
  const imageMime = imageMimeByExtension[
    extension as keyof typeof imageMimeByExtension
  ]

  if (imageMime) {
    const detectedMime = detectImageMime(buffer)
    if (detectedMime !== imageMime) {
      throw invalidAttachment('Định dạng ảnh không khớp với nội dung tệp.')
    }
    return {
      kind: 'image',
      name: safeName,
      mimeType: imageMime,
      dataUrl: `data:${imageMime};base64,${buffer.toString('base64')}`,
    }
  }

  if (!extension) {
    const detectedMime = detectImageMime(buffer)
    if (detectedMime) {
      return {
        kind: 'image',
        name: safeName,
        mimeType: detectedMime,
        dataUrl: `data:${detectedMime};base64,${buffer.toString('base64')}`,
      }
    }
  }

  if (extension === '.pdf') {
    if (buffer.toString('ascii', 0, 5) !== '%PDF-') {
      throw invalidAttachment('Tệp không phải PDF hợp lệ.')
    }
    return {
      kind: 'text',
      name: safeName,
      mimeType: 'application/pdf',
      text: await extractTextFromPdf(buffer),
    }
  }

  if (extension === '.docx') {
    if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw invalidAttachment('Tệp DOCX không hợp lệ.')
    }
    assertSafeZipArchive(buffer)
    try {
      const { value } = await mammoth.extractRawText({ buffer })
      const text = value.trim()
      if (!text) throw new Error('Empty document')
      if (text.length > maxExtractedCharacters) {
        throw invalidAttachment(
          'Nội dung Word quá dài để xử lý trong một lần. Hãy rút gọn tệp.',
        )
      }
      return {
        kind: 'text',
        name: safeName,
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        text,
      }
    } catch (error) {
      if (error instanceof AIServiceError) throw error
      throw invalidAttachment(
        'Không đọc được DOCX. Hãy kiểm tra tệp hoặc lưu lại dưới dạng DOCX mới.',
        422,
      )
    }
  }

  if (extension === '.doc') {
    const isCompoundDocument =
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
      )
    if (!isCompoundDocument) {
      throw invalidAttachment('Tệp DOC không hợp lệ.')
    }
    try {
      const document = await new WordExtractor().extract(buffer)
      const text = document.getBody().trim()
      if (!text) throw new Error('Empty document')
      if (text.length > maxExtractedCharacters) {
        throw invalidAttachment(
          'Nội dung Word quá dài để xử lý trong một lần. Hãy rút gọn tệp.',
        )
      }
      return {
        kind: 'text',
        name: safeName,
        mimeType: 'application/msword',
        text,
      }
    } catch (error) {
      if (error instanceof AIServiceError) throw error
      throw invalidAttachment(
        'Không đọc được DOC. Hãy kiểm tra tệp hoặc lưu lại dưới dạng DOCX.',
        422,
      )
    }
  }

  throw invalidAttachment('Chỉ nhận ảnh PNG/JPG/WEBP/GIF, PDF hoặc Word (DOC/DOCX).')
}
