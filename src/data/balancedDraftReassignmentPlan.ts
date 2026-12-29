import { SchoolTimetable, Teacher, TimetableSlot } from '../types';

export type BalancedSubjectKind =
  | 'AI'
  | 'GDDP'
  | 'HDTN_QML'
  | 'HDTN_CD'
  | 'SU'
  | 'DIA'
  | 'SINH'
  | 'SINH_KHTN'
  | 'HOA'
  | 'VAN'
  | 'TOAN'
  | 'ANH'
  | 'KHTN'
  | 'GDTC'
  | 'MYTHUAT'
  | 'AMNHAC';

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
  endWeek?: number;
  onlyWeeks?: number[];
  reason: string;
}

/**
 * Phương án Dự thảo HK2 tối ưu V5.3 — 80 dòng điều chuyển (0 / 101 GV thừa giờ):
 * - Đợt 1 — Tuần 19 (25 dòng): 0 đổi GVCN, 0 đổi môn kiểm tra tập trung; rút 22/34 dòng chéo THPT → THCS (thêm 8A1–8A3 AI về nội bộ THCS ĐBK)
 * - Đợt 2 — Tuần 28 (37 dòng): gom trọn các môn chính & HĐTNHN (Toán 6A1/6A2, GDTC 6A7/6A8/8A7/9A1/9A2, Sinh 9A3–9A6, Anh 7A2/6A7, trọn 8 tuần 8A7–8A10 không chia lẻ 5t+3t)
 * - Đổi GDTC (Lê Văn Nguyên ↔ Lê Ngọc Ẩn từ T28, cân đúng 32t ↔ 32t): thầy Nguyên (thoái hóa cột sống) không dạy 6A7/6A8 ở Tân Kiều; thầy Ẩn thay 6A7/6A8 từ Cô Điệp, đổi lại thầy Nguyên nhận 9A1/9A2 tại THCS ĐBK
 * - Không dạy chéo Ngữ văn 6A9: Cô Vân Nhi -> Cô Nguyễn Hiền Vi (cùng điểm THCS Tân Kiều, gom 6A7/6A8/6A9) từ T29 (7 tuần = 28t, đúng 0,0t); Thầy Nghĩa giữ 100% tại THCS ĐBK
 * - Riêng Mỹ thuật & Âm nhạc (4 dòng từ T30, 12t/môn): không thi CK2, cân đúng 0,0t / -2,0t (chênh +12t vs -14t không chia hết cho bội 8t của Tuần 28)
 * - Nghỉ hộ sản Cô Lê Thị Ngọc Tuyền (tch-av-1, THCS Tân Kiều) từ Tuần 30 (05/04/2027 – 15/05/2027, 6 tuần): Thầy Lê Thanh Cường (6A8, 6A9, 8A9 = 54t), Thầy Ngô Bảo Quốc (6A10 = 18t), Cô Nguyễn Thị Vân Anh (8A7 = 18t) + Thầy Lê Phước Hậu (6A9 AI = 1t T30); miễn ĐM & kiêm nhiệm TT T30–T35
 * - Thầy Nguyễn Trung Hiếu (tch-av-2, THPT ĐBK): thôi kiêm nhiệm CNTT (3t/tuần) từ Tuần 19 (chỉ trong Dự thảo), bù 4 lớp AI 100% tại điểm chính THPT (12CB5, 12CB4, 11CB4, 10CB5 = +48t), không xuống THCS/Tân Kiều
 * - Quỹ Phụ đạo HS12 (17 GV): 600t gốc → 525t (-75t / -12,5%), khống chế đúng trần 24t/suất (không ai vượt 48t), giải phóng tối đa GV lớp 12 khỏi môn phụ
 */
