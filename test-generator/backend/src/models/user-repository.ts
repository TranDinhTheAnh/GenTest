export type UserRole = 'teacher' | 'student'

export interface PublicUser {
  id: string
  name: string
  email: string
  role: UserRole
  organization: string
  createdAt: string
  updatedAt: string
}

export interface StoredUser extends PublicUser {
  passwordHash: string
  tokenVersion?: number
}

export interface CreateUserInput {
  id: string
  name: string
  email: string
  passwordHash: string
  role: UserRole
  organization?: string
}

export interface UpdateUserProfileInput {
  name: string
  organization: string
}

export interface UserRepository {
  ensureSchema(): Promise<void>
  findByEmail(email: string): Promise<StoredUser | null>
  findById(id: string): Promise<StoredUser | null>
  listAll(): Promise<PublicUser[]>
  create(input: CreateUserInput): Promise<PublicUser>
  updateProfile(id: string, input: UpdateUserProfileInput): Promise<PublicUser | null>
  updatePasswordHash(id: string, passwordHash: string): Promise<boolean>
  updateRole(id: string, role: UserRole): Promise<PublicUser | null>
}
