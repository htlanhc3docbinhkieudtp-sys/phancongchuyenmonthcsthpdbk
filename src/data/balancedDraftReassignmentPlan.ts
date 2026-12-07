import { SchoolTimetable, Teacher, TimetableSlot } from '../types';

export type BalancedSubjectKind =
  | 'AI'
  | 'GDDP'
  | 'HDTN_QML'
  | 'HDTN_CD'
  | 'SU'
  | 'DIA'
  | 'SINH'
  | 'HOA'
  | 'VAN'
  | 'TOAN'
  | 'ANH'
  | 'KHTN'
  | 'GDTC';

export interface BalancedDraftTransferRule {
  id: number;
  group: 'A_AI_TK' | 'B_THCSTK' | 'C_THPTDBK' | 'D_THCSDBK';
  className: string;
  subjectKind: BalancedSubjectKind;
  subjectLabel: string;
  fromTeacherId: string;
  altFromTeacherIds?: string[];
  toTeacherId: string;
  startWeek: number;
  reason: string;
}

/**
 * Phương án 80 dòng điều chuyển theo đúng 2 mốc Tuần 19 (52 dòng) & Tuần 28 (28 dòng):
 * - Dời lịch môn Trí tuệ nhân tạo (AI) sang Tuần 19 – Tuần 30 (12 tuần × 1t/tuần = 12t/lớp)
 * - Giữ nguyên 35t HĐTNHN (Chào cờ) Điểm chính & giữ quỹ âm 3 GV Tiếng Anh THPT dự phòng hộ sản
 * - Rút Thầy Cao Văn Tùng khỏi Ôn thi TN (nhận 11CB1 Sinh từ Tuần 28)
 * - Chuyển 12CB3 HĐTNHN (Chuyên đề) ở Tuần 19 từ Thầy Trần Văn Rỡ sang Thầy Lê Cao Toàn
 * - Bảo đảm đúng chuyên môn Sử–Địa–GDCD tại THCS Đốc Binh Kiều
 */