export const BALANCED_DRAFT_TRANSFER_RULES: BalancedDraftTransferRule[] = [
  // =========================================================================
  // ĐỢT 1 — ÁP DỤNG TỪ TUẦN 19 (25 DÒNG | 0 MÔN THI TẬP TRUNG | 0 GVCN ĐỔI)
  // A. Rút THPT → THCS Tân Kiều (10/14 dòng chéo = 127t)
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
    reason: 'Rút AI 6A7 về đúng điểm Tân Kiều (Cô Trang -> Thầy Tín, -15 -> -3)',
  },
  {
    id: 2,
    group: 'A_AI_TK',
    className: '6A8',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-ls-14',
    startWeek: 19,
    reason: 'Rút AI 6A8 về đúng điểm Tân Kiều (Cô Trang -> Cô Kim Hà, -15 -> -3)',
  },
  {
    id: 3,
    group: 'A_AI_TK',
    className: '6A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-av-1',
    startWeek: 19,
    endWeek: 29,
    reason: 'Đổi chéo AI 6A9 ↔ 9A8 theo nguyện vọng Cô Giàu (GVCN 9A8): AI 6A9 chuyển Cô Tuyền T19–T29 (11t), T30 nghỉ hộ sản -> Thầy Phước Hậu (1t)',
  },
  {
    id: 4,
    group: 'A_AI_TK',
    className: '6A10',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-khtn-21',
    startWeek: 19,
    reason: 'Rút AI 6A10 về đúng điểm Tân Kiều (Cô Trang -> Cô Lụa, -15 -> -3)',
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
    reason: 'Rút AI 7A7 về đúng điểm Tân Kiều (Thầy Bền -> Thầy Phước Hậu, -14 -> -2)',
  },
  {
    id: 6,
    group: 'A_AI_TK',
    className: '8A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-t-1',
    toTeacherId: 'tch-t-2',
    startWeek: 19,
    reason: 'Rút AI 8A9 về đúng điểm Tân Kiều (Thầy Tới -> Thầy Huy, -28 -> -16)',
  },
  {
    id: 7,
    group: 'A_AI_TK',
    className: '8A10',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-t-1',
    toTeacherId: 'tch-t-2',
    startWeek: 19,
    reason: 'Rút AI 8A10 về đúng điểm Tân Kiều (Thầy Tới -> Thầy Huy, -16 -> -4)',
  },
  {
    id: 8,
    group: 'A_AI_TK',
    className: '9A7',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-t-14',
    startWeek: 19,
    reason: 'Rút AI 9A7 về đúng điểm Tân Kiều (Thầy Trí -> Cô Huỳnh Nga, -15 -> -3)',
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
    reason: 'Chốt nguyện vọng Cô Đinh Thị Giàu (GVCN 9A8): dạy trọn AI 9A8 T19–T35 (12t, đổi ngang 12t ↔ 12t với AI 6A9)',
  },
  {
    id: 10,
    group: 'A_AI_TK',
    className: '9A9',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-khtn-3',
    toTeacherId: 'tch-ls-16',
    startWeek: 19,
    reason: 'Rút GDĐP 9A9 về đúng điểm Tân Kiều (Thầy Thùy -> Cô Mỹ Ngân, -29 -> -10)',
  },

  // =========================================================================
  // B. Rút THPT → THCS Đốc Binh Kiều (9/20 dòng chéo = 129t)
  // =========================================================================
  {
    id: 11,
    group: 'C_THPTDBK',
    className: '6A4',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-khtn-10',
    startWeek: 19,
    reason: 'Rút AI 6A4 về THCS ĐBK (Thầy Rỡ -> Cô Trần Thị Hậu, -16,7 -> -4,7)',
  },
  {
    id: 12,
    group: 'C_THPTDBK',
    className: '6A5',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-khtn-13',
    startWeek: 19,
    reason: 'Rút AI 6A5 về THCS ĐBK (Thầy Rỡ -> Cô Thắm, -17,7 -> -5,7)',
  },
  {
    id: 13,
    group: 'C_THPTDBK',
    className: '6A6',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-khtn-22',
    startWeek: 19,
    reason: 'Rút AI 6A6 về THCS ĐBK (Thầy Rỡ -> Thầy Phi Hải, -17 -> -5)',
  },
  {
    id: 14,
    group: 'C_THPTDBK',
    className: '9A4',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-t-12',
    startWeek: 19,
    reason: 'Hoán đổi ngang 12t ↔ 12t theo chỉ đạo: Thầy Nguyễn Văn Tài nhận AI 9A4 (giao AI 9A6 cho Thầy Phương)',
  },
  {
    id: 15,
    group: 'C_THPTDBK',
    className: '9A5',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-t-12',
    startWeek: 19,
    reason: 'Rút AI 9A5 về THCS ĐBK (Thầy Trí -> Thầy Văn Tài, -28 -> -16)',
  },
  {
    id: 16,
    group: 'C_THPTDBK',
    className: '9A6',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-khtn-11',
    startWeek: 19,
    reason: 'Hoán đổi ngang 12t ↔ 12t theo chỉ đạo: Thầy Lê Thái Phương nhận AI 9A6 (giao AI 9A4 cho Thầy Tài)',
  },
  {
    id: 17,
    group: 'C_THPTDBK',
    className: '7A1',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-av-4',
    toTeacherId: 'tch-ls-11',
    startWeek: 19,
    reason: 'Rút GDĐP 7A1 về THCS ĐBK (Cô Hiền Thi -> Cô Kim Đỉnh, -41 -> -22)',
  },
  {
    id: 18,
    group: 'C_THPTDBK',
    className: '7A2',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-t-1',
    toTeacherId: 'tch-ls-12',
    startWeek: 19,
    reason: 'Rút GDĐP 7A2 về THCS ĐBK (Thầy Tới -> Cô Lý, -20 -> -1)',
  },
  {
    id: 19,
    group: 'C_THPTDBK',
    className: '9A6',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-ls-13',
    startWeek: 19,
    reason: 'Rút GDĐP 9A6 về THCS ĐBK (Thầy Rỡ -> Cô Xe, -24,7 -> -5,7)',
  },

  // =========================================================================
  // C. Điều tiết nội bộ Tuần 19 (5 dòng)
  // =========================================================================
  {
    id: 20,
    group: 'C_THPTDBK',
    className: '12CB1',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN',
    fromTeacherId: 'tch-khtn-7',
    toTeacherId: 'tch-bgh-2',
    startWeek: 19,
    reason: 'Giảm tải Cô Thơ (+69,2 -> +35,2), bù giờ PHT Trí sau khi rút 5/5 AI',
  },
  {
    id: 21,
    group: 'D_THCSDBK',
    className: '7A3',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-bgh-3',
    toTeacherId: 'tch-ls-12',
    startWeek: 19,
    reason: 'Chốt Ý kiến 1 & 7: Cô Nguyễn Thị Lý nhận GDĐP 7A3 (19t) thay vì dạy AI 8A3',
  },
  {
    id: 22,
    group: 'D_THCSDBK',
    className: '7A4',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-bgh-3',
    toTeacherId: 'tch-ls-11',
    startWeek: 19,
    reason: 'Giảm tải PHT Thảo sang Cô Kim Đỉnh từ Tuần 19 (-22 -> -3)',
  },
  {
    id: 23,
    group: 'D_THCSDBK',
    className: '7A3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-23',
    toTeacherId: 'tch-t-11',
    startWeek: 19,
    reason: 'Trả về đúng GVCN 7A3 (Cô Cẩm -> Thầy Quốc Nguyễn, -28 -> -11)',
  },
  {
    id: 24,
    group: 'B_THCSTK',
    className: '7A8',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-bgh-4',
    toTeacherId: 'tch-khtn-14',
    startWeek: 19,
    reason: 'Giảm tải PHT Tòng sang Cô Bích Phượng từ Tuần 19 (-22 -> -3)',
  },
  {
    id: 25,
    group: 'B_THCSTK',
    className: '7A9',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-td-11',
    toTeacherId: 'tch-khtn-14',
    startWeek: 19,
    reason: 'Chuyển GDĐP 7A9 (T19–T28, 19t) để Thầy Chính nhận trọn 8A7 GDTC ở Tuần 28 (-17,0t); Cô Bích Phượng nhận thêm',
  },

  // =========================================================================
  // ĐỢT 2 — TỪ TUẦN 28 (36 DÒNG Ở T28 + 4 DÒNG MỸ THUẬT/ÂM NHẠC T30)
  // 1) THPT ĐBK & GDTC (5 dòng, T28)
  // =========================================================================
  {
    id: 26,
    group: 'C_THPTDBK',
    className: '12CB5',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-ls-2',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 12CB5 (Thầy Trí -> Thầy Sơn, giảm TN về 0,0t)',
  },
  {
    id: 27,
    group: 'C_THPTDBK',
    className: '11CB1',
    subjectKind: 'HOA',
    subjectLabel: 'Hóa học',
    fromTeacherId: 'tch-khtn-7',
    toTeacherId: 'tch-khtn-9',
    startWeek: 19,
    reason: 'Chuyển sớm Hóa 11CB1 từ Tuần 19 (Cô Thơ -> Cô Kiều) để nâng phụ đạo HS12 cô Thơ lên 24t',
  },
  {
    id: 28,
    group: 'C_THPTDBK',
    className: '10CB3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN',
    fromTeacherId: 'tch-khtn-9',
    toTeacherId: 'tch-t-5',
    startWeek: 19,
    reason: 'Đẩy sớm HĐTNHN 10CB3 sang Tuần 19 (Cô Kiều -> Thầy Lê Cao Toàn) cân bằng sau khi nhận Hóa 11CB1 từ T19',
  },
  {
    id: 29,
    group: 'C_THPTDBK',
    className: '10CB4',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN',
    fromTeacherId: 'tch-khtn-9',
    toTeacherId: 'tch-khtn-6',
    startWeek: 19,
    reason: 'Đẩy sớm HĐTNHN 10CB4 sang Tuần 19 (Cô Kiều -> Cô Trần Thị Ngọc Hiền) cân bằng sau khi nhận Hóa 11CB1 từ T19',
  },
  {
    id: 30,
    group: 'C_THPTDBK',
    className: '11CB1',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-4',
    toTeacherId: 'tch-td-1',
    startWeek: 28,
    reason: 'Thầy Ngân về -4,0t; Thầy Nguyên nhận GDTC 11CB1 từ Tuần 28',
  },

  // =========================================================================
  // 2) THCS ĐBK — HĐTNHN (4 dòng, T28)
  // =========================================================================
  {
    id: 31,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-23',
    toTeacherId: 'tch-av-13',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 7A2 (Cô Cẩm -> Thầy Lộc, -18 -> -10)',
  },
  {
    id: 32,
    group: 'D_THCSDBK',
    className: '7A4',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-23',
    toTeacherId: 'tch-ls-1',
    startWeek: 28,
    reason: 'Cô Cẩm về -5,0t; Cô Hồng Thúy về -10,0t từ Tuần 28',
  },
  {
    id: 33,
    group: 'D_THCSDBK',
    className: '7A1',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-av-14',
    toTeacherId: 'tch-ls-10',
    startWeek: 28,
    reason: 'Cô Phướng về 0,0t; Thầy Nguyễn Quốc Tân về -10,0t từ Tuần 28',
  },
  {
    id: 34,
    group: 'D_THCSDBK',
    className: '6A6',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-24',
    toTeacherId: 'tch-khtn-16',
    startWeek: 28,
    reason: 'Chốt Ý kiến 4 (Tổ KHTN): Cô Cẩm Nhung nhận HĐTNHN CĐ 6A6 (8t) từ Tuần 28',
  },

  // =========================================================================
  // 3) THCS Tân Kiều — HĐTNHN (15 dòng, T28 — trọn 8 tuần mỗi lớp, không chia lẻ)
  // =========================================================================
  {
    id: 35,
    group: 'B_THCSTK',
    className: '9A7',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-bgh-4',
    toTeacherId: 'tch-t-15',
    startWeek: 28,
    reason: 'Thầy Tòng giảm tải; Thầy Nhuận về đúng 0,0t từ Tuần 28',
  },
  {
    id: 36,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-25',
    toTeacherId: 'tch-ls-15',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 6A7 (Cô Diễm -> Cô Kim Sang)',
  },
  {
    id: 37,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-25',
    toTeacherId: 'tch-ls-15',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 6A7 (Cô Diễm -> Cô Kim Sang)',
  },
  {
    id: 38,
    group: 'B_THCSTK',
    className: '8A7',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-t-2',
    startWeek: 28,
    reason: 'Trọn 8 tuần T28–T35 (gồm 5t lịch Thầy Tặt + 3t lịch Thầy Tiến) -> Thầy Trần Quốc Huy (nhường suất cho Cô Hiền Vi nhận Ngữ văn 6A9 cùng điểm TK)',
  },
  {
    id: 39,
    group: 'B_THCSTK',
    className: '8A7',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-t-2',
    startWeek: 28,
    reason: 'Trọn 8 tuần T28–T35 (gồm 5t lịch Thầy Tặt + 3t lịch Thầy Tiến) -> Thầy Trần Quốc Huy (nhường suất cho Cô Hiền Vi nhận Ngữ văn 6A9 cùng điểm TK)',
  },
  {
    id: 40,
    group: 'B_THCSTK',
    className: '8A9',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-ls-16',
    startWeek: 28,
    reason: 'Chốt Ý kiến 6: Đổi chéo 8A8 ↔ 8A9 -> Cô Mỹ Ngân nhận HĐTNHN QML 8A9 (8t)',
  },
  {
    id: 41,
    group: 'B_THCSTK',
    className: '8A9',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-ls-16',
    startWeek: 28,
    reason: 'Chốt Ý kiến 6: Đổi chéo 8A8 ↔ 8A9 -> Cô Mỹ Ngân nhận HĐTNHN CĐ 8A9 (8t)',
  },
  {
    id: 42,
    group: 'B_THCSTK',
    className: '8A8',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-khtn-14',
    startWeek: 28,
    reason: 'Chốt Ý kiến 6: Cô Bích Phượng (GVCN 8A8) nhận đúng lớp CN HĐTNHN QML 8A8 (8t)',
  },
  {
    id: 43,
    group: 'B_THCSTK',
    className: '8A8',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-khtn-14',
    startWeek: 28,
    reason: 'Chốt Ý kiến 6: Cô Bích Phượng (GVCN 8A8) nhận đúng lớp CN HĐTNHN CĐ 8A8 (8t)',
  },
  {
    id: 44,
    group: 'B_THCSTK',
    className: '8A10',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-khtn-19',
    startWeek: 28,
    reason: 'Trọn 8 tuần T28–T35 (gồm 5t lịch Thầy Tặt + 3t lịch Thầy Tiến) -> Cô Trần Kim Phương',
  },
  {
    id: 45,
    group: 'B_THCSTK',
    className: '8A10',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-khtn-19',
    startWeek: 28,
    reason: 'Trọn 8 tuần T28–T35 (gồm 5t lịch Thầy Tặt + 3t lịch Thầy Tiến) -> Cô Trần Kim Phương',
  },
  {
    id: 46,
    group: 'B_THCSTK',
    className: '7A8',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-khtn-15',
    startWeek: 28,
    reason: 'Thầy Tặt -> Thầy Võ Ngọc Đình Văn từ Tuần 28',
  },
  {
    id: 47,
    group: 'B_THCSTK',
    className: '7A8',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-khtn-19',
    startWeek: 28,
    reason: 'Thầy Tặt -> Cô Trần Kim Phương từ Tuần 28',
  },
  {
    id: 48,
    group: 'B_THCSTK',
    className: '7A9',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-bgh-4',
    startWeek: 28,
    reason: 'Thầy Tặt -> PHT Nguyễn Thanh Tòng từ Tuần 28',
  },
  {
    id: 49,
    group: 'B_THCSTK',
    className: '7A9',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-v-13',
    startWeek: 28,
    reason: 'Thầy Tặt -> Cô Thảo từ Tuần 28',
  },

  // =========================================================================
  // 4) Môn kiểm tra tập trung & GDTC — gom trọn từ Tuần 28 (12 dòng, KHÔNG T29/T33)
  // =========================================================================
  {
    id: 51,
    group: 'D_THCSDBK',
    className: '9A4',
    subjectKind: 'SINH_KHTN',
    subjectLabel: 'Sinh học (KHTN)',
    fromTeacherId: 'tch-khtn-4',
    toTeacherId: 'tch-khtn-17',
    startWeek: 28,
    reason: 'Cô Hiếu -> Cô Nguyễn Kim Ngân từ Tuần 28',
  },
  {
    id: 52,
    group: 'D_THCSDBK',
    className: '9A5',
    subjectKind: 'SINH_KHTN',
    subjectLabel: 'Sinh học (KHTN)',
    fromTeacherId: 'tch-khtn-4',
    toTeacherId: 'tch-khtn-18',
    startWeek: 28,
    reason: 'Cô Hiếu -> Cô Hồ Thị Ngọc Tài từ Tuần 28',
  },
  {
    id: 54,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-12',
    toTeacherId: 'tch-av-4',
    startWeek: 19,
    reason: 'Chốt nguyện vọng Cô Hiền Thi: chỉ dạy 1 điểm THCS (ĐBK - 7A2 Anh) và bắt đầu đều đặn từ Tuần 19 (18t/tuần cả HK2, không dồn tiết T28)',
  },
  {
    id: 55,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-15',
    toTeacherId: 'tch-av-10',
    startWeek: 28,
    reason: 'Thầy Thành -> Thầy Thanh Hậu từ Tuần 28',
  },
  {
    id: 56,
    group: 'D_THCSDBK',
    className: '6A1',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-3',
    toTeacherId: 'tch-t-9',
    startWeek: 28,
    reason: 'Trọn 8 tuần T28–T35 (32t): Cô Lang -> Thầy Nguyễn Thái Hùng',
  },
  {
    id: 57,
    group: 'D_THCSDBK',
    className: '6A2',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-8',
    toTeacherId: 'tch-t-10',
    startWeek: 28,
    reason: 'Trọn 8 tuần T28–T35 (32t): Cô Bình -> Thầy Nguyễn Văn Ngoan',
  },
  {
    id: 58,
    group: 'B_THCSTK',
    className: '6A9',
    subjectKind: 'VAN',
    subjectLabel: 'Ngữ văn',
    fromTeacherId: 'tch-v-3',
    toTeacherId: 'tch-v-tk-vi',
    startWeek: 29,
    reason: 'Cùng điểm THCS Tân Kiều (0 dạy chéo), 7 tuần T29–T35 (28t): Cô Vân Nhi -> Cô Nguyễn Hiền Vi (gom 6A7/6A8/6A9, đúng 0,0t); Thầy Nghĩa giữ 100% tại ĐBK',
  },
  {
    id: 59,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-6',
    startWeek: 28,
    reason: 'Trọn 8 tuần T28–T35 (16t): Cô Điệp -> Thầy Lê Ngọc Ẩn (thay Thầy Nguyên bị thoái hóa cột sống)',
  },
  {
    id: 60,
    group: 'B_THCSTK',
    className: '6A8',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-6',
    startWeek: 28,
    reason: 'Trọn 8 tuần T28–T35 (16t): Cô Điệp -> Thầy Lê Ngọc Ẩn (thay Thầy Nguyên bị thoái hóa cột sống)',
  },
  {
    id: 61,
    group: 'B_THCSTK',
    className: '8A7',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-11',
    startWeek: 28,
    reason: 'Trọn 8 tuần T28–T35 (16t): Cô Điệp -> Thầy Lê Văn Chính',
  },

  // =========================================================================
  // 5) Mỹ thuật & Âm nhạc (4 dòng từ T30 — không thi CK2, chênh +12t vs -14t)
  // =========================================================================
  {
    id: 62,
    group: 'D_THCSDBK',
    className: '6A1',
    subjectKind: 'MYTHUAT',
    subjectLabel: 'Mỹ thuật',
    fromTeacherId: 'tch-td-5',
    toTeacherId: 'tch-td-10',
    startWeek: 30,
    reason: '6 tuần T30–T35: Thầy Đạt -> Cô Mỹ Quốc (không thi CK2, cân đúng 0,0t / -2,0t)',
  },
  {
    id: 63,
    group: 'D_THCSDBK',
    className: '6A2',
    subjectKind: 'MYTHUAT',
    subjectLabel: 'Mỹ thuật',
    fromTeacherId: 'tch-td-5',
    toTeacherId: 'tch-td-10',
    startWeek: 30,
    reason: '6 tuần T30–T35: Thầy Đạt -> Cô Mỹ Quốc (không thi CK2, cân đúng 0,0t / -2,0t)',
  },
  {
    id: 64,
    group: 'D_THCSDBK',
    className: '6A1',
    subjectKind: 'AMNHAC',
    subjectLabel: 'Âm nhạc',
    fromTeacherId: 'tch-td-9',
    toTeacherId: 'tch-td-12',
    startWeek: 30,
    reason: '6 tuần T30–T35: Cô Tuyết Xanh -> Thầy Anh Văn (không thi CK2, cân đúng 0,0t / -2,0t)',
  },
  {
    id: 65,
    group: 'D_THCSDBK',
    className: '6A2',
    subjectKind: 'AMNHAC',
    subjectLabel: 'Âm nhạc',
    fromTeacherId: 'tch-td-9',
    toTeacherId: 'tch-td-12',
    startWeek: 30,
    reason: '6 tuần T30–T35: Cô Tuyết Xanh -> Thầy Anh Văn (không thi CK2, cân đúng 0,0t / -2,0t)',
  },

  // =========================================================================
  // 6) Nghỉ hộ sản Cô Lê Thị Ngọc Tuyền (tch-av-1) từ Tuần 30 (05/04/2027 – 15/05/2027, 6 tuần)
  //    5 lớp Tiếng Anh (90t) giao đúng nhóm 3 GV dự phòng hộ sản + AI 9A8 (1t T30) giao Thầy Phước Hậu
  // =========================================================================
  {
    id: 66,
    group: 'B_THCSTK',
    className: '6A8',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-1',
    toTeacherId: 'tch-bgh-1',
    startWeek: 30,
    reason: 'Dạy thay nghỉ hộ sản Cô Tuyền (6 tuần T30–T35, 18t): 6A8 -> Thầy Lê Thanh Cường (HT, chuyên môn Tiếng Anh, thôi dạy AI)',
  },
  {
    id: 67,
    group: 'B_THCSTK',
    className: '6A9',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-1',
    toTeacherId: 'tch-bgh-1',
    startWeek: 30,
    reason: 'Dạy thay nghỉ hộ sản Cô Tuyền (6 tuần T30–T35, 18t): 6A9 -> Thầy Lê Thanh Cường (HT, chuyên môn Tiếng Anh, thôi dạy AI)',
  },
  {
    id: 68,
    group: 'B_THCSTK',
    className: '6A10',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-1',
    toTeacherId: 'tch-av-5',
    startWeek: 30,
    reason: 'Dạy thay nghỉ hộ sản Cô Tuyền (6 tuần T30–T35, 18t): 6A10 -> Thầy Ngô Bảo Quốc (nhận trọn 3 lớp khối 6)',
  },
  {
    id: 69,
    group: 'B_THCSTK',
    className: '8A7',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-1',
    toTeacherId: 'tch-av-7',
    startWeek: 30,
    reason: 'Dạy thay nghỉ hộ sản Cô Tuyền (6 tuần T30–T35, 18t): 8A7 -> Cô Nguyễn Thị Vân Anh (đã hết chế độ con nhỏ từ T18)',
  },
  {
    id: 70,
    group: 'B_THCSTK',
    className: '8A9',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-1',
    toTeacherId: 'tch-bgh-1',
    startWeek: 30,
    reason: 'Dạy thay nghỉ hộ sản Cô Tuyền (6 tuần T30–T35, 18t): 8A9 -> Thầy Lê Thanh Cường (HT, giúp Cô Hiền Thi chỉ còn dạy 1 điểm THCS ĐBK)',
  },
  {
    id: 71,
    group: 'A_AI_TK',
    className: '6A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    altFromTeacherIds: ['tch-av-1'],
    toTeacherId: 'tch-av-16',
    startWeek: 30,
    endWeek: 30,
    reason: 'Dạy thay nghỉ hộ sản Cô Tuyền tuần cuối AI (T30, 1t): 6A9 AI -> Thầy Lê Phước Hậu (cùng điểm THCS Tân Kiều & Tổ Ngoại ngữ - Tin học)',
  },

  // =========================================================================
  // 7) V5.2 — Thầy Nguyễn Trung Hiếu thôi CNTT từ Tuần 19 (bù 4 lớp AI 100% tại THPT ĐBK)
  //    & rút thêm 3 lớp AI (8A1–8A3) về nội bộ THCS ĐBK (nâng tổng rút chéo lên 22/34 dòng)
  // =========================================================================
  {
    id: 72,
    group: 'C_THPTDBK',
    className: '12CB5',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-2',
    toTeacherId: 'tch-av-2',
    startWeek: 19,
    reason: 'Giải phóng Thầy Trịnh Văn Sơn khỏi AI 12CB5 để tập trung Phụ đạo HS12; Thầy Nguyễn Trung Hiếu gom trọn 5/5 lớp AI khối 12 (T19–T30, 12t)',
  },
  {
    id: 73,
    group: 'C_THPTDBK',
    className: '12CB4',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-8',
    toTeacherId: 'tch-av-2',
    startWeek: 19,
    reason: 'Bù giờ cho Thầy Hiếu sau khi thôi CNTT từ T19 (Cô Đào Thị Ngọc Liên -> Thầy Nguyễn Trung Hiếu, T19–T30, 12t)',
  },
  {
    id: 74,
    group: 'C_THPTDBK',
    className: '11CB4',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-8',
    toTeacherId: 'tch-av-2',
    startWeek: 19,
    reason: 'Bù giờ cho Thầy Hiếu sau khi thôi CNTT từ T19 (Cô Đào Thị Ngọc Liên -> Thầy Nguyễn Trung Hiếu, T19–T30, 12t)',
  },
  {
    id: 75,
    group: 'C_THPTDBK',
    className: '10CB5',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-9',
    toTeacherId: 'tch-av-2',
    startWeek: 19,
    reason: 'Bù giờ cho Thầy Hiếu sau khi thôi CNTT từ T19 (Cô Lê Thị Thu Diễm -> Thầy Nguyễn Trung Hiếu, T19–T30, 12t)',
  },
  {
    id: 76,
    group: 'D_THCSDBK',
    className: '8A1',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-7',
    toTeacherId: 'tch-t-12',
    startWeek: 19,
    reason: 'Rút AI 8A1 về nội bộ THCS ĐBK (Cô Vân Anh -> Thầy Nguyễn Văn Tài, 0 thừa giờ; giảm tải T30 khi Cô Vân Anh dạy thay 8A7)',
  },
  {
    id: 77,
    group: 'D_THCSDBK',
    className: '8A2',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-7',
    toTeacherId: 'tch-khtn-12',
    startWeek: 19,
    reason: 'Rút AI 8A2 về nội bộ THCS ĐBK (Cô Vân Anh -> Thầy Võ Hoàng Toàn, 0 thừa giờ)',
  },
  {
    id: 78,
    group: 'D_THCSDBK',
    className: '8A3',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-7',
    toTeacherId: 'tch-khtn-22',
    startWeek: 19,
    reason: 'Chốt Ý kiến 7: Thầy Trần Phi Hải nhận AI 8A3 (12t) thay cho Cô Lý',
  },
  // =========================================================================
  // ĐỔI LỚP GDTC T28 — THẦY LÊ VĂN NGUYÊN ↔ THẦY LÊ NGỌC ẨN (32t ↔ 32t)
  // =========================================================================
  {
    id: 79,
    group: 'D_THCSDBK',
    className: '9A1',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-6',
    toTeacherId: 'tch-td-1',
    startWeek: 28,
    reason: 'Đổi GDTC điểm THCS ĐBK (16t T28–T35): Thầy Lê Ngọc Ẩn -> Thầy Lê Văn Nguyên (cân bằng khi Thầy Ẩn nhận 6A7/6A8 Tân Kiều)',
  },
  {
    id: 80,
    group: 'D_THCSDBK',
    className: '9A2',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-6',
    toTeacherId: 'tch-td-1',
    startWeek: 28,
    reason: 'Đổi GDTC điểm THCS ĐBK (16t T28–T35): Thầy Lê Ngọc Ẩn -> Thầy Lê Văn Nguyên (cân bằng khi Thầy Ẩn nhận 6A7/6A8 Tân Kiều)',
  },
  // =========================================================================
  // CHỐT Ý KIẾN 1 (GDĐP 9A3 SÁNG) & Ý KIẾN 4 (VÒNG ĐỔI TỔ KHTN T28–T35)
  // =========================================================================
  {
    id: 81,
    group: 'D_THCSDBK',
    className: '9A3',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-khtn-22',
    toTeacherId: 'tch-v-2',
    startWeek: 19,
    reason: 'Chốt Ý kiến 1: Thầy Trương Văn Nghĩa nhận GDĐP 9A3 buổi sáng từ Thầy Trần Phi Hải (19t)',
  },
  {
    id: 82,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'KHTN',
    subjectLabel: 'Khoa học tự nhiên',
    fromTeacherId: 'tch-khtn-4',
    toTeacherId: 'tch-khtn-12',
    startWeek: 28,
    reason: 'Chốt Ý kiến 4 (Tổ KHTN): Cô Nguyễn Thị Hiếu giao KHTN 7A2 (32t) cho Thầy Võ Hoàng Toàn',
  },
  {
    id: 83,
    group: 'D_THCSDBK',
    className: '8A1',
    subjectKind: 'SINH_KHTN',
    subjectLabel: 'Sinh học (KHTN)',
    fromTeacherId: 'tch-khtn-12',
    toTeacherId: 'tch-khtn-4',
    startWeek: 28,
    reason: 'Chốt Ý kiến 4 (Tổ KHTN): Thầy Võ Hoàng Toàn giao Sinh 8A1 (11t thực tế T28–T35) cho Cô Nguyễn Thị Hiếu',
  },
  // =========================================================================
  // CHỐT CHUYỂN 5 LỚP AI CỦA THẦY LÊ THANH CƯỜNG (tch-bgh-1) TỪ TUẦN 19
  // (Thầy Cường nhận 3 lớp Tiếng Anh 6A8, 6A9, 8A9 của Cô Tuyền từ T30–T35)
  // =========================================================================
  {
    id: 84,
    group: 'D_THCSDBK',
    className: '9A1',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-1',
    toTeacherId: 'tch-av-12',
    startWeek: 19,
    reason: 'Thầy Cường thôi AI sang phụ Tiếng Anh Cô Tuyền: AI 9A1 (12t) -> Cô Nguyễn Thị Thùy Dương (bù giao 7A2 Anh T19 cho Cô Thi)',
  },
  {
    id: 85,
    group: 'D_THCSDBK',
    className: '9A2',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-1',
    toTeacherId: 'tch-av-12',
    startWeek: 19,
    reason: 'Thầy Cường thôi AI sang phụ Tiếng Anh Cô Tuyền: AI 9A2 (12t) -> Cô Nguyễn Thị Thùy Dương (bù giao 7A2 Anh T19 cho Cô Thi)',
  },
  {
    id: 86,
    group: 'D_THCSDBK',
    className: '9A3',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-1',
    toTeacherId: 'tch-ls-11',
    startWeek: 19,
    reason: 'Bỏ hẳn AI 9A3 cho PHT Phan Thanh Thảo (-15,0t); giao Cô Nguyễn Thị Kim Đỉnh (THCS ĐBK, -8,0t)',
  },
  {
    id: 87,
    group: 'A_AI_TK',
    className: '9A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-1',
    toTeacherId: 'tch-av-5',
    startWeek: 19,
    reason: 'Thầy Cường thôi AI sang phụ Tiếng Anh Cô Tuyền: AI 9A9 (12t) -> Thầy Ngô Bảo Quốc (bù nhường 6A8, 6A9 Anh T30 cho Thầy Cường)',
  },
  {
    id: 88,
    group: 'A_AI_TK',
    className: '9A10',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-1',
    toTeacherId: 'tch-av-5',
    startWeek: 19,
    reason: 'Thầy Cường thôi AI sang phụ Tiếng Anh Cô Tuyền: AI 9A10 (12t) -> Thầy Ngô Bảo Quốc (bù nhường 6A8, 6A9 Anh T30 cho Thầy Cường)',
  },
  {
    id: 89,
    group: 'A_AI_TK',
    className: '7A8',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-6',
    toTeacherId: 'tch-khtn-20',
    startWeek: 19,
    reason: 'Rút AI 7A8 của Thầy Trương Sơn Bền về điểm Tân Kiều: giao Cô Đinh Thị Giàu (12t, cân đối -3,0 -> 0,0t)',
  },
  {
    id: 90,
    group: 'A_AI_TK',
    className: '7A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-6',
    toTeacherId: 'tch-ls-15',
    startWeek: 19,
    reason: 'Rút AI 7A9 của Thầy Trương Sơn Bền về điểm Tân Kiều: giao Cô Nguyễn Thị Kim Sang (12t, cân đối -1,0 -> 0,0t)',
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
    case 'SINH_KHTN':
      return sName.includes('sinh học') && sName.includes('khtn');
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
    case 'MYTHUAT':
      return sId === 'sub-mt' || sId === 'sub-mythuat' || sName.includes('mỹ thuật') || sName.includes('mĩ thuật');
    case 'AMNHAC':
      return sId === 'sub-an' || sId === 'sub-amnhac' || sName.includes('âm nhạc');
  }
}

