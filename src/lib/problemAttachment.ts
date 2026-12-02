export type AttachmentKind = 'image' | 'pdf' | 'word'

export type ProblemAttachmentInput = {
  file: File
  kind: AttachmentKind
}

export type ProblemAttachment = ProblemAttachmentInput & {
  previewUrl: string | null
}

const acceptedImageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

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
