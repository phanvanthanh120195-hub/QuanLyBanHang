/**
 * Chuẩn hoá chuỗi tiếng Việt để tìm kiếm: bỏ dấu, chữ thường, gộp khoảng trắng.
 * Dùng chung FE (lọc catalog trong máy) và BE (cột products.search_text).
 * "  Nước  Đá Tinh Khiết " → "nuoc da tinh khiet"
 */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Chuỗi `haystack` có chứa `needle` không (không phân biệt dấu, hoa thường). */
export function matchesSearch(haystack: string, needle: string): boolean {
  const n = normalize(needle)
  return n === '' || normalize(haystack).includes(n)
}