function isRuleActiveForWeek(rule: BalancedDraftTransferRule, week: number): boolean {
  if (rule.onlyWeeks && rule.onlyWeeks.length > 0) {
    return rule.onlyWeeks.includes(week);
  }
  if (rule.endWeek !== undefined && week > rule.endWeek) {
    return false;
  }
  return week >= rule.startWeek;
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

    const activeRules = BALANCED_DRAFT_TRANSFER_RULES.filter((r) => isRuleActiveForWeek(r, w));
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

/**
 * Áp dụng lại các quy tắc hậu điều chỉnh (Sinh học KHTN được tách sau adjustKhtnSlotsForWeek
 * và các tuần luân phiên 8A8/8A10 HĐTNHN sau adjustTeacherAssignmentsForWeek)
 * chỉ trong môi trường Dự thảo (isDraftContext = true).
 */
export function applyDraftPostAdjustmentRulesForWeek(
  slots: TimetableSlot[],
  weekNumber: number,
  teachers?: Teacher[]
): TimetableSlot[] {
  const postRules = BALANCED_DRAFT_TRANSFER_RULES.filter(
    (r) =>
      isRuleActiveForWeek(r, weekNumber) &&
      (r.subjectKind === 'SINH_KHTN' ||
        (r.onlyWeeks && r.onlyWeeks.length > 0) ||
        (r.altFromTeacherIds && r.altFromTeacherIds.length > 0))
  );
  if (postRules.length === 0) return slots;

  const teacherById = new Map<string, Teacher>((teachers || []).map((t) => [t.id, t]));
  return slots.map((slot) => {
    for (const rule of postRules) {
      const matchesSourceTeacher =
        slot.teacherId === rule.fromTeacherId ||
        (rule.altFromTeacherIds?.includes(slot.teacherId || '') ?? false);
      if (
        slot.className === rule.className &&
        matchSlotForBalancedSubjectKind(slot, rule.subjectKind) &&
        (matchesSourceTeacher || slot.teacherId === rule.toTeacherId)
      ) {
        const targetTeacher = teacherById.get(rule.toTeacherId);
        if (
          slot.teacherId === rule.toTeacherId &&
          (!targetTeacher || slot.teacherName === targetTeacher.name)
        ) {
          return slot;
        }
        return {
          ...slot,
          teacherId: rule.toTeacherId,
          teacherName: targetTeacher?.name || slot.teacherName,
          teacherCode: targetTeacher?.code || slot.teacherCode,
        };
      }
    }
    return slot;
  });
}

export function applyBalancedAiMapOverrides(
  baseAiMap: Record<string, string>
): Record<string, string> {
  const next = { ...baseAiMap };
  for (const rule of BALANCED_DRAFT_TRANSFER_RULES) {
    if (rule.subjectKind === 'AI' && rule.startWeek <= 19) {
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
