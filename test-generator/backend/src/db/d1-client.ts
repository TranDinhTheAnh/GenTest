export type D1QueryMeta = {
  changed_db?: boolean
  changes?: number
  duration?: number
  last_row_id?: number
  rows_read?: number
  rows_written?: number
  served_by_colo?: string
  served_by_primary?: boolean
  served_by_region?: string
}

export type D1StatementResult<TRow = Record<string, unknown>> = {
  results: TRow[]
  success: boolean
  meta?: D1QueryMeta
}

type CloudflareApiError = {
  code?: number
  message?: string
}

type D1ApiEnvelope<TRow = Record<string, unknown>> = {
  success: boolean
  errors?: CloudflareApiError[]
  messages?: CloudflareApiError[]
  result?: D1StatementResult<TRow>[]
}

export type D1ClientConfig = {
  accountId: string
  databaseId: string
  apiToken: string
  apiBaseUrl?: string
  fetchImpl?: typeof fetch
}

export interface D1Client {
  query<TRow = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<D1StatementResult<TRow>>
  executeBatch(sql: string): Promise<D1StatementResult[]>
}

export class D1ClientError extends Error {
  readonly statusCode?: number

  constructor(message: string, statusCode?: number) {
    super(message)
    this.name = 'D1ClientError'
    this.statusCode = statusCode
  }
}

function formatCloudflareErrors(errors?: CloudflareApiError[]): string {
  if (!errors || errors.length === 0) return 'Unknown Cloudflare D1 error'
  return errors
    .map((error) =>
      error.code !== undefined
        ? `[${error.code}] ${error.message ?? 'Unknown error'}`
        : (error.message ?? 'Unknown error'),
    )
    .join('; ')
}

export function createD1Client(config: D1ClientConfig): D1Client {
  const accountId = config.accountId.trim()
  const databaseId = config.databaseId.trim()
  const apiToken = config.apiToken.trim()

  if (!accountId || !databaseId || !apiToken) {
    throw new D1ClientError(
      'Cần cấu hình đầy đủ CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID và CLOUDFLARE_API_TOKEN.',
    )
  }

  const baseUrl = (
    config.apiBaseUrl ?? 'https://api.cloudflare.com/client/v4'
  ).replace(/\/+$/, '')
  const endpoint = `${baseUrl}/accounts/${encodeURIComponent(accountId)}/d1/database/${encodeURIComponent(databaseId)}/query`
  const fetchImpl = config.fetchImpl ?? fetch

  async function execute<TRow = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<D1StatementResult<TRow>[]> {
    const payload =
      params && params.length > 0 ? { sql, params } : { sql }

    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    })

    let envelope: D1ApiEnvelope<TRow> | null = null
    try {
      envelope = (await response.json()) as D1ApiEnvelope<TRow>
    } catch {
      throw new D1ClientError(
        `Cloudflare D1 trả về phản hồi không phải JSON (HTTP ${response.status}).`,
        response.status,
      )
    }

    if (!response.ok || !envelope.success) {
      throw new D1ClientError(
        `Cloudflare D1 query thất bại (HTTP ${response.status}): ${formatCloudflareErrors(envelope.errors)}`,
        response.status,
      )
    }

    const statements = envelope.result ?? []
    for (const statement of statements) {
      if (!statement.success) {
        throw new D1ClientError(
          'Một câu lệnh SQL trong Cloudflare D1 không thành công.',
          response.status,
        )
      }
    }

    return statements
  }

  return {
    async query<TRow = Record<string, unknown>>(
      sql: string,
      params?: unknown[],
    ): Promise<D1StatementResult<TRow>> {
      const statements = await execute<TRow>(sql, params)
      return (
        statements[0] ?? {
          results: [],
          success: true,
        }
      )
    },

    async executeBatch(sql: string): Promise<D1StatementResult[]> {
      return execute(sql)
    },
  }
}

export function createD1ClientFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): D1Client {
  return createD1Client({
    accountId: env.CLOUDFLARE_ACCOUNT_ID ?? '',
    databaseId: env.CLOUDFLARE_D1_DATABASE_ID ?? '',
    apiToken: env.CLOUDFLARE_API_TOKEN ?? '',
    apiBaseUrl: env.CLOUDFLARE_API_BASE_URL,
  })
}
