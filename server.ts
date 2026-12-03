import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { createServer as createViteServer } from 'vite';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DEFAULT_EXCEL_PATH = path.join(ROOT_DIR, 'Tien_1_tiet_giao_vien_T12-2026.xlsx');
const SERVER_DATA_DIR = path.join(ROOT_DIR, 'server-data');
const OVERRIDE_JSON_PATH = path.join(SERVER_DATA_DIR, 'overtime-rates-override.json');

// Session signing secret: use configured env secret or generate an ephemeral CSPRNG secret on startup
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

// Salted scrypt digests for school role verification when env overrides are not set
const ADMIN_SCRYPT_DIGESTS = [
  'aac4cad9b4640f92fb0d5dc398138ae4:120ef0a0692547a00035ba7022c78f0aecc386914840b230626a7cf6c61e775ee24fb3d3ee0f42ff1a50ba85d1da0571ae23f90b89c49f8221f6db8265d5c5bb',
  '4f974cae60f98a00b7a58094c5ba7361:0cd2d009ba0fd7c4699440c739a284a1b9e19cae3851a9f50e16a11f456c0a1f1bb50b572214030d8df9908405e512f56d7c284c6257d87fb5a8bd8c9921015d',
  'af3b8ace82d7a774e7a8b6e25b808551:279f3d058fdee6fdaa8c04fc1bc9b1892d8120ac18d19c3ad02cbf4c6a87d5659ecfe2e0b4fc6cfbe8b16a02f0311885fbdf8b82023fe99d975cc1a38f8ff83b',
];

const TEACHER_SCRYPT_DIGESTS = [
  '4f923651cd1aae31622cee8ffb8b4ee9:1bb19c2319ad867efa6ab6bcc5ce285a57c94338d9ad6ffd5c5b6bc0f3d663a98128a5fd837c26ba02a38b29a0ba51ab4cd6d37f8b88b10f696a878bf009774f',
  'bc289e255369942d33b26f8ef6d55540:73a208a07f66ba37af4edf83023269d4667b5bd9f6c7eaee458684bcad3dce5ea407d42449e45003d7bbe90d32d6c12a4eb42d543c94ace5e4f289dbafb792ee',
  '62422ba8132375742053a27dc7452f71:d410c21d8fcac61b421c42179e32cb1d65390bac39be120fefc105a5bae9bb790772a0ed903238a78d6539a8d867b7539b5d75df3dc5f77ab47ce698444ea504',
  '3e554d1206e79d167396dd7951cc30f5:9d2a4fc06e1ab35656c8b7e001797ea2c1de638ea423950114ac5f8a8f92590ce5d621578d7cc411549df4ef7b6538d581dbcf0ad6401412b7857b03e5b6535e',
  'ecd8c6c142a47b3307cf24cbe281aed5:0a6f5fe3299fb314bb57097611870e8b010af1ae7ff6ddc4c1bbc0e9cf8ace07c597d4aab00b8fc7a3f4f2b787ba2379acd10bf2ab8a8f8d683ef656b4fd465c',
];

function safeTimingEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyScryptPassword(candidate: string, saltedDigest: string): boolean {
  const [salt, storedHex] = saltedDigest.split(':');
  if (!salt || !storedHex) return false;
  const derived = crypto.scryptSync(candidate, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function verifyAdminPassword(password: string): boolean {
  const clean = password.trim();
  if (!clean) return false;
  if (process.env.ADMIN_PASSWORD && safeTimingEqualStrings(clean, process.env.ADMIN_PASSWORD)) {
    return true;
  }
  return ADMIN_SCRYPT_DIGESTS.some((digest) => verifyScryptPassword(clean, digest));
}

function verifyTeacherPassword(password: string): boolean {
  const clean = password.trim().toLowerCase();
  if (!clean) return false;
  if (process.env.TEACHER_PASSWORD && safeTimingEqualStrings(clean, process.env.TEACHER_PASSWORD.toLowerCase())) {
    return true;
  }
  return (
    TEACHER_SCRYPT_DIGESTS.some((digest) => verifyScryptPassword(clean, digest)) ||
    verifyAdminPassword(password)
  );
}

interface AdminSessionPayload {
  role: 'admin';
  iat: number;
  exp: number;
  jti: string;
}

function issueAdminToken(): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload: AdminSessionPayload = {
    role: 'admin',
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: payload.exp,
  };
}

function verifyAdminToken(token: string | undefined | null): AdminSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const bufProvided = Buffer.from(providedSig, 'utf8');
  const bufExpected = Buffer.from(expectedSig, 'utf8');
  if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractAdminToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader === 'string') {
    const pairs = cookieHeader.split(';');
    for (const pair of pairs) {
      const idx = pair.indexOf('=');
      if (idx > 0) {
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        if (key === 'dbk_admin_session') {
          return decodeURIComponent(val);
        }
      }
    }
  }
  return null;
}

