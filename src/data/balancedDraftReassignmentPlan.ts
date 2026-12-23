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
  onlyWeeks?: number[];
  reason: string;
}

/**
 * Phương án Dự thảo HK2 tối ưu V3 — 69 dòng điều chuyển (0 / 101 GV thừa giờ):
 * - Đợt 1 — Tuần 19 (24 dòng): 0 đổi GVCN, 0 đổi môn kiểm tra tập trung; rút 19/34 dòng chéo THPT → THCS (256t)
 * - Đợt 2 — Tuần 28 (34 dòng) & tinh chỉnh T29–T33 (11 dòng): đưa toàn bộ 101/101 cán bộ, GV về ≤ 0,0t
 * - Quỹ Ôn thi TN THPT (17 GV): 600t → 613t (+13t / +2,2%)
 */
export const BALANCED_DRAFT_TRANSFER_RULES: BalancedDraftTransferRule[] = [
  // =========================================================================
  // ĐỢT 1 — ÁP DỤNG TỪ TUẦN 19 (24 DÒNG | 0 MÔN THI TẬP TRUNG | 0 GVCN ĐỔI)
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
    toTeacherId: 'tch-khtn-20',
    startWeek: 19,
    reason: 'Rút AI 6A9 về đúng điểm Tân Kiều (Cô Trang -> Cô Giàu, -15 -> -3)',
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
    toTeacherId: 'tch-av-1',
    startWeek: 19,
    reason: 'Rút AI 9A8 về đúng điểm Tân Kiều (Thầy Trí -> Cô Tuyền, -15 -> -3)',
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
    toTeacherId: 'tch-khtn-11',
    startWeek: 19,
    reason: 'Rút AI 9A4 về THCS ĐBK (Thầy Trí -> Thầy Lê Thái Phương, -18 -> -6)',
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
    toTeacherId: 'tch-t-12',
    startWeek: 19,
    reason: 'Rút AI 9A6 về THCS ĐBK (Thầy Trí -> Thầy Văn Tài, -16 -> -4)',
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
    subjectLabel: 'HĐTNHN (Chuyên đề)',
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
    toTeacherId: 'tch-v-2',
    startWeek: 19,
    reason: 'Giảm tải PHT Thảo sang Thầy Nghĩa từ Tuần 19 (-36 -> -17)',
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

  // =========================================================================
  // ĐỢT 2 — TỪ TUẦN 28 (34 DÒNG Ở T28 + 11 DÒNG TINH CHỈNH T29–T33)
  // 1) THPT ĐBK & GDTC (5 dòng, T28)
  // =========================================================================
  {
    id: 25,
    group: 'C_THPTDBK',
    className: '12CB5',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-ls-2',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 12CB5 (Thầy Trí -> Thầy Sơn, giảm TN về 0,0t)',
  },
  {
    id: 26,
    group: 'C_THPTDBK',
    className: '11CB1',
    subjectKind: 'HOA',
    subjectLabel: 'Hóa học',
    fromTeacherId: 'tch-khtn-7',
    toTeacherId: 'tch-khtn-9',
    startWeek: 28,
    reason: 'Đưa Cô Thơ về -12,8t từ Tuần 28 (Cô Thơ -> Cô Kiều)',
  },
  {
    id: 27,
    group: 'C_THPTDBK',
    className: '10CB3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-9',
    toTeacherId: 'tch-khtn-6',
    startWeek: 28,
    reason: 'Cân bằng cho Cô Kiều & Cô Hiền từ Tuần 28 (-17 -> -1)',
  },
  {
    id: 28,
    group: 'C_THPTDBK',
    className: '10CB4',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-9',
    toTeacherId: 'tch-t-5',
    startWeek: 28,
    reason: 'Cô Kiều về -4,0t; Thầy Lê Cao Toàn về -4,1t từ Tuần 28',
  },
  {
    id: 29,
    group: 'C_THPTDBK',
    className: '11CB1',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-4',
    toTeacherId: 'tch-td-1',
    startWeek: 28,
    reason: 'Thầy Ngân về -4,0t; Thầy Nguyên về -2,0t từ Tuần 28 (cùng điểm chính ĐBK)',
  },

  // =========================================================================
  // 2) THCS ĐBK — HĐTNHN (4 dòng, T28)
  // =========================================================================
  {
    id: 30,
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
    id: 31,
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
    id: 32,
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
    id: 33,
    group: 'D_THCSDBK',
    className: '6A6',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-24',
    toTeacherId: 'tch-khtn-12',
    startWeek: 28,
    reason: 'Cô Lê Kim Ngân về -7,0t; Thầy Võ Hoàng Toàn về -10,0t từ Tuần 28',
  },

  // =========================================================================
  // 3) THCS Tân Kiều — HĐTNHN (19 dòng, T28)
  // =========================================================================
  {
    id: 34,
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
    id: 35,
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
    id: 36,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-25',
    toTeacherId: 'tch-ls-15',
    startWeek: 28,
    reason: 'Trả về đúng GVCN 6A7 (Cô Diễm -6,0t; Cô Kim Sang 0,0t)',
  },
  {
    id: 37,
    group: 'B_THCSTK',
    className: '8A7',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-v-tk-vi',
    startWeek: 28,
    onlyWeeks: [28, 29, 32, 33, 35],
    reason: 'Phần Thầy Tặt (5t): Thầy Tặt -> Cô Hiền Vi',
  },
  {
    id: 38,
    group: 'B_THCSTK',
    className: '8A7',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-v-tk-vi',
    startWeek: 28,
    onlyWeeks: [28, 29, 32, 33, 35],
    reason: 'Phần Thầy Tặt (5t): Thầy Tặt -> Cô Hiền Vi (-15 -> -5)',
  },
  {
    id: 39,
    group: 'B_THCSTK',
    className: '8A9',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-ls-3',
    startWeek: 28,
    onlyWeeks: [28, 29, 32, 33, 35],
    reason: 'Phần Thầy Tặt (5t): Thầy Tặt -> Cô Mỹ Châu',
  },
  {
    id: 40,
    group: 'B_THCSTK',
    className: '8A9',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-ls-3',
    startWeek: 28,
    onlyWeeks: [28, 29, 32, 33, 35],
    reason: 'Phần Thầy Tặt (5t): Thầy Tặt -> Cô Mỹ Châu (-14 -> -4)',
  },
  {
    id: 41,
    group: 'B_THCSTK',
    className: '8A8',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-ls-16',
    startWeek: 28,
    onlyWeeks: [28, 29, 32, 33, 35],
    reason: 'Phần Thầy Tặt (5t): Thầy Tặt -> Cô Mỹ Ngân',
  },
  {
    id: 42,
    group: 'B_THCSTK',
    className: '8A8',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-ls-16',
    startWeek: 28,
    onlyWeeks: [28, 29, 32, 33, 35],
    reason: 'Phần Thầy Tặt (5t): Thầy Tặt -> Cô Mỹ Ngân (-10 -> 0)',
  },
  {
    id: 43,
    group: 'B_THCSTK',
    className: '8A10',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-khtn-25',
    startWeek: 28,
    onlyWeeks: [28, 29, 32, 33, 35],
    reason: 'Phần Thầy Tặt (5t): Thầy Tặt -> Cô Ngọc Diễm (-6 -> -1)',
  },
  {
    id: 44,
    group: 'B_THCSTK',
    className: '8A10',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    altFromTeacherIds: ['tch-khtn-2'],
    toTeacherId: 'tch-v-13',
    startWeek: 28,
    onlyWeeks: [28, 29, 32, 33, 35],
    reason: 'Phần Thầy Tặt (5t): Thầy Tặt -> Cô Thảo (-15 -> -10)',
  },
  {
    id: 45,
    group: 'B_THCSTK',
    className: '7A8',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-khtn-15',
    startWeek: 28,
    reason: 'Thầy Tặt -> Thầy Võ Ngọc Đình Văn (-15 -> -7)',
  },
  {
    id: 46,
    group: 'B_THCSTK',
    className: '7A8',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-khtn-19',
    startWeek: 28,
    reason: 'Thầy Tặt -> Cô Trần Kim Phương (-15 -> -7)',
  },
  {
    id: 47,
    group: 'B_THCSTK',
    className: '7A9',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-bgh-4',
    startWeek: 28,
    reason: 'Thầy Tặt -> PHT Nguyễn Thanh Tòng (-12 -> -4)',
  },
  {
    id: 48,
    group: 'B_THCSTK',
    className: '7A9',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-v-13',
    startWeek: 28,
    reason: 'Thầy Tặt (-3,0t) -> Cô Thảo (-10 -> -2)',
  },
  {
    id: 49,
    group: 'B_THCSTK',
    className: '8A8',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-2',
    toTeacherId: 'tch-khtn-15',
    startWeek: 28,
    onlyWeeks: [30, 31, 34],
    reason: 'Phần Thầy Tiến (3t, T30/31/34): Thầy Tiến -> Thầy Đình Văn',
  },
  {
    id: 50,
    group: 'B_THCSTK',
    className: '8A8',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-2',
    toTeacherId: 'tch-khtn-15',
    startWeek: 28,
    onlyWeeks: [30, 31, 34],
    reason: 'Phần Thầy Tiến (3t, T30/31/34): Thầy Tiến -> Thầy Đình Văn (-7 -> -1)',
  },
  {
    id: 51,
    group: 'B_THCSTK',
    className: '8A10',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-2',
    toTeacherId: 'tch-khtn-19',
    startWeek: 28,
    onlyWeeks: [30, 31, 34],
    reason: 'Phần Thầy Tiến (3t, T30/31/34): Thầy Tiến -> Cô Trần Kim Phương',
  },
  {
    id: 52,
    group: 'B_THCSTK',
    className: '8A10',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-2',
    toTeacherId: 'tch-khtn-19',
    startWeek: 28,
    onlyWeeks: [30, 31, 34],
    reason: 'Phần Thầy Tiến (3t, T30/31/34): Thầy Tiến 0,0t -> Cô Trần Kim Phương (-7 -> -1)',
  },

  // =========================================================================
  // 4) Khử dứt điểm môn thi tập trung & GDTC / Mỹ thuật / Âm nhạc (17 dòng)
  // =========================================================================
  {
    id: 53,
    group: 'D_THCSDBK',
    className: '9A3',
    subjectKind: 'SINH_KHTN',
    subjectLabel: 'Sinh học (KHTN)',
    fromTeacherId: 'tch-khtn-4',
    toTeacherId: 'tch-khtn-12',
    startWeek: 28,
    reason: 'Cô Hiếu -> Thầy Võ Hoàng Toàn (-10 -> -2)',
  },
  {
    id: 54,
    group: 'D_THCSDBK',
    className: '9A4',
    subjectKind: 'SINH_KHTN',
    subjectLabel: 'Sinh học (KHTN)',
    fromTeacherId: 'tch-khtn-4',
    toTeacherId: 'tch-khtn-17',
    startWeek: 28,
    reason: 'Cô Hiếu -> Cô Nguyễn Kim Ngân (-18 -> -10)',
  },
  {
    id: 55,
    group: 'D_THCSDBK',
    className: '9A5',
    subjectKind: 'SINH_KHTN',
    subjectLabel: 'Sinh học (KHTN)',
    fromTeacherId: 'tch-khtn-4',
    toTeacherId: 'tch-khtn-18',
    startWeek: 28,
    reason: 'Cô Hiếu -> Cô Hồ Thị Ngọc Tài (-18 -> -10)',
  },
  {
    id: 56,
    group: 'D_THCSDBK',
    className: '9A6',
    subjectKind: 'SINH_KHTN',
    subjectLabel: 'Sinh học (KHTN)',
    fromTeacherId: 'tch-khtn-4',
    toTeacherId: 'tch-khtn-16',
    startWeek: 28,
    reason: 'Cô Hiếu (-5,0t) -> Cô Cẩm Nhung (-18 -> -10)',
  },
  {
    id: 57,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-12',
    toTeacherId: 'tch-av-4',
    startWeek: 28,
    reason: 'Cô Thùy Dương (-5,0t) -> Cô Hiền Thi (-27,1 -> -3,1)',
  },
  {
    id: 58,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-15',
    toTeacherId: 'tch-av-10',
    startWeek: 28,
    reason: 'Thầy Thành (-5,0t) -> Thầy Thanh Hậu (-28 -> -4)',
  },
  {
    id: 59,
    group: 'D_THCSDBK',
    className: '6A1',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-3',
    toTeacherId: 'tch-t-9',
    startWeek: 29,
    reason: 'Cô Lang (-13,0t) -> Thầy Nguyễn Thái Hùng (0,0t) từ Tuần 29',
  },
  {
    id: 60,
    group: 'D_THCSDBK',
    className: '6A2',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-8',
    toTeacherId: 'tch-t-10',
    startWeek: 29,
    reason: 'Cô Bình (-13,0t) -> Thầy Nguyễn Văn Ngoan (0,0t) từ Tuần 29',
  },
  {
    id: 61,
    group: 'B_THCSTK',
    className: '8A7',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-11',
    startWeek: 29,
    reason: 'Cô Điệp -> Thầy Lê Văn Chính (0,0t) từ Tuần 29',
  },
  {
    id: 62,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-8',
    startWeek: 29,
    reason: 'Cô Điệp -> Thầy Nguyễn Thanh Hùng (0,0t) từ Tuần 29',
  },
  {
    id: 63,
    group: 'B_THCSTK',
    className: '6A8',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-6',
    startWeek: 29,
    reason: 'Cô Điệp -> Thầy Lê Ngọc Ẩn (0,0t) từ Tuần 29',
  },
  {
    id: 64,
    group: 'B_THCSTK',
    className: '6A9',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-7',
    startWeek: 33,
    reason: 'Cô Điệp (-1,0t) -> Thầy Huỳnh Thanh Dân (-4,0t) từ Tuần 33',
  },
  {
    id: 65,
    group: 'D_THCSDBK',
    className: '6A1',
    subjectKind: 'MYTHUAT',
    subjectLabel: 'Mỹ thuật',
    fromTeacherId: 'tch-td-5',
    toTeacherId: 'tch-td-10',
    startWeek: 30,
    reason: 'Thầy Đạt -> Cô Mỹ Quốc (gom khối 6 ĐBK) từ Tuần 30',
  },
  {
    id: 66,
    group: 'D_THCSDBK',
    className: '6A2',
    subjectKind: 'MYTHUAT',
    subjectLabel: 'Mỹ thuật',
    fromTeacherId: 'tch-td-5',
    toTeacherId: 'tch-td-10',
    startWeek: 30,
    reason: 'Thầy Đạt (0,0t) -> Cô Mỹ Quốc (-2,0t, gom khối 6 ĐBK) từ Tuần 30',
  },
  {
    id: 67,
    group: 'D_THCSDBK',
    className: '6A1',
    subjectKind: 'AMNHAC',
    subjectLabel: 'Âm nhạc',
    fromTeacherId: 'tch-td-9',
    toTeacherId: 'tch-td-12',
    startWeek: 30,
    reason: 'Cô Tuyết Xanh -> Thầy Anh Văn (gom khối 6 ĐBK) từ Tuần 30',
  },
  {
    id: 68,
    group: 'D_THCSDBK',
    className: '6A2',
    subjectKind: 'AMNHAC',
    subjectLabel: 'Âm nhạc',
    fromTeacherId: 'tch-td-9',
    toTeacherId: 'tch-td-12',
    startWeek: 30,
    reason: 'Cô Tuyết Xanh (0,0t) -> Thầy Anh Văn (-2,0t, gom khối 6 ĐBK) từ Tuần 30',
  },
  {
    id: 69,
    group: 'B_THCSTK',
    className: '6A9',
    subjectKind: 'VAN',
    subjectLabel: 'Ngữ văn',
    fromTeacherId: 'tch-v-3',
    toTeacherId: 'tch-v-2',
    startWeek: 33,
    reason: 'Cô Vân Nhi (-4,0t) -> Thầy Trương Văn Nghĩa (-5,0t) từ Tuần 33',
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
      (r.subjectKind === 'SINH_KHTN' || (r.onlyWeeks && r.onlyWeeks.length > 0))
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
        matchesSourceTeacher &&
        matchSlotForBalancedSubjectKind(slot, rule.subjectKind)
      ) {
        const targetTeacher = teacherById.get(rule.toTeacherId);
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
