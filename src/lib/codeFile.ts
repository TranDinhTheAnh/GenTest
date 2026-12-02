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

export async function readCodeFile(file: File) {
  const language = getCodeLanguageFromFileName(file.name)
  if (!language) {
    throw new Error('Chỉ nhận tệp code C++ (.cpp/.cc/.cxx), Python (.py) hoặc Pascal (.pas/.pp).')
  }

  try {
    return { language, code: await file.text() }
  } catch {
    throw new Error(`Không thể đọc tệp ${file.name}.`)
  }
}
