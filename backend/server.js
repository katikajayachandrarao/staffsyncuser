import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { EventEmitter } from 'events';

dotenv.config();

const app = express();
const syncBus = new EventEmitter();
syncBus.setMaxListeners(100);

const configuredOrigins = [
  process.env.CLIENT_URL,
  process.env.CLIENT_URLS,
  process.env.APP_URL,
  'https://staffsync-flax.vercel.app',
  'https://staffsync-hrms-delta.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
]
  .filter(Boolean)
  .flatMap((value) => String(value).split(','))
  .map((origin) => origin.trim())
  .filter(Boolean);

const allowedOrigins = new Set(configuredOrigins);
const vercelStaffSyncPattern = /^https:\/\/staffsync[a-z0-9-]*\.vercel\.app$/i;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin) || vercelStaffSyncPattern.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json());

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['Admin', 'HR', 'Manager', 'Employee'], default: 'Employee' },
    department: { type: String, default: '' },
    jobTitle: { type: String, default: '' },
    phone: { type: String, default: '' },
    salary: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    emailVerified: { type: Boolean, default: true },
    otpRequired: { type: Boolean, default: false },
  },
  { timestamps: true }
);
const User = mongoose.model('User', userSchema);

const otpCodeSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    purpose: { type: String, enum: ['verify_email', 'login_otp'], required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);
const OtpCode = mongoose.model('OtpCode', otpCodeSchema);

const syncStateSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'global' },
    version: { type: Number, default: 1 },
    modules: { type: Map, of: Number, default: {} },
    lastModule: { type: String, default: 'system' },
    lastAction: { type: String, default: 'init' },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
const SyncState = mongoose.model('SyncState', syncStateSchema);

const attendanceSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true },
    checkIn: String,
    checkOut: String,
    status: { type: String, default: 'Present' },
  },
  { timestamps: true }
);
const Attendance = mongoose.model('Attendance', attendanceSchema);

const leaveSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    leaveType: String,
    fromDate: String,
    toDate: String,
    reason: String,
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    reviewedBy: String,
  },
  { timestamps: true }
);
const Leave = mongoose.model('Leave', leaveSchema);

const departmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    description: String,
    manager: String,
  },
  { timestamps: true }
);
const Department = mongoose.model('Department', departmentSchema);

const payrollSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    month: String,
    year: Number,
    basic: Number,
    allowances: Number,
    deductions: Number,
    netSalary: Number,
    paid: { type: Boolean, default: false },
  },
  { timestamps: true }
);
const Payroll = mongoose.model('Payroll', payrollSchema);

const announcementSchema = new mongoose.Schema(
  { title: String, message: String, createdBy: String },
  { timestamps: true }
);
const Announcement = mongoose.model('Announcement', announcementSchema);

const performanceSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    period: String,
    rating: Number,
    comments: String,
    reviewer: String,
  },
  { timestamps: true }
);
const Performance = mongoose.model('Performance', performanceSchema);

const shiftSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    shiftName: String,
    startTime: String,
    endTime: String,
    workDays: String,
  },
  { timestamps: true }
);
const Shift = mongoose.model('Shift', shiftSchema);

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    targetRoles: [{ type: String }],
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, default: 'info' },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);
const Notification = mongoose.model('Notification', notificationSchema);

let databaseConnection;
const databaseUri =
  process.env.MONGODB_URI ||
  (process.env.NODE_ENV === 'production' ? '' : 'mongodb://127.0.0.1:27017/staffsync');

async function ensureDatabaseConnection() {
  if (!databaseUri) {
    const err = new Error('MONGODB_URI is required in production');
    err.code = 'MONGODB_URI_MISSING';
    throw err;
  }
  if (mongoose.connection.readyState !== 1) {
    databaseConnection ||= mongoose.connect(databaseUri, { dbName: 'staffsync', authSource: 'admin' });
    await databaseConnection;
  }
}

app.get('/api/health', async (req, res) => {
  let database = 'disconnected';
  try {
    await ensureDatabaseConnection();
    database = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  } catch {
    databaseConnection = undefined;
  }
  res.json({
    status: 'ok',
    app: 'StaffSync API',
    database,
    realtime: true,
    emailOtp: Boolean(process.env.RESEND_API_KEY),
  });
});

app.use(async (req, res, next) => {
  try {
    await ensureDatabaseConnection();
    next();
  } catch (err) {
    databaseConnection = undefined;
    // Never log the connection URI or raw driver message; keep credentials out of logs.
    console.error('MongoDB connection failed:', err.code || err.name || 'UNKNOWN_ERROR');
    res.status(503).json({ message: 'Database unavailable' });
  }
});

const getJwtSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured on the server');
  }
  return process.env.JWT_SECRET;
};

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role, name: user.name }, getJwtSecret(), { expiresIn: '1d' });

