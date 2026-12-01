/**
 * 34 tỉnh/thành phố sau sắp xếp đơn vị hành chính (Nghị quyết 202/2025/QH15, hiệu lực 01/07/2025).
 * Chỉ còn 2 cấp: tỉnh/thành → phường/xã (bỏ cấp quận/huyện).
 */
export const PROVINCES = [
  // 6 thành phố trực thuộc trung ương
  'Hà Nội', 'Hải Phòng', 'Huế', 'Đà Nẵng', 'TP. Hồ Chí Minh', 'Cần Thơ',
  // 28 tỉnh
  'An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp',
  'Gia Lai', 'Hà Tĩnh', 'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lâm Đồng', 'Lạng Sơn', 'Lào Cai',
  'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh',
  'Thái Nguyên', 'Thanh Hóa', 'Tuyên Quang', 'Vĩnh Long',
] as const
