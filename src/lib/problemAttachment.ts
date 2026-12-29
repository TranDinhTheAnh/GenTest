export type AttachmentKind = 'image' | 'pdf' | 'word'

export type ProblemAttachmentInput = {
  file: File
  kind: AttachmentKind
}

export type ProblemAttachment = ProblemAttachmentInput & {
  previewUrl: string | null
}

const acceptedImageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

export const MAX_PROBLEM_ATTACHMENT_SIZE = 8 * 1024 * 1024

const mimeExtensions: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
}

export function validateProblemAttachmentSize(file: File): string | null {
  if (file.size <= 0) {
    return 'Tệp đính kèm đang rỗng.'
  }
  if (file.size > MAX_PROBLEM_ATTACHMENT_SIZE) {
    return 'Tệp đính kèm vượt quá giới hạn 8 MB.'
  }
  return null
}

export function normalizePastedAttachmentFile(file: File): File {
  const ext = mimeExtensions[file.type.toLowerCase()]
  if (!ext) return file
  const hasKnownExt = /\.(png|jpe?g|webp|gif|pdf|doc|docx)$/i.test(file.name)
  if (hasKnownExt) return file
  const baseName = file.name.replace(/\.[^.]*$/, '').trim() || 'pasted-problem'
  return new File([file], `${baseName}${ext}`, {
    type: file.type,
    lastModified: file.lastModified || Date.now(),
  })
}

export const acceptedProblemAttachmentTypes = [
  ...acceptedImageTypes,
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.pdf',
  '.doc',
  '.docx',
]

export function getProblemAttachmentKind(file: File): AttachmentKind | null {
  const fileName = file.name.toLowerCase()
  if (
    acceptedImageTypes.includes(file.type) ||
    /\.(png|jpe?g|webp|gif)$/.test(fileName)
  ) {
    return 'image'
  }
  if (file.type === 'application/pdf' || fileName.endsWith('.pdf')) {
    return 'pdf'
  }
  if (
    file.type === 'application/msword' ||
    file.type ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    /\.(doc|docx)$/.test(fileName)
  ) {
    return 'word'
  }
  return null
}
