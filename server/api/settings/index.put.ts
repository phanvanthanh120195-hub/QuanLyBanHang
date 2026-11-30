import { settingsUpdateSchema } from '#shared/schemas/settings'

/** PUT /api/settings — chỉ Chủ, ghi nhật ký */
export default defineEventHandler(async (event) => {
  const user = requireRole(event, 'owner')
  const input = await readValidatedBody(event, settingsUpdateSchema.parse)
  return updateSettings(useDb(event), input, user.id, clientIp(event))
})