const auth = (req, res, next) => {
  try {
    const headerToken = (req.headers.authorization || '').replace('Bearer ', '');
    const token = headerToken || String(req.query.token || '');
    if (!token) return res.status(401).json({ message: 'Authentication required' });
    req.user = jwt.verify(token, getJwtSecret());
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ message: 'You do not have permission to perform this action' });

const safeUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  department: u.department,
  jobTitle: u.jobTitle,
  phone: u.phone || '',
  active: u.active,
  emailVerified: Boolean(u.emailVerified),
  otpRequired: u.otpRequired !== false,
});

async function createNotification({ recipient = null, targetRoles = [], title, message, type = 'info' }) {
  try {
    await Notification.create({ recipient, targetRoles, title, message, type });
    await bumpSync('notifications', 'create');
  } catch (err) {
    console.error('Notification creation failed:', err.message);
  }
}

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const hashOtp = (email, purpose, otp) =>
  crypto.createHmac('sha256', getJwtSecret()).update(`${email}:${purpose}:${otp}`).digest('hex');

async function bumpSync(moduleName, action = 'update') {
  try {
    const now = new Date();
    const state = await SyncState.findOneAndUpdate(
      { key: 'global' },
      {
        $inc: { version: 1, [`modules.${moduleName}`]: 1 },
        $set: { lastModule: moduleName, lastAction: action, updatedAt: now },
      },
      { upsert: true, new: true }
    );
    syncBus.emit('sync', {
      version: state.version,
      modules: Object.fromEntries(state.modules || []),
      lastModule: state.lastModule,
      lastAction: state.lastAction,
      updatedAt: state.updatedAt,
    });
    return state;
  } catch (err) {
    console.error('Sync state update failed:', err.message);
    return null;
  }
}

