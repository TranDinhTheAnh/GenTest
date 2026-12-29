/**
 * Tiện ích đọc trang HTML lời giải do AI tạo ở phía trình duyệt.
 * HTML này không tin cậy: ở đây chỉ rút văn bản / dựng bản tĩnh đã lọc thẻ,
 * không bao giờ chèn thẳng HTML gốc vào DOM của website.
 */

const DROP_SELECTOR =
  'script,style,svg,canvas,noscript,template,iframe,object,embed,button,input,select,textarea,form,link,meta,title'

const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'b', 'strong', 'i', 'em', 'code',
  'pre', 'sup', 'sub', 'br', 'span', 'div', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'blockquote', 'var',
])

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html')
}

/** Văn bản thuần của trang HTML (bỏ script/style, giữ ngắt dòng theo khối). */
export function solverHtmlToText(html: string, maxLength = 14000): string {
  const doc = parse(html)
  doc.querySelectorAll(DROP_SELECTOR).forEach((node) => node.remove())
  doc.querySelectorAll('sup').forEach((n) => n.replaceWith(`^${n.textContent ?? ''}`))
  doc.querySelectorAll('sub').forEach((n) => n.replaceWith(`_${n.textContent ?? ''}`))
  doc
    .querySelectorAll('h1,h2,h3,h4,p,div,li,tr,pre,br,blockquote')
    .forEach((n) => n.append('\n'))
  const text = (doc.body?.textContent ?? '')
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text
}

function sanitizeInto(source: Node, target: Node, doc: Document) {
  source.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      target.appendChild(doc.createTextNode(child.textContent ?? ''))
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const element = child as Element
      const tag = element.tagName.toLowerCase()
      if (element.matches(DROP_SELECTOR)) return
      if (ALLOWED_TAGS.has(tag)) {
        const clean = doc.createElement(tag)
        sanitizeInto(element, clean, doc)
        target.appendChild(clean)
      } else {
        sanitizeInto(element, target, doc)
      }
    }
  })
}

function markIdeaLabels(root: ParentNode, doc: Document) {
  const labels = new Set(['HỎI', 'ĐOÁN', 'KIỂM TRA', 'KẾT LUẬN', 'CHỨNG MINH'])
  root.querySelectorAll('p').forEach((paragraph) => {
    const walker = doc.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
    let textNode = walker.nextNode()
    while (textNode && !textNode.textContent?.trim()) textNode = walker.nextNode()
    if (!textNode) return

    const match = textNode.textContent?.match(/^\s*\[(HỎI|ĐOÁN|KIỂM TRA|KẾT LUẬN|CHỨNG MINH)\]\s*/i)
    const label = match?.[1]?.toLocaleUpperCase('vi')
    if (!match || !label || !labels.has(label)) return

    const badge = doc.createElement('strong')
    badge.textContent = label
    textNode.parentNode?.insertBefore(badge, textNode)
    textNode.textContent = textNode.textContent?.slice(match[0].length) ?? ''
  })
}

/**
 * HTML tĩnh đã lọc (không thuộc tính, không script, không điều khiển tương tác)
 * dùng cho bản xem PDF. Bỏ tiêu đề h1 vì PDF có tiêu đề riêng.
 */
export function solverHtmlToStaticHtml(html: string): string {
  const doc = parse(html)
  doc.querySelectorAll('h1').forEach((node) => node.remove())
  markIdeaLabels(doc, doc)
  const holder = doc.createElement('div')
  sanitizeInto(doc.body, holder, doc)
  // Bỏ khối rỗng do điều khiển tương tác để lại (giữ nguyên td/th để không lệch cột bảng DP).
  holder
    .querySelectorAll('div,span,p,tr,table,thead,tbody')
    .forEach((node) => {
      if (!(node.textContent ?? '').trim()) node.remove()
    })
  return holder.innerHTML
}

/** Chỉ lấy phần Ý tưởng để không lặp tóm tắt và ràng buộc trong bản PDF. */
export function solverHtmlIdeaToStaticHtml(html: string): string {
    const doc = parse(html)
    const headings = Array.from(doc.querySelectorAll('h2'))
    const ideaIndex = headings.findIndex((heading) => {
      const title = (heading.textContent ?? '')
        .replace(/^\s*\d+[\s.)-]*/, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLocaleLowerCase('vi')
      return title.includes('ý tưởng') && !title.includes('độ phức tạp')
    })

    if (ideaIndex === -1) return solverHtmlToStaticHtml(html)

    const range = doc.createRange()
    range.setStartAfter(headings[ideaIndex])
    const nextHeading = headings[ideaIndex + 1]
    if (nextHeading) {
      range.setEndBefore(nextHeading)
    } else {
      range.setEnd(doc.body, doc.body.childNodes.length)
    }

    const ideaContent = doc.createElement('div')
    ideaContent.appendChild(range.cloneContents())
    const trailingComplexity = Array.from(ideaContent.querySelectorAll('h2,h3')).find((node) => {
      const title = (node.textContent ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi')
      return title.includes('độ phức tạp')
    })
    if (trailingComplexity) {
      let cursor: ChildNode | null = trailingComplexity
      while (cursor) {
        const next: ChildNode | null = cursor.nextSibling
        cursor.remove()
        cursor = next
      }
    }
    markIdeaLabels(ideaContent, doc)

    const holder = doc.createElement('div')
    sanitizeInto(ideaContent, holder, doc)
    holder
      .querySelectorAll('div,span,p,tr,table,thead,tbody')
      .forEach((node) => {
        if (!(node.textContent ?? '').trim()) node.remove()
      })
    return holder.innerHTML
}

export type SolverHtmlSection = { title: string; paragraphs: string[] }

/** Tách trang thành các mục theo thẻ h2/h3 (dùng cho cảnh video dự phòng). */
export function solverHtmlToSections(html: string): SolverHtmlSection[] {
  const text = solverHtmlToText(html, 20000)
  const sections: SolverHtmlSection[] = []
  const doc = parse(html)
  const headings = new Set(
    Array.from(doc.querySelectorAll('h2,h3')).map((node) =>
      (node.textContent ?? '').replace(/\s+/g, ' ').trim(),
    ),
  )
  let current: SolverHtmlSection | null = null
  for (const line of text.split('\n')) {
    if (headings.has(line)) {
      current = { title: line, paragraphs: [] }
      sections.push(current)
    } else if (current) {
      current.paragraphs.push(line)
    }
  }
  return sections.filter((section) => section.paragraphs.length > 0)
}
