export function formatExportFilename(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
  return `bang-ve-${stamp}.png`
}

async function renderBoardSvgToPngBlob(
  svgEl: SVGSVGElement,
  bgColor: string,
): Promise<Blob> {
  const rect = svgEl.getBoundingClientRect()
  const width = Math.max(1, Math.round(rect.width))
  const height = Math.max(1, Math.round(rect.height))
  const scale = 2

  const clone = svgEl.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  clone.setAttribute('viewBox', `0 0 ${width} ${height}`)
  clone.style.background = bgColor

  const serialized = new XMLSerializer().serializeToString(clone)
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Không thể chuyển đổi SVG sang ảnh.'))
      el.src = url
    })

    const canvas = document.createElement('canvas')
    canvas.width = width * scale
    canvas.height = height * scale
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Không thể khởi tạo canvas để tạo ảnh.')

    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png'),
    )
    if (!pngBlob) throw new Error('Không thể tạo dữ liệu ảnh PNG.')
    return pngBlob
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function exportBoardSvgToPng(
  svgEl: SVGSVGElement,
  bgColor: string,
  filename = formatExportFilename(),
): Promise<void> {
  const pngBlob = await renderBoardSvgToPngBlob(svgEl, bgColor)
  const dlUrl = URL.createObjectURL(pngBlob)
  const link = document.createElement('a')
  link.href = dlUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1000)
}

export async function copyBoardSvgToClipboard(
  svgEl: SVGSVGElement,
  bgColor: string,
): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    throw new Error('Trình duyệt không hỗ trợ sao chép ảnh vào clipboard.')
  }
  const pngBlob = await renderBoardSvgToPngBlob(svgEl, bgColor)
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
}
