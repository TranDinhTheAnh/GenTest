/**
 * Rút văn bản thuần từ trang HTML lời giải để làm nguyên liệu cho storyboard video.
 * Không dùng DOM: bỏ script/style/svg, đổi thẻ khối thành xuống dòng, giải mã thực thể phổ biến.
 */

const BLOCK_TAGS =
  'address|article|aside|blockquote|br|dd|div|dl|dt|figcaption|figure|footer|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul'

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  times: '×',
  le: '≤',
  ge: '≥',
  minus: '−',
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, name: string) => {
    if (name[0] === '#') {
      const code =
        name[1]?.toLowerCase() === 'x'
          ? Number.parseInt(name.slice(2), 16)
          : Number.parseInt(name.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : match
    }
    return ENTITIES[name.toLowerCase()] ?? match
  })
}

export function htmlToText(html: string, maxLength = 14000): string {
  const text = decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, '^$1')
      .replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, '_$1')
      .replace(new RegExp(`</?(?:${BLOCK_TAGS})\\b[^>]*>`, 'gi'), '\n')
      .replace(/<[^>]+>/g, ''),
  )
  const cleaned = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength)}…` : cleaned
}
