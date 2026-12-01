/** Ảnh sản phẩm: nén trên trình duyệt trước khi gửi (ảnh điện thoại 3–5 MB → ~20–60 KB). */

export interface CompressedImage {
  mime: 'image/webp' | 'image/jpeg'
  /** base64, không có tiền tố data: */
  data: string
  /** object URL để xem trước — nhớ URL.revokeObjectURL khi bỏ */
  url: string
  bytes: number
}

const MAX_SIDE = 480
const MAX_BYTES = 300_000

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality))
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

/** Thu nhỏ cạnh dài ≤ 480px, nền trắng, xuất WebP (Safari cũ không xuất được WebP → JPEG). */
export async function compressImage(file: File): Promise<CompressedImage> {
  if (!file.type.startsWith('image/')) throw new Error('Chỉ chọn file ảnh')
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('Không đọc được ảnh này') })
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()

  let blob = await toBlob(canvas, 'image/webp', 0.82)
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.85)
  if (!blob) throw new Error('Không nén được ảnh')
  if (blob.size > MAX_BYTES) blob = await toBlob(canvas, 'image/jpeg', 0.6)
  if (!blob || blob.size > MAX_BYTES) throw new Error('Ảnh quá lớn sau khi nén')

  return {
    mime: blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
    data: await blobToBase64(blob),
    url: URL.createObjectURL(blob),
    bytes: blob.size,
  }
}

/** URL ảnh sản phẩm (có version → đổi ảnh là đổi URL, không dính cache) */
export function productImageUrl(p: { id: number; imageVersion: number | null }): string | null {
  return p.imageVersion ? `/api/products/${p.id}/image?v=${p.imageVersion}` : null
}
