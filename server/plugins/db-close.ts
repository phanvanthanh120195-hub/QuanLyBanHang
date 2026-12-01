import type postgres from 'postgres'

/**
 * Trên Workers (Hyperdrive) mỗi request có 1 client riêng — đóng nó SAU KHI đã trả response
 * (cả khi request lỗi), giữ Worker sống tới lúc đóng xong bằng waitUntil.
 */
export default defineNitroPlugin((nitro) => {
  const close = (event: { context: Record<string, unknown>; waitUntil?: (p: Promise<unknown>) => void }) => {
    const client = event.context.pgClient as postgres.Sql | undefined
    if (!client) return
    event.context.pgClient = undefined
    const done = client.end({ timeout: 5 }).catch(() => {})
    event.waitUntil?.(done)
  }
  nitro.hooks.hook('afterResponse', event => close(event as never))
  nitro.hooks.hook('error', (_err, { event }) => { if (event) close(event as never) })
})
