export type CodeLanguage = 'cpp' | 'python' | 'pascal'

export const acceptedCodeFileTypes = [
  '.cpp',
  '.cc',
  '.cxx',
  '.py',
  '.pas',
  '.pp',
]

const extensionLanguages: Record<string, CodeLanguage> = {
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.py': 'python',
  '.pas': 'pascal',
  '.pp': 'pascal',
}

export function getCodeLanguageFromFileName(fileName: string) {
  const extension = fileName.match(/\.[^.]+$/)?.[0].toLowerCase()
  return extension ? extensionLanguages[extension] ?? null : null
}

export function getCodeLanguageLabel(language: CodeLanguage) {
  if (language === 'cpp') return 'C++'
  if (language === 'python') return 'Python'
  return 'Pascal'
}

export function getCodeFileExtension(language: CodeLanguage) {
  if (language === 'cpp') return 'cpp'
  if (language === 'python') return 'py'
  return 'pas'
}

export const MAX_CODE_FILE_BYTES = 256 * 1024
export const MAX_CODE_FILE_CHARS = 30_000

export async function readCodeFile(file: File) {
  const language = getCodeLanguageFromFileName(file.name)
  if (!language) {
    throw new Error('Chỉ nhận tệp code C++ (.cpp/.cc/.cxx), Python (.py) hoặc Pascal (.pas/.pp).')
  }
  if (file.size <= 0) {
    throw new Error(`Tệp ${file.name} đang rỗng.`)
  }
  if (file.size > MAX_CODE_FILE_BYTES) {
    throw new Error(`Tệp ${file.name} vượt quá giới hạn 256 KB.`)
  }

  let code: string
  try {
    code = await file.text()
  } catch {
    throw new Error(`Không thể đọc tệp ${file.name}.`)
  }
  if (code.length > MAX_CODE_FILE_CHARS) {
    throw new Error(`Tệp ${file.name} vượt quá giới hạn 30.000 ký tự.`)
  }
  return { language, code }
}