export const BALANCED_DRAFT_TRANSFER_RULES: BalancedDraftTransferRule[] = [
  // =========================================================================
  // ĐỢT 1 — ÁP DỤNG TỪ TUẦN 19 (52 DÒNG)
  // A. Nhóm 1 — Trả 11 lớp Trí tuệ nhân tạo (AI) từ THPT ĐBK về THCS Tân Kiều
  // =========================================================================
  {
    id: 1,
    group: 'A_AI_TK',
    className: '6A7',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-t-13',
    startWeek: 19,
    reason: 'Trả AI về đúng điểm Tân Kiều, Tổ Toán dạy T19–T30 (Cô Trang -> Thầy Tín)',
  },
  {
    id: 2,
    group: 'A_AI_TK',
    className: '6A8',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-t-13',
    startWeek: 19,
    reason: 'Trả AI về đúng điểm Tân Kiều, Tổ Toán dạy T19–T30 (Cô Trang -> Thầy Tín)',
  },
  {
    id: 3,
    group: 'A_AI_TK',
    className: '6A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-khtn-15',
    startWeek: 19,
    reason: 'Trả AI về đúng điểm Tân Kiều, Tổ KHTN dạy T19–T30 (Cô Trang -> Thầy Đình Văn)',
  },
  {
    id: 4,
    group: 'A_AI_TK',
    className: '6A10',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-khtn-15',
    startWeek: 19,
    reason: 'Trả AI về đúng điểm Tân Kiều, Tổ KHTN dạy T19–T30 (Cô Trang -> Thầy Đình Văn)',
  },
  {
    id: 5,
    group: 'A_AI_TK',
    className: '7A7',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-6',
    toTeacherId: 'tch-av-16',
    startWeek: 19,
    reason: 'Trả AI về đúng điểm Tân Kiều, Tin học dạy T19–T30 (Thầy Bền -> Thầy Phước Hậu)',
  },
  {
    id: 6,
    group: 'A_AI_TK',
    className: '7A8',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-6',
    toTeacherId: 'tch-khtn-14',
    startWeek: 19,
    reason: 'Trả AI về đúng điểm Tân Kiều, Tổ KHTN dạy T19–T30 (Thầy Bền -> Cô Phượng)',
  },
  {
    id: 7,
    group: 'A_AI_TK',
    className: '7A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-6',
    toTeacherId: 'tch-khtn-14',
    startWeek: 19,
    reason: 'Trả AI về đúng điểm Tân Kiều, Tổ KHTN dạy T19–T30 (Thầy Bền -> Cô Phượng)',
  },
  {
    id: 8,
    group: 'A_AI_TK',
    className: '9A7',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-khtn-20',
    startWeek: 19,
    reason: 'Cân đối giờ BGH sau +23t Chào cờ & trả về Tân Kiều (Thầy Trí -> Cô Giàu)',
  },
  {
    id: 9,
    group: 'A_AI_TK',
    className: '9A8',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-khtn-20',
    startWeek: 19,
    reason: 'Cân đối giờ BGH sau +23t Chào cờ & trả về Tân Kiều (Thầy Trí -> Cô Giàu)',
  },
  {
    id: 10,
    group: 'A_AI_TK',
    className: '8A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-t-1',
    toTeacherId: 'tch-t-2',
    startWeek: 19,
    reason: 'Trả AI về đúng điểm Tân Kiều, Tổ Toán dạy T19–T30 (Thầy Tới -> Thầy Huy)',
  },
  {
    id: 11,
    group: 'A_AI_TK',
    className: '8A10',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-t-1',
    toTeacherId: 'tch-t-2',
    startWeek: 19,
    reason: 'Trả AI về đúng điểm Tân Kiều, Tổ Toán dạy T19–T30 (Thầy Tới -> Thầy Huy)',
  },

  // =========================================================================
  // B. Nhóm 2 — THCS Tân Kiều (Đợt 1 — Tuần 19)
  // =========================================================================
  {
    id: 12,
    group: 'B_THCSTK',
    className: '9A9',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-ls-16',
    startWeek: 19,
    reason: 'Trả về đúng GVCN lớp 9A9 từ Tuần 19 (Thầy Tặt -> Cô Mỹ Ngân)',
  },
  {
    id: 13,
    group: 'B_THCSTK',
    className: '9A9',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-ls-16',
    startWeek: 19,
    reason: 'Trả về đúng GVCN lớp 9A9 từ Tuần 19 (Thầy Tặt -> Cô Mỹ Ngân)',
  },
  {
    id: 14,
    group: 'B_THCSTK',
    className: '9A10',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-t-13',
    startWeek: 19,
    reason: 'Trả về đúng GVCN lớp 9A10 từ Tuần 19 (Thầy Tặt -> Thầy Tín)',
  },
  {
    id: 15,
    group: 'B_THCSTK',
    className: '7A8',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-bgh-4',
    toTeacherId: 'tch-ls-14',
    startWeek: 19,
    reason: 'Giảm tải BGH từ Tuần 19, giao về Tổ Sử – Địa (Thầy Tòng -> Cô Kim Hà)',
  },
  {
    id: 16,
    group: 'B_THCSTK',
    className: '7A9',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-td-11',
    toTeacherId: 'tch-ls-16',
    startWeek: 19,
    reason: 'Chuyển GDĐP về đúng nhóm Khoa học xã hội từ Tuần 19 (Thầy Chính -> Cô Mỹ Ngân)',
  },
  {
    id: 17,
    group: 'B_THCSTK',
    className: '8A7',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-1',
    startWeek: 19,
    reason: 'Giảm thừa cho Cô Điệp; Thầy Nguyên nhận 8A7 bổ sung giờ thiếu từ Tuần 19',
  },

  // =========================================================================
  // C. Nhóm 3 — THPT Đốc Binh Kiều & điều tiết sang THCS ĐBK (Đợt 1 — Tuần 19)
  // =========================================================================
  {
    id: 18,
    group: 'C_THPTDBK',
    className: '12CB5',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-ls-2',
    startWeek: 19,
    reason: 'Trả về đúng GVCN lớp 12CB5 từ Tuần 19 (Thầy Trí -> Thầy Sơn)',
  },
  {
    id: 19,
    group: 'C_THPTDBK',
    className: '12CB1',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-7',
    toTeacherId: 'tch-bgh-2',
    startWeek: 19,
    reason: 'Bù cân bằng cho Thầy Trí & giảm tải Cô Thơ từ Tuần 19',
  },
  {
    id: 20,
    group: 'C_THPTDBK',
    className: '9A6',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-khtn-12',
    startWeek: 19,
    reason: 'Đưa PHT Trí về 0,0t & trả AI 9A6 về THCS ĐBK (Thầy Trí -> Thầy Hoàng Toàn)',
  },
  {
    id: 21,
    group: 'C_THPTDBK',
    className: '12CB5',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-2',
    toTeacherId: 'tch-t-4',
    startWeek: 19,
    reason: 'Giao môn AI về Tổ Toán từ Tuần 19 (Thầy Sơn -> Thầy Giang)',
  },
  {
    id: 22,
    group: 'C_THPTDBK',
    className: '10CB5',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-9',
    toTeacherId: 'tch-khtn-6',
    startWeek: 19,
    reason: 'Điều tiết cân bằng tải Cô Kiều -> Cô Hiền từ Tuần 19',
  },
  {
    id: 23,
    group: 'C_THPTDBK',
    className: '11CB1',
    subjectKind: 'HOA',
    subjectLabel: 'Hóa học',
    fromTeacherId: 'tch-khtn-7',
    toTeacherId: 'tch-khtn-9',
    startWeek: 19,
    reason: 'Chuyển 11CB1 Hóa từ Tuần 19 cho Cô Kiều (không giao 11/12 cho Thầy Phi)',
  },
  {
    id: 24,
    group: 'C_THPTDBK',
    className: '11CB4',
    subjectKind: 'VAN',
    subjectLabel: 'Ngữ văn',
    fromTeacherId: 'tch-v-1',
    toTeacherId: 'tch-v-4',
    startWeek: 19,
    reason: 'Chuyển 11CB4 Văn từ Tuần 19 sang Thầy Nhịnh (Cô Lắm tăng quỹ ôn TN)',
  },
  {
    id: 25,
    group: 'C_THPTDBK',
    className: '12CB1',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-v-5',
    toTeacherId: 'tch-ls-7',
    startWeek: 19,
    reason: 'Giao GDĐP 12CB1 về Thầy Tuấn từ Tuần 19 (mở quỹ ôn TN Cô Mỹ Ny)',
  },
  {
    id: 26,
    group: 'C_THPTDBK',
    className: '12CB3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-t-5',
    startWeek: 19,
    reason: 'Phụ tiết giúp Thầy Lê Cao Toàn về -0,1t, Thầy Rỡ thêm giờ ôn TN (34t)',
  },
  {
    id: 27,
    group: 'C_THPTDBK',
    className: '6A4',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-t-4',
    startWeek: 19,
    reason: 'Giao AI 6A4 về Tổ Toán THPT từ Tuần 19 (Thầy Rỡ -> Thầy Giang)',
  },
  {
    id: 28,
    group: 'C_THPTDBK',
    className: '6A5',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-khtn-13',
    startWeek: 19,
    reason: 'Rút AI 6A5 về GV THCS ĐBK từ Tuần 19 (Thầy Rỡ -> Cô Thắm)',
  },
  {
    id: 29,
    group: 'C_THPTDBK',
    className: '6A6',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-khtn-10',
    startWeek: 19,
    reason: 'Rút AI 6A6 về GV THCS ĐBK từ Tuần 19 (Thầy Rỡ -> Cô Trần Thị Hậu)',
  },
  {
    id: 30,
    group: 'C_THPTDBK',
    className: '8A1',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-7',
    toTeacherId: 'tch-av-3',
    startWeek: 19,
    reason: 'Rút AI 8A1 về GV THCS ĐBK từ Tuần 19 (Cô Vân Anh -> Cô Mai Khanh)',
  },
  {
    id: 31,
    group: 'C_THPTDBK',
    className: '8A2',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-7',
    toTeacherId: 'tch-av-10',
    startWeek: 19,
    reason: 'Rút AI 8A2 về GV THCS ĐBK từ Tuần 19 (Cô Vân Anh -> Thầy Thanh Hậu)',
  },
  {
    id: 32,
    group: 'C_THPTDBK',
    className: '8A3',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-7',
    toTeacherId: 'tch-khtn-16',
    startWeek: 19,
    reason: 'Rút AI 8A3 về GV THCS ĐBK từ Tuần 19 (Cô Vân Anh -> Cô Cẩm Nhung)',
  },
  {
    id: 33,
    group: 'C_THPTDBK',
    className: '8A4',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-7',
    toTeacherId: 'tch-khtn-11',
    startWeek: 19,
    reason: 'Rút AI 8A4 về GV THCS ĐBK từ Tuần 19 (Cô Vân Anh -> Thầy Lê Thái Phương)',
  },
  {
    id: 34,
    group: 'C_THPTDBK',
    className: '8A5',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-7',
    toTeacherId: 'tch-khtn-22',
    startWeek: 19,
    reason: 'Rút AI 8A5 về GV THCS ĐBK từ Tuần 19 (Cô Vân Anh -> Thầy Trần Phi Hải)',
  },
  {
    id: 35,
    group: 'C_THPTDBK',
    className: '8A6',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-7',
    toTeacherId: 'tch-khtn-18',
    startWeek: 19,
    reason: 'Rút AI 8A6 về GV THCS ĐBK từ Tuần 19 (Cô Vân Anh -> Cô Ngọc Tài)',
  },
  {
    id: 36,
    group: 'C_THPTDBK',
    className: '9A6',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-ls-11',
    startWeek: 19,
    reason: 'Rút GDĐP 9A6 về GV THCS ĐBK từ Tuần 19 (Thầy Rỡ -> Cô Kim Đỉnh)',
  },
  {
    id: 37,
    group: 'C_THPTDBK',
    className: '7A1',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-av-4',
    toTeacherId: 'tch-v-2',
    startWeek: 19,
    reason: 'Rút GDĐP 7A1 về GV THCS ĐBK từ Tuần 19 (Cô Hiền Thi -> Thầy Nghĩa)',
  },
  {
    id: 38,
    group: 'C_THPTDBK',
    className: '7A2',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-t-1',
    toTeacherId: 'tch-v-11',
    startWeek: 19,
    reason: 'Rút GDĐP 7A2 về GV THCS ĐBK từ Tuần 19 (Thầy Tới -> Cô Hoài An)',
  },
  {
    id: 39,
    group: 'C_THPTDBK',
    className: '8A2',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-av-5',
    toTeacherId: 'tch-ls-1',
    startWeek: 19,
    reason: 'Rút GDĐP 8A2 về GV THCS ĐBK nhóm KHXH (Thầy Quốc -> Cô Hồng Thúy)',
  },
  {
    id: 40,
    group: 'C_THPTDBK',
    className: '8A5',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-av-5',
    toTeacherId: 'tch-ls-1',
    startWeek: 19,
    reason: 'Rút GDĐP 8A5 về GV THCS ĐBK nhóm KHXH (Thầy Quốc -> Cô Hồng Thúy)',
  },
  {
    id: 41,
    group: 'C_THPTDBK',
    className: '9A1',
    subjectKind: 'SU',
    subjectLabel: 'Lịch sử',
    fromTeacherId: 'tch-ls-2',
    toTeacherId: 'tch-ls-10',
    startWeek: 19,
    reason: 'Rút 9A1 Sử về đúng chuyên môn Sử THCS từ Tuần 19 (Thầy Sơn -> Thầy Tấn)',
  },

  // =========================================================================
  // D. Nhóm 4 — THCS Đốc Binh Kiều (Đợt 1 — Tuần 19)
  // =========================================================================
  {
    id: 42,
    group: 'D_THCSDBK',
    className: '9A2',
    subjectKind: 'DIA',
    subjectLabel: 'Địa lí',
    fromTeacherId: 'tch-ls-11',
    toTeacherId: 'tch-ls-12',
    startWeek: 19,
    reason: 'Trả lớp 9A2 Địa về lại Cô Nguyễn Thị Lý từ Tuần 19 (Cô Đỉnh -> Cô Lý)',
  },
  {
    id: 43,
    group: 'D_THCSDBK',
    className: '9A3',
    subjectKind: 'DIA',
    subjectLabel: 'Địa lí',
    fromTeacherId: 'tch-ls-11',
    toTeacherId: 'tch-ls-12',
    startWeek: 19,
    reason: 'Trả lớp 9A3 Địa về lại Cô Nguyễn Thị Lý từ Tuần 19 (Cô Đỉnh -> Cô Lý)',
  },
  {
    id: 44,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'DIA',
    subjectLabel: 'Địa lí',
    fromTeacherId: 'tch-ls-7',
    toTeacherId: 'tch-ls-11',
    startWeek: 19,
    reason: 'Trả 7A2 Địa về Cô Đỉnh từ Tuần 19, mở quỹ ôn TN cho Thầy Tuấn',
  },
  {
    id: 45,
    group: 'D_THCSDBK',
    className: '7A3',
    subjectKind: 'DIA',
    subjectLabel: 'Địa lí',
    fromTeacherId: 'tch-ls-7',
    toTeacherId: 'tch-ls-11',
    startWeek: 19,
    reason: 'Trả 7A3 Địa về Cô Đỉnh từ Tuần 19, mở quỹ ôn TN cho Thầy Tuấn',
  },
  {
    id: 46,
    group: 'D_THCSDBK',
    className: '7A4',
    subjectKind: 'DIA',
    subjectLabel: 'Địa lí',
    fromTeacherId: 'tch-ls-7',
    toTeacherId: 'tch-ls-11',
    startWeek: 19,
    reason: 'Trả 7A4 Địa về Cô Đỉnh từ Tuần 19, mở quỹ ôn TN cho Thầy Tuấn',
  },
  {
    id: 47,
    group: 'D_THCSDBK',
    className: '7A3',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-bgh-3',
    toTeacherId: 'tch-ls-13',
    startWeek: 19,
    reason: 'Giảm tải PHT Thảo sang Cô Xe nhóm KHXH từ Tuần 19',
  },
  {
    id: 48,
    group: 'D_THCSDBK',
    className: '7A4',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-bgh-3',
    toTeacherId: 'tch-ls-11',
    startWeek: 19,
    reason: 'Giảm tải PHT Thảo sang Cô Đỉnh từ Tuần 19',
  },
  {
    id: 49,
    group: 'D_THCSDBK',
    className: '7A3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-23',
    toTeacherId: 'tch-t-11',
    startWeek: 19,
    reason: 'Trả về đúng GVCN lớp 7A3 từ Tuần 19 (Cô Cẩm -> Thầy Nguyễn)',
  },
  {
    id: 50,
    group: 'D_THCSDBK',
    className: '9A5',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-khtn-22',
    toTeacherId: 'tch-v-2',
    startWeek: 19,
    reason: 'Chuyển GDĐP về đúng nhóm Khoa học xã hội từ Tuần 19 (Thầy Hải -> Thầy Nghĩa)',
  },
  {
    id: 51,
    group: 'D_THCSDBK',
    className: '9A4',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-11',
    toTeacherId: 'tch-t-12',
    startWeek: 19,
    reason: 'Trả về đúng GVCN lớp 9A4 từ Tuần 19 (Thầy Phương -> Thầy Tài)',
  },
  {
    id: 52,
    group: 'D_THCSDBK',
    className: '8A3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-10',
    toTeacherId: 'tch-ls-13',
    startWeek: 19,
    reason: 'Trả về đúng GVCN lớp 8A3 từ Tuần 19 (Cô Hậu -> Cô Xe)',
  },

  // =========================================================================
  // ĐỢT 2 — ÁP DỤNG TỪ TUẦN 28 (28 DÒNG)
  // =========================================================================
  {
    id: 53,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-11',
    startWeek: 28,
    reason: 'Cô Điệp giảm thừa về -2,0t; Thầy Chính nhận 6A7 về -1,0t từ Tuần 28',
  },
  {
    id: 54,
    group: 'B_THCSTK',
    className: '9A7',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-bgh-4',
    toTeacherId: 'tch-t-2',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 9A7, giảm tải PHT Tòng từ Tuần 28 (Thầy Tòng -> Thầy Huy)',
  },
  {
    id: 55,
    group: 'B_THCSTK',
    className: '8A10',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-t-15',
    startWeek: 28,
    reason: 'Trả trọn HĐTNHN QML 8A10 về GVCN Trần Văn Nhuận từ Tuần 28 (rút Thầy Tiến -3t, Thầy Tặt -5t)',
  },
  {
    id: 56,
    group: 'B_THCSTK',
    className: '8A10',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-t-15',
    startWeek: 28,
    reason: 'Trả trọn HĐTNHN CĐ 8A10 về GVCN Trần Văn Nhuận từ Tuần 28',
  },
  {
    id: 57,
    group: 'B_THCSTK',
    className: '8A8',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-khtn-14',
    startWeek: 28,
    reason: 'Trả trọn HĐTNHN QML 8A8 về GVCN Nguyễn Thị Bích Phượng từ Tuần 28 (rút Thầy Tiến -3t, Thầy Tặt -5t)',
  },
  {
    id: 58,
    group: 'B_THCSTK',
    className: '8A8',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-khtn-14',
    startWeek: 28,
    reason: 'Trả trọn HĐTNHN CĐ 8A8 về GVCN Nguyễn Thị Bích Phượng; Thầy Tiến 0,0t & Thầy Tặt -2,0t từ Tuần 28',
  },
  {
    id: 59,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-25',
    toTeacherId: 'tch-ls-15',
    startWeek: 28,
    reason: 'Trả về đúng GVCN lớp 6A7 từ Tuần 28 (Cô Diễm -> Cô Kim Sang)',
  },
  {
    id: 60,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-25',
    toTeacherId: 'tch-ls-15',
    startWeek: 28,
    reason: 'Cô Diễm về -2,0t; Cô Kim Sang về -1,0t từ Tuần 28',
  },
  {
    id: 61,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-15',
    toTeacherId: 'tch-av-1',
    startWeek: 28,
    reason: 'Chuyển 6A7 Anh từ Tuần 28 (Thầy Thành về -2,0t -> Cô Tuyền)',
  },
  {
    id: 62,
    group: 'B_THCSTK',
    className: '6A9',
    subjectKind: 'VAN',
    subjectLabel: 'Ngữ văn',
    fromTeacherId: 'tch-v-3',
    toTeacherId: 'tch-v-13',
    startWeek: 28,
    reason: 'Chuyển 6A9 Văn từ Tuần 28 (Cô Nhi về -1,0t -> Cô Thảo)',
  },
  {
    id: 63,
    group: 'C_THPTDBK',
    className: '11CB1',
    subjectKind: 'SINH',
    subjectLabel: 'Sinh học',
    fromTeacherId: 'tch-khtn-1',
    toTeacherId: 'tch-khtn-5',
    startWeek: 28,
    reason: 'Cô Huỳnh giao 11CB1 Sinh (+23t) cho Thầy Cao Văn Tùng từ Tuần 28 (Tùng -0,3t, Huỳnh -0,6t)',
  },
  {
    id: 64,
    group: 'C_THPTDBK',
    className: '10CB3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-9',
    toTeacherId: 'tch-t-5',
    startWeek: 28,
    reason: 'Cân bằng tải cho Cô Kiều & Thầy Lê Cao Toàn từ Tuần 28',
  },
  {
    id: 65,
    group: 'C_THPTDBK',
    className: '10CB4',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-9',
    toTeacherId: 'tch-av-9',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 10CB4 từ Tuần 28; Cô Kiều về đúng 0,0t (Cô Kiều -> Cô Diễm)',
  },
  {
    id: 66,
    group: 'C_THPTDBK',
    className: '11CB1',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-4',
    toTeacherId: 'tch-td-2',
    startWeek: 28,
    reason: 'Thầy Ngân 0,0t; Cô Rạng 0,0t từ Tuần 28',
  },
  {
    id: 67,
    group: 'C_THPTDBK',
    className: '7A2',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-1',
    toTeacherId: 'tch-t-9',
    startWeek: 28,
    reason: 'Rút 7A2 Toán về THCS ĐBK từ Tuần 28, mở quỹ ôn TN cho Thầy Tới (Thầy Tới -> Thầy Thái Hùng)',
  },
  {
    id: 68,
    group: 'C_THPTDBK',
    className: '7A4',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-6',
    toTeacherId: 'tch-t-10',
    startWeek: 28,
    reason: 'Rút 7A4 Toán về THCS ĐBK từ Tuần 28, mở quỹ ôn TN cho Thầy L.V.Toàn (Thầy L.V.Toàn -> Thầy Ngoan)',
  },
  {
    id: 69,
    group: 'C_THPTDBK',
    className: '7A5',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-5',
    toTeacherId: 'tch-t-11',
    startWeek: 28,
    reason: 'Rút 7A5 Toán về GV THCS ĐBK từ Tuần 28 (Thầy Lê Cao Toàn -> Thầy Quốc Nguyễn)',
  },
  {
    id: 70,
    group: 'C_THPTDBK',
    className: '6A5',
    subjectKind: 'DIA',
    subjectLabel: 'Địa lí',
    fromTeacherId: 'tch-ls-6',
    toTeacherId: 'tch-ls-11',
    startWeek: 28,
    reason: 'Chuyển 6A5 Địa đúng chuyên môn Địa lí từ Tuần 28 (Thầy Hòa -> Cô Kim Đỉnh)',
  },
  {
    id: 71,
    group: 'C_THPTDBK',
    className: '6A6',
    subjectKind: 'DIA',
    subjectLabel: 'Địa lí',
    fromTeacherId: 'tch-ls-6',
    toTeacherId: 'tch-ls-11',
    startWeek: 28,
    reason: 'Chuyển 6A6 Địa đúng chuyên môn Địa lí từ Tuần 28 (Thầy Hòa -> Cô Kim Đỉnh)',
  },
  {
    id: 72,
    group: 'D_THCSDBK',
    className: '9A4',
    subjectKind: 'DIA',
    subjectLabel: 'Địa lí',
    fromTeacherId: 'tch-ls-11',
    toTeacherId: 'tch-ls-12',
    startWeek: 28,
    reason: 'Trả nốt 9A4 Địa về Cô Lý từ Tuần 28 (đủ bộ 9A2–9A4, Cô Lý -1,0t)',
  },
  {
    id: 73,
    group: 'D_THCSDBK',
    className: '8A6',
    subjectKind: 'SU',
    subjectLabel: 'Lịch sử',
    fromTeacherId: 'tch-ls-10',
    toTeacherId: 'tch-ls-9',
    startWeek: 28,
    reason: 'Cân bằng tổ Sử từ Tuần 28: Thầy Tấn -1,0t, Cô The -0,34t',
  },
  {
    id: 74,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-23',
    toTeacherId: 'tch-av-13',
    startWeek: 28,
    reason: 'Trả về đúng GVCN lớp 7A2 từ Tuần 28 (Cô Cẩm -> Thầy Lộc)',
  },
  {
    id: 75,
    group: 'D_THCSDBK',
    className: '7A4',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-23',
    toTeacherId: 'tch-td-6',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 7A4 từ Tuần 28; Cô Cẩm về -1,0t (Cô Cẩm -> Thầy Ngọc Ẩn)',
  },
  {
    id: 76,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'KHTN',
    subjectLabel: 'Khoa học tự nhiên',
    fromTeacherId: 'tch-khtn-4',
    toTeacherId: 'tch-khtn-12',
    startWeek: 28,
    reason: 'Giảm thừa cho Cô Hiếu về -1,0t từ Tuần 28 (Cô Hiếu -> Thầy Hoàng Toàn)',
  },
  {
    id: 77,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-12',
    toTeacherId: 'tch-av-10',
    startWeek: 28,
    reason: 'Giảm thừa cho Cô Thùy Dương về -1,0t từ Tuần 28 (Cô Dương -> Thầy Thanh Hậu)',
  },
  {
    id: 78,
    group: 'D_THCSDBK',
    className: '6A1',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-3',
    toTeacherId: 'tch-t-9',
    startWeek: 28,
    reason: 'Giảm thừa cho Cô Lang về -1,0t từ Tuần 28 (Cô Lang -> Thầy Thái Hùng)',
  },
  {
    id: 79,
    group: 'D_THCSDBK',
    className: '6A2',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-8',
    toTeacherId: 'tch-t-10',
    startWeek: 28,
    reason: 'Giảm thừa cho Cô Bình về -1,0t từ Tuần 28 (Cô Bình -> Thầy Ngoan)',
  },
  {
    id: 80,
    group: 'D_THCSDBK',
    className: '7A1',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-av-14',
    toTeacherId: 'tch-t-10',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 7A1 từ Tuần 28; Cô Phướng 0,0t (Cô Phướng -> Thầy Ngoan)',
  },
];

