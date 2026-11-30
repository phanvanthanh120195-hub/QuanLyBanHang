export const ROLES = ['owner', 'seller'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Chủ tiệm',
  seller: 'Người bán',
}

/** GET /api/auth/me — BE/api.md §2 */
export interface MeResponse {
  id: string
  email: string
  displayName: string
  role: Role
  aal: 'aal1' | 'aal2'
}

/** POST /api/auth/login */
export interface LoginResponse {
  user: Pick<MeResponse, 'id' | 'displayName' | 'role'>
  mfaRequired: boolean
}

/** GET /api/users */
export interface UserProfileDto {
  id: string
  email: string
  displayName: string
  role: Role
  isActive: boolean
  createdAt: string
}