// Simple sliding-window rate limiter for auth routes
const loginAttemptsByIp = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 20;

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const history = (loginAttemptsByIp.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (history.length >= RATE_LIMIT_MAX_ATTEMPTS) {
    loginAttemptsByIp.set(ip, history);
    return false;
  }
  history.push(now);
  loginAttemptsByIp.set(ip, history);
  return true;
}

export interface OvertimeRateRecord {
  stt: number;
  rawName: string;
  normalizedName: string;
  heSoLuong: number;
  phuCap: number;
  tongLuongThucLinh: number;
  tien1TietThuong: number;
  tien1TietThuaGio: number;
  capHocNgach: string;
}

export interface OvertimeRatesPayload {
  sourceFile: string;
  isOverride: boolean;
  updatedAt: number;
  params: {
    baseSalary: number;
    teachingWeeks: number;
    workingWeeks: number;
    overtimeMultiplier: number;
    standardThcs: number;
    standardThpt: number;
    standardTieuhoc: number;
  };
  notes: string[];
  records: OvertimeRateRecord[];
}

function normalizeVietnameseName(raw: string): string {
  return String(raw || '')
    .normalize('NFC')
    .replace(/\(TT\)|\(TP\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const cleaned = String(val ?? '').replace(/[,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function parseOvertimeWorkbookBuffer(
  buffer: Buffer,
  sourceFile: string,
  isOverride: boolean
): OvertimeRatesPayload {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('File Excel không có trang tính hợp lệ.');
  }
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as unknown[][];

  const params = {
    baseSalary: 2530000,
    teachingWeeks: 35,
    workingWeeks: 52,
    overtimeMultiplier: 1.5,
    standardThcs: 20,
    standardThpt: 18,
    standardTieuhoc: 24,
  };

  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = rows[i];
    if (!Array.isArray(r)) continue;
    const label = String(r[1] || '').toLowerCase();
    const val = toNumber(r[2], NaN);
    if (!Number.isFinite(val)) continue;
    if (label.includes('mức lương cơ sở')) params.baseSalary = val;
    else if (label.includes('số tuần giảng dạy')) params.teachingWeeks = val;
    else if (label.includes('số tuần làm việc')) params.workingWeeks = val;
    else if (label.includes('tỷ lệ tiền 1 tiết')) params.overtimeMultiplier = val;
    else if (label === 'thcs') params.standardThcs = val;
    else if (label === 'thpt') params.standardThpt = val;
    else if (label.includes('tiểu học')) params.standardTieuhoc = val;
  }

  const records: OvertimeRateRecord[] = [];
  const notes: string[] = [];
  let inNotes = false;

  for (const r of rows) {
    if (!Array.isArray(r)) continue;
    const firstCell = r[0];
    const firstText = String(firstCell ?? '').trim();

    if (firstText.toLowerCase().startsWith('ghi chú')) {
      inNotes = true;
      continue;
    }
    if (inNotes) {
      if (firstText) notes.push(firstText);
      continue;
    }

    const stt = typeof firstCell === 'number' ? firstCell : Number(firstText);
    const rawName = String(r[1] ?? '').trim();
    const tien1TietThuong = toNumber(r[5], NaN);
    const tien1TietThuaGio = toNumber(r[6], NaN);

    if (
      Number.isInteger(stt) &&
      stt > 0 &&
      rawName.length > 0 &&
      Number.isFinite(tien1TietThuaGio) &&
      tien1TietThuaGio > 0
    ) {
      records.push({
        stt,
        rawName,
        normalizedName: normalizeVietnameseName(rawName),
        heSoLuong: toNumber(r[2], 0),
        phuCap: toNumber(r[3], 0),
        tongLuongThucLinh: toNumber(r[4], 0),
        tien1TietThuong: Number.isFinite(tien1TietThuong) ? Math.round(tien1TietThuong) : 0,
        tien1TietThuaGio: Math.round(tien1TietThuaGio),
        capHocNgach: String(r[7] ?? '').trim() || 'THCS',
      });
    }
  }

  if (records.length === 0) {
    throw new Error(
      'Không tìm thấy dữ liệu đơn giá hợp lệ trong file Excel. Vui lòng kiểm tra lại đúng mẫu 8 cột (STT, Họ và tên, Hệ số, Phụ cấp, Thực lĩnh, Tiền 1 tiết thường, Tiền 1 tiết thừa giờ, Cấp học).'
    );
  }

  return {
    sourceFile,
    isOverride,
    updatedAt: Date.now(),
    params,
    notes,
    records,
  };
}

function loadOvertimeRatesPayload(): OvertimeRatesPayload {
  if (fs.existsSync(OVERRIDE_JSON_PATH)) {
    try {
      const raw = fs.readFileSync(OVERRIDE_JSON_PATH, 'utf8');
      const parsed = JSON.parse(raw) as OvertimeRatesPayload;
      if (Array.isArray(parsed.records) && parsed.records.length > 0) {
        return parsed;
      }
    } catch (err) {
      console.warn('[Server] Failed reading override payroll file, falling back to default:', err);
    }
  }

  if (!fs.existsSync(DEFAULT_EXCEL_PATH)) {
    throw new Error('Không tìm thấy file bảng lương gốc trên máy chủ.');
  }
  const buffer = fs.readFileSync(DEFAULT_EXCEL_PATH);
  return parseOvertimeWorkbookBuffer(buffer, path.basename(DEFAULT_EXCEL_PATH), false);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '6mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const token = extractAdminToken(req);
    const session = verifyAdminToken(token);
    if (!session) {
      res.status(401).json({
        ok: false,
        error: 'Chưa xác thực phiên Quản trị viên hoặc phiên đã hết hạn.',
      });
      return;
    }
    next();
  };

  app.post('/api/auth/admin-login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.',
      });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!verifyAdminPassword(password)) {
      res.status(401).json({
        ok: false,
        error: 'Mật khẩu quản trị không chính xác. Vui lòng kiểm tra lại!',
      });
      return;
    }
    const { token, expiresAt } = issueAdminToken();
    res.cookie('dbk_admin_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api',
      maxAge: SESSION_TTL_MS,
    });
    res.json({ ok: true, role: 'admin', token, expiresAt });
  });

  app.post('/api/auth/teacher-login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.',
      });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!verifyTeacherPassword(password)) {
      res.status(401).json({
        ok: false,
        error: 'Mật khẩu giáo viên không chính xác. Vui lòng thử lại!',
      });
      return;
    }
    res.clearCookie('dbk_admin_session', { path: '/api' });
    res.json({ ok: true, role: 'teacher' });
  });

  app.get('/api/auth/verify', requireAdmin, (_req, res) => {
    res.json({ ok: true, role: 'admin' });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie('dbk_admin_session', { path: '/api' });
    res.json({ ok: true });
  });

  app.get('/api/admin/overtime-rates', requireAdmin, (_req, res) => {
    try {
      const payload = loadOvertimeRatesPayload();
      res.json({ ok: true, data: payload });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi đọc dữ liệu đơn giá thừa giờ.';
      res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/admin/overtime-rates/upload', requireAdmin, (req, res) => {
    try {
      const fileName = typeof req.body?.fileName === 'string' ? path.basename(req.body.fileName).trim() : '';
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      if (!fileName || !/\.xlsx$/i.test(fileName)) {
        res.status(400).json({ ok: false, error: 'Vui lòng chọn tệp Excel định dạng .xlsx.' });
        return;
      }
      if (!base64Data) {
        res.status(400).json({ ok: false, error: 'Dữ liệu tệp Excel bị trống.' });
        return;
      }
      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
        res.status(400).json({ ok: false, error: 'Kích thước tệp Excel không hợp lệ (tối đa 5 MB).' });
        return;
      }
      const parsed = parseOvertimeWorkbookBuffer(buffer, fileName, true);
      fs.mkdirSync(SERVER_DATA_DIR, { recursive: true });
      fs.writeFileSync(OVERRIDE_JSON_PATH, JSON.stringify(parsed, null, 2), 'utf8');
      res.json({ ok: true, data: parsed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể phân tích tệp Excel đơn giá.';
      res.status(400).json({ ok: false, error: msg });
    }
  });

  app.delete('/api/admin/overtime-rates/override', requireAdmin, (_req, res) => {
    try {
      if (fs.existsSync(OVERRIDE_JSON_PATH)) {
        fs.unlinkSync(OVERRIDE_JSON_PATH);
      }
      const payload = loadOvertimeRatesPayload();
      res.json({ ok: true, data: payload });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể khôi phục bảng đơn giá gốc.';
      res.status(500).json({ ok: false, error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
