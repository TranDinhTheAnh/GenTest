import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../services/auth-service.js'
import type { ExerciseService } from '../services/exercise-service.js'
import { getRequestUser, requireAuth, requireTeacher } from './auth.js'

export async function registerExerciseRoutes(
  app: FastifyInstance,
  exerciseService: ExerciseService,
  authService: AuthService,
) {
  app.get('/api/exercises', async (request) => {
    const user = await getRequestUser(request, authService)
    const query = (request.query ?? {}) as { refresh?: string }
    const refresh = query.refresh === '1' || query.refresh === 'true'
    const data = await exerciseService.list({ user, refresh })
    return { data }
  })

  app.get('/api/exercises/overview-stats', async (request) => {
    const user = await getRequestUser(request, authService)
    const data = await exerciseService.getOverviewStats(user)
    return { data }
  })

  app.get('/api/exercises/unlock-logs', async (request) => {
    await requireTeacher(request, authService)
    const logs = await exerciseService.listUnlockLogs(200)
    return { data: { logs } }
  })

  app.put('/api/exercises/topic-order', async (request) => {
    const teacher = await requireTeacher(request, authService)
    const body = (request.body ?? {}) as { topic?: unknown; codes?: unknown }
    const data = await exerciseService.setTopicOrder(teacher, body)
    return { data }
  })

  app.delete('/api/exercises/topic-order', async (request) => {
    const teacher = await requireTeacher(request, authService)
    const query = (request.query ?? {}) as { topic?: unknown }
    const data = await exerciseService.clearTopicOrder(teacher, query.topic)
    return { data }
  })

  // Register static/nested /docs routes BEFORE /:code/* routes
  app.get('/api/exercises/docs', async (request) => {
    await requireTeacher(request, authService)
    const query = (request.query ?? {}) as {
      status?: string
      userId?: string
      limit?: string
      offset?: string
    }
    const docs = await exerciseService.listAllDocs({
      status: query.status,
      userId: query.userId,
      limit: query.limit,
      offset: query.offset,
    })
    return { data: { docs } }
  })

  app.patch('/api/exercises/docs/:id/review', async (request) => {
    const teacher = await requireTeacher(request, authService)
    const params = request.params as { id: string }
    const body = (request.body ?? {}) as {
      status?: unknown
      teacherFeedback?: unknown
    }
    const doc = await exerciseService.reviewDoc(teacher, params.id, body)
    return { data: { doc } }
  })

  app.get('/api/exercises/:code/doc', async (request) => {
    const user = await requireAuth(request, authService)
    const params = request.params as { code: string }
    const doc = await exerciseService.getMyDoc(user, params.code)
    return { data: { doc } }
  })

  app.put('/api/exercises/:code/doc', async (request) => {
    const user = await requireAuth(request, authService)
    const params = request.params as { code: string }
    const body = (request.body ?? {}) as { content?: unknown; status?: unknown }
    const doc = await exerciseService.saveMyDoc(user, params.code, body)
    return { data: { doc } }
  })

  app.post('/api/exercises/:code/done', async (request) => {
    const user = await requireAuth(request, authService)
    const params = request.params as { code: string }
    const body = (request.body ?? {}) as { done?: unknown }
    const data = await exerciseService.setDone(user, params.code, body.done)
    return { data }
  })

  app.post('/api/exercises/:code/unlock-solution', async (request) => {
    const user = await requireAuth(request, authService)
    const params = request.params as { code: string }
    const data = await exerciseService.unlockSolution(user, params.code)
    return { data }
  })

  app.post('/api/exercises', async (request, reply) => {
    const user = await requireTeacher(request, authService)
    const body = (request.body ?? {}) as Record<string, unknown>
    const exercise = await exerciseService.create(user, body)
    return reply.code(201).send({ data: { exercise } })
  })

  app.delete('/api/exercises/:code', async (request) => {
    const user = await requireTeacher(request, authService)
    const params = request.params as { code: string }
    const data = await exerciseService.remove(user, params.code)
    return { data }
  })
}