export function matchSlotForBalancedSubjectKind(
  slot: TimetableSlot,
  kind: BalancedSubjectKind
): boolean {
  const sId = (slot.subjectId || '').toLowerCase();
  const sName = (slot.subjectName || '').toLowerCase().trim();

  switch (kind) {
    case 'AI':
      return sId === 'sub-ai' || sName.includes('trí tuệ');
    case 'GDDP':
      return sId === 'sub-gddp' || sName.includes('địa phương') || sName.includes('gdđp');
    case 'HDTN_QML':
      return sName.includes('quy mô lớp');
    case 'HDTN_CD':
      return (
        (sId.includes('hdtn') || sName.includes('hđtn') || sName.includes('trải nghiệm')) &&
        sName.includes('chuyên đề')
      );
    case 'SU':
      return sId === 'sub-su' || sName === 'lịch sử';
    case 'DIA':
      if (
        sName === 'lịch sử và địa lí' ||
        sId === 'sub-lsdl' ||
        sId === 'sub-lsdl-cs'
      ) {
        return false;
      }
      return sId === 'sub-dia' || sName === 'địa lí' || sName === 'địa lý';
    case 'SINH':
      return sId === 'sub-sinh' || sName === 'sinh học';
    case 'HOA':
      return sId === 'sub-hoa' || sName === 'hóa học';
    case 'VAN':
      return sId === 'sub-van' || sName === 'ngữ văn';
    case 'TOAN':
      return sId === 'sub-toan' || sName === 'toán học' || sName === 'toán';
    case 'ANH':
      return sId === 'sub-anh' || sName === 'tiếng anh';
    case 'KHTN':
      return sId === 'sub-khtn-cs' || sName === 'khoa học tự nhiên';
    case 'GDTC':
      return sId === 'sub-gdtc' || sName === 'giáo dục thể chất' || sName === 'gdtc';
  }
}

