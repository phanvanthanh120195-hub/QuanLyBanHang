import { idParam } from '#shared/schemas/catalog'
import { getProductImage } from '../../../services/product-image'

/**
 * GET /api/products/:id/image?v=<imageVersion> — trả byte ảnh (Chủ + người bán).
 * URL có version → đổi ảnh là đổi URL, nên cache lâu được; 'private' để proxy/CDN không giữ ảnh sau đăng nhập.
 */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner', 'seller')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  const row = await getProductImage(useDb(event), id)
  const versioned = String(getQuery(event).v ?? '') === String(row.version)
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Content-Length': String(row.data.length),
    'Cache-Control': versioned ? 'private, max-age=31536000, immutable' : 'private, no-cache',
    'X-Content-Type-Options': 'nosniff',
  })
  return row.data
})