async function sendOtpEmail(toEmail, name, otp, purpose) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(`[DEV OTP] ${purpose} for ${toEmail}: ${otp}`);
      return;
    }
    const err = new Error('Email service (RESEND_API_KEY) is not configured');
    err.status = 500;
    throw err;
  }

  const from = process.env.RESEND_FROM || 'StaffSync HRMS <onboarding@resend.dev>';
  const isVerify = purpose === 'verify_email';
  const subject = isVerify
    ? `${otp} is your StaffSync email verification code`
    : `${otp} is your StaffSync sign-in OTP`;
  const heading = isVerify ? 'Verify your email address' : 'Confirm your sign-in';
  const subtext = isVerify
    ? 'Use the 6-digit verification code below to activate your StaffSync HRMS account.'
    : 'Enter the 6-digit one-time passcode below to sign in to StaffSync HRMS.';

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;background:#ffffff;">
      <div style="font-size:12px;font-weight:700;letter-spacing:1.2px;color:#5555cb;text-transform:uppercase;">StaffSync HRMS</div>
      <h2 style="margin:8px 0 10px;color:#182238;font-size:22px;">${heading}</h2>
      <p style="color:#566075;font-size:14px;line-height:1.6;">Hi ${name || 'there'},<br/>${subtext}</p>
      <div style="margin:24px 0;padding:18px;border-radius:10px;background:#f4f5ff;text-align:center;border:1px solid #dfe2ff;">
        <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#273249;">${otp}</div>
      </div>
      <p style="color:#858da0;font-size:12px;line-height:1.5;">This code expires in 10 minutes. If you did not request this code, you can safely ignore this email.</p>
    </div>
  `;

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [toEmail],
      subject,
      html,
    }),
  });

  if (!response.ok) {
    let message = 'Unable to send verification email';
    try {
      const errData = await response.json();
      if (errData?.message) message = errData.message;
    } catch {
      // ignore json parse failure
    }
    const err = new Error(message);
    err.status = response.status === 403 || response.status === 422 ? 400 : 502;
    throw err;
  }
}

async function issueOtp(email, name, purpose, { enforceCooldown = false } = {}) {
  const existing = await OtpCode.findOne({ email, purpose }).sort({ createdAt: -1 });
  if (enforceCooldown && existing && Date.now() - existing.createdAt.getTime() < 30 * 1000) {
    const waitSeconds = Math.ceil((30 * 1000 - (Date.now() - existing.createdAt.getTime())) / 1000);
    const err = new Error(`Please wait ${waitSeconds}s before requesting a new OTP`);
    err.status = 429;
    throw err;
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtp(email, purpose, otp);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await OtpCode.deleteMany({ email, purpose });
  await OtpCode.create({ email, purpose, codeHash, expiresAt });
  await sendOtpEmail(email, name, otp, purpose);
}

async function verifyStoredOtp(email, otp, purpose) {
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    const err = new Error('Please enter a valid 6-digit OTP');
    err.status = 400;
    throw err;
  }

  const record = await OtpCode.findOne({ email, purpose }).sort({ createdAt: -1 });
  if (!record || record.expiresAt.getTime() < Date.now()) {
    const err = new Error('OTP has expired or was not found. Request a new code.');
    err.status = 400;
    throw err;
  }

  if (record.attempts >= 5) {
    await OtpCode.deleteMany({ email, purpose });
    const err = new Error('Too many invalid OTP attempts. Request a new code.');
    err.status = 429;
    throw err;
  }

  const expectedHash = hashOtp(email, purpose, cleanOtp);
  if (record.codeHash !== expectedHash) {
    record.attempts += 1;
    await record.save();
    const err = new Error('Invalid OTP code. Please check your email and try again.');
    err.status = 400;
    throw err;
  }

  await OtpCode.deleteMany({ email, purpose });
}

async function ensureDemoData(adminUser) {
  if ((await Department.countDocuments()) > 0) return false;

  await Department.insertMany([
    { name: 'Engineering', description: 'Core platform and product engineering', manager: 'Rohan Verma' },
    { name: 'Human Resources', description: 'People operations, hiring, and culture', manager: 'Ananya Sharma' },
    { name: 'Product & Design', description: 'UX research, product design, and roadmap', manager: 'Priya Nair' },
    { name: 'Finance & Operations', description: 'Payroll, compliance, and workplace ops', manager: 'Arjun Patel' },
  ]);

  const demoSpecs = [
    { name: 'Ananya Sharma', email: 'ananya.sharma@staffsync.demo', role: 'HR', department: 'Human Resources', jobTitle: 'HR Lead', phone: '+91 98201 11223', salary: 78000 },
    { name: 'Rohan Verma', email: 'rohan.verma@staffsync.demo', role: 'Manager', department: 'Engineering', jobTitle: 'Engineering Manager', phone: '+91 98201 44556', salary: 115000 },
    { name: 'Priya Nair', email: 'priya.nair@staffsync.demo', role: 'Employee', department: 'Product & Design', jobTitle: 'Senior UI Designer', phone: '+91 98201 77889', salary: 82000 },
    { name: 'Arjun Patel', email: 'arjun.patel@staffsync.demo', role: 'Employee', department: 'Engineering', jobTitle: 'Full Stack Developer', phone: '+91 98201 99001', salary: 88000 },
  ];

  const demoUsers = [];
  for (const spec of demoSpecs) {
    let u = await User.findOne({ email: spec.email });
    if (!u) {
      const randomPass = crypto.randomBytes(16).toString('hex');
      u = await User.create({
        ...spec,
        password: await bcrypt.hash(randomPass, 10),
        emailVerified: true,
        otpRequired: false,
      });
    }
    demoUsers.push(u);
  }

  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = new Date().toLocaleString('en-US', { month: 'long' });
  const currentYear = new Date().getFullYear();

  await Attendance.insertMany([
    { employee: demoUsers[0]._id, date: today, checkIn: '09:15 AM', checkOut: '06:05 PM', status: 'Present' },
    { employee: demoUsers[1]._id, date: today, checkIn: '09:30 AM', status: 'Present' },
    { employee: demoUsers[2]._id, date: today, checkIn: '09:42 AM', status: 'Present' },
  ]);

  await Leave.insertMany([
    { employee: demoUsers[2]._id, leaveType: 'Casual', fromDate: today, toDate: today, reason: 'Family appointment', status: 'Pending' },
    { employee: demoUsers[3]._id, leaveType: 'Annual', fromDate: today, toDate: today, reason: 'Planned annual break', status: 'Approved', reviewedBy: adminUser?.name || 'Admin' },
    { employee: demoUsers[0]._id, leaveType: 'Sick', fromDate: today, toDate: today, reason: 'Dental checkup', status: 'Rejected', reviewedBy: adminUser?.name || 'Admin' },
  ]);

  await Payroll.insertMany([
    { employee: demoUsers[0]._id, month: currentMonth, year: currentYear, basic: 65000, allowances: 18000, deductions: 5000, netSalary: 78000, paid: true },
    { employee: demoUsers[1]._id, month: currentMonth, year: currentYear, basic: 95000, allowances: 28000, deductions: 8000, netSalary: 115000, paid: true },
    { employee: demoUsers[2]._id, month: currentMonth, year: currentYear, basic: 70000, allowances: 17000, deductions: 5000, netSalary: 82000, paid: false },
  ]);

  await Performance.insertMany([
    { employee: demoUsers[3]._id, period: `Q4 ${currentYear}`, rating: 5, comments: 'Delivered realtime dashboard sync ahead of schedule.', reviewer: 'Rohan Verma' },
    { employee: demoUsers[2]._id, period: `Q4 ${currentYear}`, rating: 4, comments: 'Strong UI consistency and responsive design execution.', reviewer: adminUser?.name || 'Admin' },
  ]);

  await Shift.insertMany([
    { employee: demoUsers[1]._id, shiftName: 'Core Day Shift', startTime: '09:30', endTime: '18:30', workDays: 'Mon–Fri' },
    { employee: demoUsers[2]._id, shiftName: 'Flexible Hybrid', startTime: '10:00', endTime: '19:00', workDays: 'Mon–Fri' },
    { employee: demoUsers[3]._id, shiftName: 'Core Day Shift', startTime: '09:30', endTime: '18:30', workDays: 'Mon–Fri' },
  ]);

  await Announcement.insertMany([
    { title: 'Welcome to StaffSync HRMS', message: 'Centralized attendance, leave, payroll, shifts, and realtime updates are now live.', createdBy: adminUser?.name || 'Admin' },
    { title: 'Q4 Performance Reviews Open', message: 'Managers can submit quarterly evaluations in the Performance module.', createdBy: 'Ananya Sharma' },
  ]);

  await Notification.insertMany([
    { targetRoles: ['Admin', 'HR', 'Manager'], title: 'Demo workspace ready', message: 'Synthetic demo employees, departments, leaves, and payroll records have been loaded.', type: 'info' },
    { targetRoles: ['Admin', 'HR', 'Manager'], title: 'Pending leave review', message: 'Priya Nair submitted a Casual leave request awaiting approval.', type: 'leave' },
  ]);

  await bumpSync('dashboard', 'seed');
  return true;
}

app.post('/api/auth/register', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { name, password, department, jobTitle, bootstrapSecret } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: 'Password must contain at least 8 characters' });
    }

    const existing = await User.findOne({ email });
    if (existing && existing.emailVerified) {
      return res.status(409).json({ message: 'Email is already registered' });
    }

    const hasAdmin = await User.exists({ role: 'Admin' });
    const adminSetupCode = process.env.BOOTSTRAP_SECRET || process.env.BOOTSTRAP_ADMIN_SECRET;
    const grantsAdmin = !hasAdmin || Boolean(adminSetupCode && bootstrapSecret === adminSetupCode);

    const passwordHash = await bcrypt.hash(password, 10);
    let user;
    if (existing) {
      existing.name = name;
      existing.password = passwordHash;
      existing.department = department || '';
      existing.jobTitle = jobTitle || '';
      existing.role = grantsAdmin ? 'Admin' : existing.role;
      existing.emailVerified = true;
      existing.otpRequired = false;
      user = await existing.save();
    } else {
      user = await User.create({
        name,
        email,
        password: passwordHash,
        role: grantsAdmin ? 'Admin' : 'Employee',
        department,
        jobTitle,
        emailVerified: true,
        otpRequired: false,
      });
    }

    if (user.role === 'Admin') {
      await ensureDemoData(user);
    }

    await bumpSync('employees', 'register');
    const token = signToken(user);
    res.status(201).json({ token, user: safeUser(user) });
  } catch (e) {
    res.status(e.status || 500).json({ message: e.message });
  }
});

app.post('/api/auth/verify-email', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const { otp } = req.body;
    if (!email || !otp) return res.status(400).json({ message: 'Email and OTP are required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: 'Account not found' });

    await verifyStoredOtp(email, otp, 'verify_email');
    user.emailVerified = true;
    await user.save();
    await bumpSync('employees', 'verify');

    const token = signToken(user);
    res.json({ token, user: safeUser(user) });
  } catch (e) {
    res.status(e.status || 500).json({ message: e.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(req.body.password || '', user.password))) {
      return res.status(401).json({ message: 'Incorrect email or password' });
    }

    let changed = false;
    if (!user.emailVerified) {
      user.emailVerified = true;
      user.otpRequired = false;
      changed = true;
    }
    if (!(await User.exists({ role: 'Admin' }))) {
      user.role = 'Admin';
      changed = true;
    }
    if (changed) await user.save();

    if (user.role === 'Admin') {
      await ensureDemoData(user);
    }

    const token = signToken(user);
    res.json({ token, user: safeUser(user) });
  } catch (e) {
    res.status(e.status || 500).json({ message: e.message });
  }
});

app.post('/api/auth/request-otp', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const purpose = req.body.purpose === 'verify_email' ? 'verify_email' : 'login_otp';
    if (!email) return res.status(400).json({ message: 'Email is required' });

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: 'No account found with this email. Create an account first.' });
    }

    const effectivePurpose = user.emailVerified ? purpose : 'verify_email';
    await issueOtp(email, user.name, effectivePurpose, { enforceCooldown: true });

    res.json({
      ok: true,
      requiresOtp: effectivePurpose === 'login_otp',
      requiresVerification: effectivePurpose === 'verify_email',
      email,
      purpose: effectivePurpose,
      message: 'A 6-digit OTP has been sent to your email.',
    });
  } catch (e) {
    res.status(e.status || 500).json({ message: e.message });
  }
});

app.post('/api/auth/verify-otp', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const purpose = req.body.purpose === 'verify_email' ? 'verify_email' : 'login_otp';
    const { otp } = req.body;
    if (!email || !otp) return res.status(400).json({ message: 'Email and OTP are required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: 'Account not found' });

    await verifyStoredOtp(email, otp, purpose);
    if (!user.emailVerified) {
      user.emailVerified = true;
      await user.save();
      await bumpSync('employees', 'verify');
    }

    const token = signToken(user);
    res.json({ token, user: safeUser(user) });
  } catch (e) {
    res.status(e.status || 500).json({ message: e.message });
  }
});

app.patch('/api/auth/security', auth, async (req, res) => {
  try {
    const otpRequired = Boolean(req.body.otpRequired);
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { otpRequired },
      { new: true }
    );
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(safeUser(user));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

app.get('/api/auth/me', auth, async (req, res) => {
  const u = await User.findById(req.user.id);
  if (!u) return res.status(404).json({ message: 'User not found' });
  if (u.role !== 'Admin' && !(await User.exists({ role: 'Admin' }))) {
    u.role = 'Admin';
    await u.save();
    await ensureDemoData(u);
    return res.json({ ...safeUser(u), token: signToken(u) });
  }
  if (u.role === 'Admin' && (await Department.countDocuments()) === 0) {
    await ensureDemoData(u);
  }
  res.json(safeUser(u));
});

app.get('/api/profile', auth, async (req, res) => {
  const u = await User.findById(req.user.id);
  if (!u) return res.status(404).json({ message: 'User not found' });
  res.json(safeUser(u));
});

app.patch('/api/profile', auth, async (req, res) => {
  try {
    const allowedUpdates = {};
    if (typeof req.body.name === 'string' && req.body.name.trim()) {
      allowedUpdates.name = req.body.name.trim();
    }
    if (typeof req.body.phone === 'string') allowedUpdates.phone = req.body.phone.trim();
    if (typeof req.body.department === 'string') allowedUpdates.department = req.body.department.trim();
    if (typeof req.body.jobTitle === 'string') allowedUpdates.jobTitle = req.body.jobTitle.trim();
    if (typeof req.body.otpRequired === 'boolean') allowedUpdates.otpRequired = req.body.otpRequired;

    const u = await User.findByIdAndUpdate(req.user.id, allowedUpdates, {
      new: true,
      runValidators: true,
    });
    if (!u) return res.status(404).json({ message: 'User not found' });
    await bumpSync('employees', 'profile');
    res.json(safeUser(u));
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

app.get('/api/realtime/state', auth, async (req, res) => {
  let state = await SyncState.findOne({ key: 'global' });
  if (!state) {
    state = await SyncState.create({ key: 'global', version: 1, modules: {}, lastModule: 'system', lastAction: 'init' });
  }
  res.json({
    version: state.version,
    modules: Object.fromEntries(state.modules || []),
    lastModule: state.lastModule,
    lastAction: state.lastAction,
    updatedAt: state.updatedAt,
    serverTime: new Date().toISOString(),
  });
});

app.get('/api/realtime/stream', auth, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let state = await SyncState.findOne({ key: 'global' });
  if (!state) {
    state = await SyncState.create({ key: 'global', version: 1, modules: {} });
  }
  const initialPayload = {
    version: state.version,
    modules: Object.fromEntries(state.modules || []),
    lastModule: state.lastModule,
    lastAction: state.lastAction,
    updatedAt: state.updatedAt,
  };
  res.write(`event: sync\ndata: ${JSON.stringify(initialPayload)}\n\n`);

  const onSync = (payload) => {
    res.write(`event: sync\ndata: ${JSON.stringify(payload)}\n\n`);
  };
  syncBus.on('sync', onSync);

  const heartbeat = setInterval(() => {
    res.write(`: heartbeat ${Date.now()}\n\n`);
  }, 15000);

  req.on('close', () => {
    clearInterval(heartbeat);
    syncBus.off('sync', onSync);
  });
});

app.post('/api/demo/seed', auth, allow('Admin'), async (req, res) => {
  const seeded = await ensureDemoData({ name: req.user.name });
  res.json({ ok: true, seeded, message: seeded ? 'Demo data loaded.' : 'Demo data already exists.' });
});

app.get('/api/dashboard', auth, async (req, res) => {
  if (req.user.role === 'Admin' && (await Department.countDocuments()) === 0) {
    await ensureDemoData({ name: req.user.name });
  }
  const today = new Date().toISOString().slice(0, 10);
  const leaveFilter = req.user.role === 'Employee' ? { employee: req.user.id } : {};
  const [
    employees,
    departments,
    pendingLeaves,
    todayAttendance,
    recentLeaves,
    announcements,
    myTodayAttendance,
    myPendingLeaves,
    myShifts,
    latestPayroll,
    unreadNotifications,
  ] = await Promise.all([
    User.countDocuments({ active: true }),
    Department.countDocuments(),
    Leave.countDocuments(req.user.role === 'Employee' ? { employee: req.user.id, status: 'Pending' } : { status: 'Pending' }),
    Attendance.countDocuments({ date: today }),
    Leave.find(leaveFilter).populate('employee', 'name').sort({ createdAt: -1 }).limit(5),
    Announcement.find().sort({ createdAt: -1 }).limit(4),
    Attendance.findOne({ employee: req.user.id, date: today }),
    Leave.countDocuments({ employee: req.user.id, status: 'Pending' }),
    Shift.find({ employee: req.user.id }).sort({ createdAt: -1 }).limit(2),
    Payroll.findOne({ employee: req.user.id }).sort({ year: -1, createdAt: -1 }),
    Notification.countDocuments({
      $and: [
        { $or: [{ recipient: req.user.id }, { targetRoles: req.user.role }, { recipient: null, targetRoles: { $size: 0 } }] },
        { readBy: { $ne: req.user.id } },
      ],
    }),
  ]);
  res.json({
    employees,
    departments,
    pendingLeaves,
    todayAttendance,
    recentLeaves,
    announcements,
    myTodayAttendance,
    myPendingLeaves,
    myShifts,
    latestPayroll,
    unreadNotifications,
  });
});

app.get('/api/employees', auth, async (req, res) => {
  const q = req.query.q;
  const filter = q
    ? {
        $or: [
          { name: { $regex: q, $options: 'i' } },
          { email: { $regex: q, $options: 'i' } },
          { department: { $regex: q, $options: 'i' } },
        ],
      }
    : {};
  const users = await User.find(filter).sort({ createdAt: -1 });
  res.json(users.map(safeUser));
});

app.post('/api/employees', auth, allow('Admin', 'HR'), async (req, res) => {
  try {
    const { name, email, password, role, department, jobTitle, phone, salary } = req.body;
    const normalizedEmail = normalizeEmail(email);
    if (!name || !normalizedEmail || !password) {
      return res.status(400).json({ message: 'Name, email and temporary password are required' });
    }
    const user = await User.create({
      name,
      email: normalizedEmail,
      password: await bcrypt.hash(password, 10),
      role: role || 'Employee',
      department,
      jobTitle,
      phone,
      salary: Number(salary) || 0,
      emailVerified: true,
      otpRequired: true,
    });
    await bumpSync('employees', 'create');
    res.status(201).json(safeUser(user));
  } catch (e) {
    res.status(400).json({ message: e.code === 11000 ? 'Email already exists' : e.message });
  }
});

app.patch('/api/employees/:id', auth, allow('Admin', 'HR'), async (req, res) => {
  try {
    const updates = { ...req.body };
    delete updates.password;
    const u = await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!u) return res.status(404).json({ message: 'Employee not found' });
    await bumpSync('employees', 'update');
    res.json(safeUser(u));
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

app.delete('/api/employees/:id', auth, allow('Admin'), async (req, res) => {
  if (req.params.id === req.user.id) {
    return res.status(400).json({ message: 'You cannot delete your own account' });
  }
  await User.findByIdAndDelete(req.params.id);
  await bumpSync('employees', 'delete');
  res.json({ message: 'Employee deleted' });
});

app.get('/api/departments', auth, async (req, res) => res.json(await Department.find().sort({ name: 1 })));

app.post('/api/departments', auth, allow('Admin', 'HR'), async (req, res) => {
  try {
    const dept = await Department.create(req.body);
    await bumpSync('departments', 'create');
    res.status(201).json(dept);
  } catch (e) {
    res.status(400).json({ message: e.code === 11000 ? 'Department already exists' : e.message });
  }
});

app.delete('/api/departments/:id', auth, allow('Admin', 'HR'), async (req, res) => {
  await Department.findByIdAndDelete(req.params.id);
  await bumpSync('departments', 'delete');
  res.json({ message: 'Department deleted' });
});

app.get('/api/attendance', auth, async (req, res) => {
  const filter = req.user.role === 'Employee' ? { employee: req.user.id } : {};
  res.json(await Attendance.find(filter).populate('employee', 'name department').sort({ date: -1 }).limit(100));
});

app.post('/api/attendance/check-in', auth, async (req, res) => {
  const date = new Date().toISOString().slice(0, 10);
  let record = await Attendance.findOne({ employee: req.user.id, date });
  if (record?.checkIn) return res.status(409).json({ message: 'You have already checked in today' });
  if (!record) record = new Attendance({ employee: req.user.id, date });
  record.checkIn = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  await record.save();
  await bumpSync('attendance', 'check-in');
  res.json(record);
});

app.post('/api/attendance/check-out', auth, async (req, res) => {
  const date = new Date().toISOString().slice(0, 10);
  const record = await Attendance.findOne({ employee: req.user.id, date });
  if (!record?.checkIn) return res.status(400).json({ message: 'Please check in first' });
  if (record.checkOut) return res.status(409).json({ message: 'You have already checked out' });
  record.checkOut = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  await record.save();
  await bumpSync('attendance', 'check-out');
  res.json(record);
});

app.get('/api/leaves', auth, async (req, res) => {
  const filter = req.user.role === 'Employee' ? { employee: req.user.id } : {};
  res.json(await Leave.find(filter).populate('employee', 'name department').sort({ createdAt: -1 }));
});

app.post('/api/leaves', auth, async (req, res) => {
  const { leaveType, fromDate, toDate, reason } = req.body;
  if (!leaveType || !fromDate || !toDate || !reason) {
    return res.status(400).json({ message: 'Please complete all leave fields' });
  }
  const leave = await Leave.create({ employee: req.user.id, leaveType, fromDate, toDate, reason });
  await createNotification({
    targetRoles: ['Admin', 'HR', 'Manager'],
    title: 'New leave request',
    message: `${req.user.name} applied for ${leaveType} leave (${fromDate} to ${toDate}).`,
    type: 'leave',
  });
  await bumpSync('leaves', 'create');
  res.status(201).json(leave);
});

app.patch('/api/leaves/:id/status', auth, allow('Admin', 'HR', 'Manager'), async (req, res) => {
  if (!['Approved', 'Rejected'].includes(req.body.status)) {
    return res.status(400).json({ message: 'Invalid leave status' });
  }
  const leave = await Leave.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status, reviewedBy: req.user.name },
    { new: true }
  ).populate('employee', 'name');
  if (!leave) return res.status(404).json({ message: 'Leave request not found' });
  await createNotification({
    recipient: leave.employee?._id || leave.employee,
    title: `Leave ${req.body.status.toLowerCase()}`,
    message: `Your ${leave.leaveType} leave request was ${req.body.status.toLowerCase()} by ${req.user.name}.`,
    type: 'leave',
  });
  await bumpSync('leaves', 'status');
  res.json(leave);
});

app.get('/api/payroll', auth, async (req, res) => {
  const filter = ['Admin', 'HR'].includes(req.user.role) ? {} : { employee: req.user.id };
  res.json(await Payroll.find(filter).populate('employee', 'name department').sort({ year: -1, month: 1 }));
});

app.post('/api/payroll', auth, allow('Admin', 'HR'), async (req, res) => {
  try {
    const basic = Number(req.body.basic) || 0;
    const allowances = Number(req.body.allowances) || 0;
    const deductions = Number(req.body.deductions) || 0;
    const payroll = await Payroll.create({
      ...req.body,
      basic,
      allowances,
      deductions,
      netSalary: basic + allowances - deductions,
      employee: req.body.employee,
    });
    await createNotification({
      recipient: req.body.employee,
      title: 'Payroll record added',
      message: `Salary statement for ${req.body.month} ${req.body.year} has been published.`,
      type: 'payroll',
    });
    await bumpSync('payroll', 'create');
    res.status(201).json(payroll);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

app.patch('/api/payroll/:id/paid', auth, allow('Admin', 'HR'), async (req, res) => {
  const p = await Payroll.findByIdAndUpdate(req.params.id, { paid: true }, { new: true });
  if (p) {
    await createNotification({
      recipient: p.employee,
      title: 'Salary paid',
      message: `Your salary for ${p.month} ${p.year} has been marked as paid.`,
      type: 'payroll',
    });
  }
  await bumpSync('payroll', 'paid');
  res.json(p);
});

app.get('/api/announcements', auth, async (req, res) => res.json(await Announcement.find().sort({ createdAt: -1 })));

app.post('/api/announcements', auth, allow('Admin', 'HR', 'Manager'), async (req, res) => {
  const announcement = await Announcement.create({ ...req.body, createdBy: req.user.name });
  await createNotification({
    title: req.body.title || 'Company announcement',
    message: req.body.message || 'A new company update was posted.',
    type: 'announcement',
  });
  await bumpSync('announcements', 'create');
  res.status(201).json(announcement);
});

app.get('/api/performance', auth, async (req, res) => {
  const filter = req.user.role === 'Employee' ? { employee: req.user.id } : {};
  res.json(await Performance.find(filter).populate('employee', 'name department').sort({ createdAt: -1 }));
});

app.post('/api/performance', auth, allow('Admin', 'HR', 'Manager'), async (req, res) => {
  const perf = await Performance.create({ ...req.body, reviewer: req.user.name });
  await createNotification({
    recipient: req.body.employee,
    title: 'New performance review',
    message: `${req.user.name} submitted a review for ${req.body.period}.`,
    type: 'performance',
  });
  await bumpSync('performance', 'create');
  res.status(201).json(perf);
});

app.get('/api/shifts', auth, async (req, res) => {
  const filter = req.user.role === 'Employee' ? { employee: req.user.id } : {};
  res.json(await Shift.find(filter).populate('employee', 'name department'));
});

app.post('/api/shifts', auth, allow('Admin', 'HR', 'Manager'), async (req, res) => {
  const shift = await Shift.create(req.body);
  await createNotification({
    recipient: req.body.employee,
    title: 'Work shift assigned',
    message: `Assigned ${req.body.shiftName} (${req.body.startTime}–${req.body.endTime}).`,
    type: 'shift',
  });
  await bumpSync('shifts', 'create');
  res.status(201).json(shift);
});

app.get('/api/notifications', auth, async (req, res) => {
  const items = await Notification.find({
    $or: [
      { recipient: req.user.id },
      { targetRoles: req.user.role },
      { recipient: null, targetRoles: { $size: 0 } },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(20);

  const formatted = items.map((n) => ({
    _id: n._id,
    title: n.title,
    message: n.message,
    type: n.type,
    createdAt: n.createdAt,
    read: (n.readBy || []).some((id) => String(id) === String(req.user.id)),
  }));
  res.json(formatted);
});

app.patch('/api/notifications/read-all', auth, async (req, res) => {
  await Notification.updateMany(
    {
      $or: [
        { recipient: req.user.id },
        { targetRoles: req.user.role },
        { recipient: null, targetRoles: { $size: 0 } },
      ],
    },
    { $addToSet: { readBy: req.user.id } }
  );
  res.json({ ok: true });
});

app.get('/api/reports/summary', auth, allow('Admin', 'HR', 'Manager'), async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const [users, departments, leaves, payrolls, attendanceToday, performances] = await Promise.all([
    User.find().select('name department role active'),
    Department.find(),
    Leave.find(),
    Payroll.find(),
    Attendance.find({ date: today }),
    Performance.find(),
  ]);

  const byRole = users.reduce((acc, u) => {
    acc[u.role] = (acc[u.role] || 0) + 1;
    return acc;
  }, {});
  const leaveStats = leaves.reduce((acc, l) => {
    acc[l.status] = (acc[l.status] || 0) + 1;
    return acc;
  }, {});
  const totalPayroll = payrolls.reduce((sum, p) => sum + (Number(p.netSalary) || 0), 0);
  const paidPayroll = payrolls.filter((p) => p.paid).reduce((sum, p) => sum + (Number(p.netSalary) || 0), 0);
  const avgRating = performances.length
    ? Number((performances.reduce((s, p) => s + (Number(p.rating) || 0), 0) / performances.length).toFixed(2))
    : 0;

  res.json({
    generatedAt: new Date().toISOString(),
    totals: {
      employees: users.length,
      activeEmployees: users.filter((u) => u.active).length,
      departments: departments.length,
      attendanceToday: attendanceToday.length,
      totalLeaves: leaves.length,
      totalPayroll,
      paidPayroll,
      avgRating,
    },
    byRole,
    leaveStats,
  });
});

app.get('/api/external/holidays', auth, async (req, res) => {
  const year = new Date().getFullYear();
  const country = String(req.query.country || 'IN').toUpperCase();
  const fallback = [
    { date: `${year}-01-26`, localName: 'Republic Day', name: 'Republic Day' },
    { date: `${year}-08-15`, localName: 'Independence Day', name: 'Independence Day' },
    { date: `${year}-10-02`, localName: 'Gandhi Jayanti', name: 'Gandhi Jayanti' },
    { date: `${year}-12-25`, localName: 'Christmas Day', name: 'Christmas Day' },
  ];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return res.json({ source: 'fallback', country, holidays: fallback });
    const data = await resp.json();
    if (!Array.isArray(data) || data.length === 0) {
      return res.json({ source: 'fallback', country, holidays: fallback });
    }
    return res.json({ source: 'nager.at', country, holidays: data.slice(0, 8) });
  } catch {
    return res.json({ source: 'fallback', country, holidays: fallback });
  }
});

app.get('/api/external/rates', auth, async (req, res) => {
  const fallback = { INR: 1, USD: 0.0119, EUR: 0.011, GBP: 0.0094, AED: 0.0437 };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch('https://open.er-api.com/v6/latest/INR', { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return res.json({ source: 'fallback', base: 'INR', rates: fallback });
    const data = await resp.json();
    const r = data?.rates || {};
    return res.json({
      source: 'open.er-api.com',
      base: 'INR',
      rates: {
        INR: 1,
        USD: r.USD || fallback.USD,
        EUR: r.EUR || fallback.EUR,
        GBP: r.GBP || fallback.GBP,
        AED: r.AED || fallback.AED,
      },
    });
  } catch {
    return res.json({ source: 'fallback', base: 'INR', rates: fallback });
  }
});

app.get('/api/external/quote', auth, async (req, res) => {
  const fallback = {
    quote: 'Great teams succeed when clarity, trust, and execution stay in sync.',
    author: 'StaffSync Daily Brief',
  };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch('https://dummyjson.com/quotes/random', { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return res.json({ source: 'fallback', ...fallback });
    const data = await resp.json();
    if (!data?.quote) return res.json({ source: 'fallback', ...fallback });
    return res.json({ source: 'dummyjson', quote: data.quote, author: data.author || 'Unknown' });
  } catch {
    return res.json({ source: 'fallback', ...fallback });
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Server error' });
});

if (!process.env.VERCEL) {
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`StaffSync API listening on ${port}`));
}

export default app;