export function applyBalancedReassignmentRulesToDraftWeeks(
  baseDraft: Record<number, SchoolTimetable>,
  teachers: Teacher[]
): Record<number, SchoolTimetable> {
  const teacherById = new Map<string, Teacher>(teachers.map((t) => [t.id, t]));
  const result: Record<number, SchoolTimetable> = {};

  for (let w = 1; w <= 35; w++) {
    const tbl = baseDraft[w];
    if (!tbl || !tbl.slots) continue;

    const activeRules = BALANCED_DRAFT_TRANSFER_RULES.filter((r) => w >= r.startWeek);
    if (activeRules.length === 0) {
      result[w] = tbl;
      continue;
    }

    const updatedSlots = tbl.slots.map((slot) => {
      for (const rule of activeRules) {
        const matchesSourceTeacher =
          slot.teacherId === rule.fromTeacherId ||
          (rule.altFromTeacherIds?.includes(slot.teacherId || '') ?? false);

        if (
          slot.className === rule.className &&
          matchesSourceTeacher &&
          matchSlotForBalancedSubjectKind(slot, rule.subjectKind)
        ) {
          const targetTeacher = teacherById.get(rule.toTeacherId);
          if (targetTeacher) {
            return {
              ...slot,
              teacherId: targetTeacher.id,
              teacherName: targetTeacher.name,
              teacherCode: targetTeacher.code,
            };
          }
        }
      }
      return slot;
    });

    result[w] = {
      ...tbl,
      slots: updatedSlots,
      updatedAt: Date.now(),
    };
  }

  return result;
}

export function applyBalancedAiMapOverrides(
  baseAiMap: Record<string, string>
): Record<string, string> {
  const next = { ...baseAiMap };
  for (const rule of BALANCED_DRAFT_TRANSFER_RULES) {
    if (rule.subjectKind === 'AI') {
      next[rule.className] = rule.toTeacherId;
    }
  }
  return next;
}

export function applyBalancedGddpMapOverrides(
  baseGddpMap: Record<string, string>
): Record<string, string> {
  const next = { ...baseGddpMap };
  for (const rule of BALANCED_DRAFT_TRANSFER_RULES) {
    if (rule.subjectKind === 'GDDP') {
      next[rule.className] = rule.toTeacherId;
    }
  }
  return next;
}
