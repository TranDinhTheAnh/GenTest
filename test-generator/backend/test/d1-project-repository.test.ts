import assert from 'node:assert/strict'
import test from 'node:test'
import { createD1Client, D1ClientError } from '../src/db/d1-client.js'
import { createD1ProjectRepository } from '../src/db/d1-project-repository.js'
import { resolveDatabaseProvider } from '../src/db/create-project-repository.js'

type MockRequest = {
  url: string
  authorization: string | null
  body: { sql: string; params?: unknown[] }
}

function createMockFetch(
  handler: (req: MockRequest) => { status?: number; body: unknown },
): { fetchImpl: typeof fetch; requests: MockRequest[] } {
  const requests: MockRequest[] = []

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString()
    const headers = new Headers(init?.headers)
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      sql: string
      params?: unknown[]
    }
    const req: MockRequest = {
      url,
      authorization: headers.get('authorization'),
      body,
    }
    requests.push(req)

    const response = handler(req)
    return new Response(JSON.stringify(response.body), {
      status: response.status ?? 200,
      headers: { 'content-type': 'application/json' },
    })
  }

  return { fetchImpl, requests }
}

test('D1 client sends authenticated query and surfaces Cloudflare errors', async () => {
  const { fetchImpl, requests } = createMockFetch((req) => {
    if (req.body.sql.includes('FAIL')) {
      return {
        status: 400,
        body: {
          success: false,
          errors: [{ code: 7500, message: 'syntax error' }],
          result: [],
        },
      }
    }
    return {
      body: {
        success: true,
        errors: [],
        messages: [],
        result: [{ success: true, results: [{ ok: 1 }], meta: { changes: 0 } }],
      },
    }
  })

  const client = createD1Client({
    accountId: 'acc-123',
    databaseId: 'db-456',
    apiToken: 'secret-token',
    fetchImpl,
  })

  const res = await client.query<{ ok: number }>('SELECT ? AS ok', [1])
  assert.deepEqual(res.results, [{ ok: 1 }])
  assert.equal(
    requests[0].url,
    'https://api.cloudflare.com/client/v4/accounts/acc-123/d1/database/db-456/query',
  )
  assert.equal(requests[0].authorization, 'Bearer secret-token')
  assert.deepEqual(requests[0].body, { sql: 'SELECT ? AS ok', params: [1] })

  await assert.rejects(
    () => client.query('FAIL'),
    (error: unknown) =>
      error instanceof D1ClientError &&
      error.statusCode === 400 &&
      error.message.includes('syntax error'),
  )
})

test('D1 project repository performs create, list, findById, update and delete', async () => {
  const rows = new Map<string, Record<string, unknown>>()

  const { fetchImpl } = createMockFetch(({ body }) => {
    const sql = body.sql.trim()
    const params = body.params ?? []

    if (sql.startsWith('INSERT INTO projects')) {
      const [id, name, tags, difficulty, updated_at, created_at] =
        params as string[]
      const row = {
        id,
        name,
        tags,
        difficulty,
        subtask_count: 0,
        test_count: 0,
        updated_at,
        created_at,
        status: 'draft',
      }
      rows.set(id, row)
      return {
        body: {
          success: true,
          errors: [],
          messages: [],
          result: [{ success: true, results: [row], meta: { changes: 1 } }],
        },
      }
    }

    if (sql.startsWith('SELECT') && sql.includes('WHERE id = ?')) {
      const row = rows.get(String(params[0]))
      return {
        body: {
          success: true,
          errors: [],
          messages: [],
          result: [{ success: true, results: row ? [row] : [] }],
        },
      }
    }

    if (sql.startsWith('SELECT')) {
      return {
        body: {
          success: true,
          errors: [],
          messages: [],
          result: [{ success: true, results: [...rows.values()] }],
        },
      }
    }

    if (sql.startsWith('UPDATE projects')) {
      const id = String(params[params.length - 1])
      const current = rows.get(id)
      if (!current) {
        return {
          body: {
            success: true,
            errors: [],
            messages: [],
            result: [{ success: true, results: [], meta: { changes: 0 } }],
          },
        }
      }
      const updated = {
        ...current,
        name: params[0],
        updated_at: params[1],
      }
      rows.set(id, updated)
      return {
        body: {
          success: true,
          errors: [],
          messages: [],
          result: [{ success: true, results: [updated], meta: { changes: 1 } }],
        },
      }
    }

    if (sql.startsWith('DELETE FROM projects')) {
      const id = String(params[0])
      const existed = rows.delete(id)
      return {
        body: {
          success: true,
          errors: [],
          messages: [],
          result: [
            {
              success: true,
              results: existed ? [{ id }] : [],
              meta: { changes: existed ? 1 : 0 },
            },
          ],
        },
      }
    }

    throw new Error(`Unexpected SQL in test: ${sql}`)
  })

  const client = createD1Client({
    accountId: 'acc',
    databaseId: 'db',
    apiToken: 'tok',
    fetchImpl,
  })
  const repo = createD1ProjectRepository(client)

  const created = await repo.create({
    name: 'Quy hoạch động',
    difficulty: 'medium',
    tags: ['DP', 'Tree'],
  })
  assert.match(
    created.id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  )
  assert.deepEqual(created.tags, ['DP', 'Tree'])
  assert.equal(created.status, 'draft')

  const listed = await repo.list()
  assert.equal(listed.length, 1)
  assert.equal(listed[0].id, created.id)

  const found = await repo.findById(created.id)
  assert.equal(found?.name, 'Quy hoạch động')

  const updated = await repo.update(created.id, { name: 'DP nâng cao' })
  assert.equal(updated?.name, 'DP nâng cao')

  assert.equal(await repo.delete(created.id), true)
  assert.equal(await repo.delete(created.id), false)
  assert.equal(await repo.findById(created.id), null)
})

test('resolveDatabaseProvider honors DB_PROVIDER and auto-detects cleanly', () => {
  assert.equal(resolveDatabaseProvider({ DB_PROVIDER: 'd1' }), 'd1')
  assert.equal(resolveDatabaseProvider({ DB_PROVIDER: 'postgres' }), 'postgres')
  assert.equal(
    resolveDatabaseProvider({ CLOUDFLARE_D1_DATABASE_ID: 'db-uuid' }),
    'd1',
  )
  assert.equal(
    resolveDatabaseProvider({ DATABASE_URL: 'postgresql://localhost/db' }),
    'postgres',
  )
  assert.throws(() => resolveDatabaseProvider({ DB_PROVIDER: 'mysql' }))
  assert.throws(() => resolveDatabaseProvider({}))
})
