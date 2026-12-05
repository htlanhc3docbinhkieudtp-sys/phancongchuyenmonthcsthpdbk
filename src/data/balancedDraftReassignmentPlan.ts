import { SchoolTimetable, Teacher, TimetableSlot } from '../types';

export type BalancedSubjectKind =
  | 'AI'
  | 'GDDP'
  | 'HDTN_QML'
  | 'HDTN_CD'
  | 'SU'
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
  toTeacherId: string;
  startWeek: number;
  reason: string;
}

export const BALANCED_DRAFT_TRANSFER_RULES: BalancedDraftTransferRule[] = [
  // =========================================================================
  // A. Nhóm 1 — Trả 11 lớp Trí tuệ nhân tạo (AI) từ THPT ĐBK về THCS Tân Kiều (Tuần 15)
  // =========================================================================
  {
    id: 1,
    group: 'A_AI_TK',
    className: '6A7',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-t-13',
    startWeek: 15,
    reason: 'Trả lớp AI về đúng điểm Tân Kiều (Cô Trang -> Thầy Tín)',
  },
  {
    id: 2,
    group: 'A_AI_TK',
    className: '6A8',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-t-13',
    startWeek: 15,
    reason: 'Trả lớp AI về đúng điểm Tân Kiều (Cô Trang -> Thầy Tín)',
  },
  {
    id: 3,
    group: 'A_AI_TK',
    className: '6A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-khtn-15',
    startWeek: 15,
    reason: 'Trả lớp AI về đúng điểm Tân Kiều (Cô Trang -> Thầy Đình Văn)',
  },
  {
    id: 4,
    group: 'A_AI_TK',
    className: '6A10',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-4',
    toTeacherId: 'tch-khtn-15',
    startWeek: 15,
    reason: 'Trả lớp AI về đúng điểm Tân Kiều (Cô Trang -> Thầy Đình Văn)',
  },
  {
    id: 5,
    group: 'A_AI_TK',
    className: '7A7',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-6',
    toTeacherId: 'tch-av-16',
    startWeek: 15,
    reason: 'Trả lớp AI về đúng điểm Tân Kiều, ưu tiên Tin học (Thầy Bền -> Thầy Phước Hậu)',
  },
  {
    id: 6,
    group: 'A_AI_TK',
    className: '7A8',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-6',
    toTeacherId: 'tch-khtn-20',
    startWeek: 15,
    reason: 'Trả lớp AI về đúng điểm Tân Kiều (Thầy Bền -> Cô Giàu)',
  },
  {
    id: 7,
    group: 'A_AI_TK',
    className: '7A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-av-6',
    toTeacherId: 'tch-khtn-14',
    startWeek: 15,
    reason: 'Trả lớp AI về đúng điểm Tân Kiều (Thầy Bền -> Cô Phượng)',
  },
  {
    id: 8,
    group: 'A_AI_TK',
    className: '9A7',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-khtn-14',
    startWeek: 15,
    reason: 'Rút AI của Thầy Trí sau +23t Chào cờ & trả về Tân Kiều (Cô Phượng)',
  },
  {
    id: 9,
    group: 'A_AI_TK',
    className: '9A8',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-khtn-20',
    startWeek: 15,
    reason: 'Rút AI của Thầy Trí sau +23t Chào cờ & trả về Tân Kiều (Cô Giàu)',
  },
  {
    id: 10,
    group: 'A_AI_TK',
    className: '8A9',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-t-1',
    toTeacherId: 'tch-t-2',
    startWeek: 15,
    reason: 'Trả lớp AI về đúng điểm Tân Kiều (Thầy Tới -> Thầy Huy)',
  },
  {
    id: 11,
    group: 'A_AI_TK',
    className: '8A10',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-t-1',
    toTeacherId: 'tch-t-2',
    startWeek: 15,
    reason: 'Trả lớp AI về đúng điểm Tân Kiều (Thầy Tới -> Thầy Huy)',
  },

  // =========================================================================
  // B. Nhóm 2 — Điều chỉnh nội bộ Điểm THCS Tân Kiều (THCSTK)
  // =========================================================================
  {
    id: 12,
    group: 'B_THCSTK',
    className: '9A9',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-ls-16',
    startWeek: 15,
    reason: 'Giao về đúng GVCN 9A9 (Thầy Tặt -> Cô Mỹ Ngân)',
  },
  {
    id: 13,
    group: 'B_THCSTK',
    className: '9A9',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-ls-16',
    startWeek: 15,
    reason: 'Giao về đúng GVCN 9A9 (Thầy Tặt -> Cô Mỹ Ngân)',
  },
  {
    id: 14,
    group: 'B_THCSTK',
    className: '9A10',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-t-13',
    startWeek: 15,
    reason: 'Giao về đúng GVCN 9A10 (Thầy Tặt -> Thầy Tín)',
  },
  {
    id: 15,
    group: 'B_THCSTK',
    className: '7A8',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-26',
    toTeacherId: 'tch-ls-3',
    startWeek: 30,
    reason: 'Giao về đúng GVCN 7A8 từ T30, đưa Thầy Tặt về 0t (Cô Mỹ Châu)',
  },
  {
    id: 16,
    group: 'B_THCSTK',
    className: '7A8',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-bgh-4',
    toTeacherId: 'tch-ls-14',
    startWeek: 17,
    reason: 'Rút PHT Tòng về 0t từ T17; giao GDĐP về tổ Sử-Địa (Cô Kim Hà)',
  },
  {
    id: 17,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'HDTN_QML',
    subjectLabel: 'HĐTNHN (Quy mô lớp)',
    fromTeacherId: 'tch-khtn-25',
    toTeacherId: 'tch-ls-15',
    startWeek: 26,
    reason: 'Giao về đúng GVCN 6A7 từ T26, đưa Cô Diễm về 0t (Cô Kim Sang)',
  },
  {
    id: 18,
    group: 'B_THCSTK',
    className: '7A9',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-td-11',
    toTeacherId: 'tch-ls-16',
    startWeek: 15,
    reason: 'Chuyển GDĐP về nhóm Xã hội (Thầy Chính -> Cô Mỹ Ngân)',
  },
  {
    id: 19,
    group: 'B_THCSTK',
    className: '8A7',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-3',
    toTeacherId: 'tch-td-11',
    startWeek: 16,
    reason: 'Giảm thừa Cô Điệp từ T16 (+47t -> +7t), Thầy Chính về -1t',
  },
  {
    id: 20,
    group: 'B_THCSTK',
    className: '6A7',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-15',
    toTeacherId: 'tch-av-1',
    startWeek: 29,
    reason: 'Điều chỉnh cuối năm từ T29 (Thầy Thành -> Cô Tuyền, Thành về -1t)',
  },
  {
    id: 21,
    group: 'B_THCSTK',
    className: '6A9',
    subjectKind: 'VAN',
    subjectLabel: 'Ngữ văn',
    fromTeacherId: 'tch-v-3',
    toTeacherId: 'tch-v-13',
    startWeek: 33,
    reason: 'Điều chỉnh cuối năm từ T33 (Cô Nhi -> Cô Thảo, Nhi về -1t)',
  },

  // =========================================================================
  // C. Nhóm 3 — Điều chỉnh tại THPT Đốc Binh Kiều (THPTDBK) & hỗ trợ THCS ĐBK
  // (Không giao lớp 11/12 cho Thầy Phi, Thầy Tùng và Cô Cẩm Nhung)
  // =========================================================================
  {
    id: 22,
    group: 'C_THPTDBK',
    className: '12CB5',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-ls-2',
    startWeek: 15,
    reason: 'Chuyển HĐTNHN 12CB5 của Thầy Trí từ T15 về đúng GVCN Thầy Sơn',
  },
  {
    id: 23,
    group: 'C_THPTDBK',
    className: '12CB1',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-7',
    toTeacherId: 'tch-bgh-2',
    startWeek: 15,
    reason: 'Bù cân bằng cho Thầy Trí & rút 42t cho Cô Thơ từ T15',
  },
  {
    id: 24,
    group: 'C_THPTDBK',
    className: '9A6',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-bgh-2',
    toTeacherId: 'tch-khtn-12',
    startWeek: 15,
    reason: 'Đưa Thầy Trí về đúng 0t & trả AI 9A6 về THCS ĐBK (Thầy Toàn)',
  },
  {
    id: 25,
    group: 'C_THPTDBK',
    className: '9A1',
    subjectKind: 'SU',
    subjectLabel: 'Lịch sử',
    fromTeacherId: 'tch-ls-2',
    toTeacherId: 'tch-ls-10',
    startWeek: 20,
    reason: 'Giảm dạy chéo cấp cho Thầy Sơn từ T20 sang Thầy Tấn (THCS ĐBK)',
  },
  {
    id: 26,
    group: 'C_THPTDBK',
    className: '12CB5',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-2',
    toTeacherId: 'tch-t-4',
    startWeek: 15,
    reason: 'Giao AI về tổ Toán (Thầy Sơn -> Thầy Giang, đưa Sơn về -1t)',
  },
  {
    id: 27,
    group: 'C_THPTDBK',
    className: '11CB1',
    subjectKind: 'HOA',
    subjectLabel: 'Hóa học',
    fromTeacherId: 'tch-khtn-7',
    toTeacherId: 'tch-khtn-9',
    startWeek: 26,
    reason: 'Chuyển 11CB1 Hóa từ T26 cho Cô Kiều (không giao 11/12 cho Thầy Phi)',
  },
  {
    id: 28,
    group: 'C_THPTDBK',
    className: '10CB5',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-9',
    toTeacherId: 'tch-khtn-6',
    startWeek: 15,
    reason: 'Điều tiết cân bằng Cô Kiều -> Cô Hiền từ T15',
  },
  {
    id: 29,
    group: 'C_THPTDBK',
    className: '10CB3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-9',
    toTeacherId: 'tch-t-5',
    startWeek: 25,
    reason: 'Giảm âm sâu cho Thầy Lê Cao Toàn & cân bằng Cô Kiều từ T25',
  },
  {
    id: 30,
    group: 'C_THPTDBK',
    className: '11CB4',
    subjectKind: 'VAN',
    subjectLabel: 'Ngữ văn',
    fromTeacherId: 'tch-v-1',
    toTeacherId: 'tch-v-4',
    startWeek: 23,
    reason: 'Rút thừa Cô Lắm từ T23 sang Thầy Nhịnh (Lắm về -2,9t)',
  },
  {
    id: 31,
    group: 'C_THPTDBK',
    className: '6A4',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-t-4',
    startWeek: 15,
    reason: 'Giao AI về tổ Toán (Thầy Rỡ -> Thầy Giang)',
  },
  {
    id: 32,
    group: 'C_THPTDBK',
    className: '6A5',
    subjectKind: 'AI',
    subjectLabel: 'Trí tuệ nhân tạo (AI)',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-t-4',
    startWeek: 15,
    reason: 'Giao AI về tổ Toán (Thầy Rỡ -> Thầy Giang)',
  },
  {
    id: 33,
    group: 'C_THPTDBK',
    className: '9A6',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-ls-5',
    toTeacherId: 'tch-ls-11',
    startWeek: 15,
    reason: 'Giảm thừa Thầy Rỡ & hỗ trợ Cô Kim Đỉnh (THCS ĐBK) từ T15',
  },
  {
    id: 34,
    group: 'C_THPTDBK',
    className: '11CB1',
    subjectKind: 'GDTC',
    subjectLabel: 'Giáo dục thể chất',
    fromTeacherId: 'tch-td-4',
    toTeacherId: 'tch-td-2',
    startWeek: 30,
    reason: 'Chuyển 6 tuần cuối 11CB1 GDTC (Thầy Ngân 0t -> Cô Rạng)',
  },
  {
    id: 35,
    group: 'C_THPTDBK',
    className: '12CB1',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-v-5',
    toTeacherId: 'tch-ls-7',
    startWeek: 25,
    reason: 'Rút nhẹ Cô Mỹ Ny từ T25 về -1,4t (giao Thầy Tuấn)',
  },

  // =========================================================================
  // D. Nhóm 4 — Điều chỉnh nội bộ Cấp THCS Đốc Binh Kiều (THCSDBK)
  // =========================================================================
  {
    id: 36,
    group: 'D_THCSDBK',
    className: '7A3',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-bgh-3',
    toTeacherId: 'tch-ls-11',
    startWeek: 17,
    reason: 'Rút PHT Thảo về 0t từ T17; giao GDĐP về GV Địa lí (Cô Đỉnh)',
  },
  {
    id: 37,
    group: 'D_THCSDBK',
    className: '7A3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-23',
    toTeacherId: 'tch-t-11',
    startWeek: 15,
    reason: 'Giao về đúng GVCN 7A3 (Cô Cẩm -> Thầy Nguyễn)',
  },
  {
    id: 38,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-23',
    toTeacherId: 'tch-av-13',
    startWeek: 29,
    reason: 'Giao về đúng GVCN 7A2 từ T29, đưa Cô Cẩm về 0t (Thầy Lộc)',
  },
  {
    id: 39,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'KHTN',
    subjectLabel: 'Khoa học tự nhiên',
    fromTeacherId: 'tch-khtn-4',
    toTeacherId: 'tch-khtn-12',
    startWeek: 28,
    reason: 'Rút thừa Cô Hiếu từ T28 sang Thầy Võ Hoàng Toàn',
  },
  {
    id: 40,
    group: 'D_THCSDBK',
    className: '7A2',
    subjectKind: 'ANH',
    subjectLabel: 'Tiếng Anh',
    fromTeacherId: 'tch-av-12',
    toTeacherId: 'tch-av-10',
    startWeek: 29,
    reason: 'Rút thừa Cô Thùy Dương từ T29 sang Thầy Trần Thanh Hậu',
  },
  {
    id: 41,
    group: 'D_THCSDBK',
    className: '6A1',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-3',
    toTeacherId: 'tch-t-9',
    startWeek: 31,
    reason: 'Rút thừa Cô Lang từ T31 sang Thầy Thái Hùng',
  },
  {
    id: 42,
    group: 'D_THCSDBK',
    className: '6A2',
    subjectKind: 'TOAN',
    subjectLabel: 'Toán học',
    fromTeacherId: 'tch-t-8',
    toTeacherId: 'tch-t-10',
    startWeek: 31,
    reason: 'Rút thừa Cô Bình từ T31 sang Thầy Ngoan',
  },
  {
    id: 43,
    group: 'D_THCSDBK',
    className: '7A1',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-av-14',
    toTeacherId: 'tch-t-10',
    startWeek: 28,
    reason: 'Giao về đúng GVCN 7A1 từ T28, đưa Cô Phướng về 0t (Thầy Ngoan)',
  },
  {
    id: 44,
    group: 'D_THCSDBK',
    className: '9A5',
    subjectKind: 'GDDP',
    subjectLabel: 'GD Địa phương',
    fromTeacherId: 'tch-khtn-22',
    toTeacherId: 'tch-v-2',
    startWeek: 15,
    reason: 'Chuyển GDĐP về nhóm Xã hội (Thầy Hải -> Thầy Nghĩa)',
  },
  {
    id: 45,
    group: 'D_THCSDBK',
    className: '9A4',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-11',
    toTeacherId: 'tch-t-12',
    startWeek: 15,
    reason: 'Giao về đúng GVCN 9A4 (Thầy Phương -> Thầy Tài)',
  },
  {
    id: 46,
    group: 'D_THCSDBK',
    className: '8A3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-10',
    toTeacherId: 'tch-ls-13',
    startWeek: 15,
    reason: 'Giao về đúng GVCN 8A3 (Cô Hậu -> Cô Xe)',
  },
  {
    id: 47,
    group: 'D_THCSDBK',
    className: '6A3',
    subjectKind: 'HDTN_CD',
    subjectLabel: 'HĐTNHN (Chuyên đề)',
    fromTeacherId: 'tch-khtn-16',
    toTeacherId: 'tch-ls-12',
    startWeek: 15,
    reason: 'Kéo Cô Lý giảm âm từ T15 (Cô Nhung -> Cô Lý)',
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
        if (
          slot.className === rule.className &&
          slot.teacherId === rule.fromTeacherId &&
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
