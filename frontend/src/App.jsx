import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Routes, Route, Navigate, NavLink, Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  LayoutDashboard,
  Users,
  Building2,
  CalendarCheck,
  CalendarDays,
  Wallet,
  Megaphone,
  LogOut,
  Menu,
  X,
  Search,
  Bell,
  Plus,
  ArrowUpRight,
  Clock3,
  CheckCircle2,
  BriefcaseBusiness,
  TrendingUp,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'https://staffsync-api-delta.vercel.app/api',
});

API.interceptors.request.use((config) => {
  const token = localStorage.getItem('staffsync_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const nav = [
  ['Overview', '/', LayoutDashboard],
  ['Employees', '/employees', Users],
  ['Departments', '/departments', Building2],
  ['Attendance', '/attendance', CalendarCheck],
  ['Leave Management', '/leaves', CalendarDays],
  ['Payroll', '/payroll', Wallet],
  ['Performance', '/performance', TrendingUp],
  ['Work Shifts', '/shifts', Clock3],
  ['Announcements', '/announcements', Megaphone],
];

const money = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n || 0);

const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('staffsync_realtime') : null;

function broadcastSync(moduleName = 'global') {
  syncChannel?.postMessage({ type: 'sync', module: moduleName, at: Date.now() });
}

function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('staffsync_user'));
    } catch {
      return null;
    }
  });
  const [mobile, setMobile] = useState(false);
  const [syncVersion, setSyncVersion] = useState(1);
  const [syncState, setSyncState] = useState({ status: 'Live', lastModule: 'system' });
  const versionRef = useRef(1);
  const navigate = useNavigate();

  const logout = () => {
    localStorage.clear();
    setUser(null);
    navigate('/login');
  };

  const triggerLocalRefresh = useCallback((moduleName = 'global') => {
    versionRef.current += 1;
    setSyncVersion(versionRef.current);
    setSyncState({ status: 'Live', lastModule: moduleName });
    broadcastSync(moduleName);
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;

    const pollState = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const { data } = await API.get('/realtime/state');
        if (cancelled) return;
        if (data?.version && data.version !== versionRef.current) {
          versionRef.current = data.version;
          setSyncVersion(data.version);
          setSyncState({ status: 'Live', lastModule: data.lastModule || 'sync' });
        }
      } catch (err) {
        if (err.response?.status === 401) {
          localStorage.clear();
          setUser(null);
          navigate('/login');
        }
      }
    };

    pollState();
    const timer = setInterval(pollState, 3000);
    const onFocus = () => pollState();
    window.addEventListener('focus', onFocus);

    const onChannel = () => {
      versionRef.current += 1;
      setSyncVersion(versionRef.current);
    };
    syncChannel?.addEventListener('message', onChannel);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      syncChannel?.removeEventListener('message', onChannel);
    };
  }, [user, navigate]);

  const toggleOtpSetting = async () => {
    try {
      const nextValue = user.otpRequired === false;
      const { data } = await API.patch('/auth/security', { otpRequired: nextValue });
      localStorage.setItem('staffsync_user', JSON.stringify(data));
      setUser(data);
    } catch {
      // keep existing state on transient error
    }
  };

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Auth onLogin={(u) => setUser(u)} />} />
        <Route path="/register" element={<Auth register onLogin={(u) => setUser(u)} />} />
        <Route path="*" element={<Navigate to="/login" />} />
      </Routes>
    );
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? 'show' : ''}`}>
        <div className="brand">
          <div className="brand-mark">S</div>
          <div>
            <b>StaffSync</b>
            <small>PEOPLE MANAGEMENT</small>
          </div>
          <button className="mobile-close" onClick={() => setMobile(false)}>
            <X />
          </button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>
          {nav
            .filter(
              ([label]) =>
                !(user.role === 'Employee' && ['Employees', 'Payroll'].includes(label)) &&
                !(['Employee', 'Manager'].includes(user.role) && label === 'Payroll')
            )
            .map(([label, path, Icon]) => (
              <NavLink
                end={path === '/'}
                onClick={() => setMobile(false)}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                to={path}
                key={path}
              >
                <Icon size={18} />
                <span>{label}</span>
              </NavLink>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="user-mini">
            <div className="avatar">{user.name?.[0]?.toUpperCase()}</div>
            <div className="user-mini-text">
              <b>{user.name}</b>
              <small>{user.role}</small>
            </div>
          </div>
          <button
            type="button"
            className="security-btn"
            onClick={toggleOtpSetting}
            title="Toggle Email OTP check on password sign-in"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={14} /> Email OTP Sign-In
            </span>
            <span>{user.otpRequired === false ? 'OFF' : 'ON'}</span>
          </button>
          <button className="logout" onClick={logout}>
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>
      {mobile && <div className="scrim" onClick={() => setMobile(false)} />}
      <main className="main-area">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setMobile(true)}>
            <Menu />
          </button>
          <div className="breadcrumb">
            Workspace <span>/</span> <b>Human Resources</b>
          </div>
          <div className="top-actions">
            <span className="live-pill" title={`Realtime MongoDB Sync (v${syncVersion})`}>
              <span className="live-dot" />
              {syncState.status} • v{syncVersion}
            </span>
            <span className="today">
              {new Date().toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </span>
            <button className="icon-btn" title="Notifications">
              <Bell size={18} />
              <i />
            </button>
            <div className="top-avatar">{user.name?.[0]?.toUpperCase()}</div>
          </div>
        </header>
        <div className="page-wrap">
          <Routes>
            <Route path="/" element={<Dashboard user={user} syncVersion={syncVersion} />} />
            <Route
              path="/employees"
              element={<ModulePage type="employees" user={user} syncVersion={syncVersion} onMutate={triggerLocalRefresh} />}
            />
            <Route
              path="/departments"
              element={<ModulePage type="departments" user={user} syncVersion={syncVersion} onMutate={triggerLocalRefresh} />}
            />
            <Route
              path="/attendance"
              element={<ModulePage type="attendance" user={user} syncVersion={syncVersion} onMutate={triggerLocalRefresh} />}
            />
            <Route
              path="/leaves"
              element={<ModulePage type="leaves" user={user} syncVersion={syncVersion} onMutate={triggerLocalRefresh} />}
            />
            <Route
              path="/payroll"
              element={<ModulePage type="payroll" user={user} syncVersion={syncVersion} onMutate={triggerLocalRefresh} />}
            />
            <Route
              path="/performance"
              element={<ModulePage type="performance" user={user} syncVersion={syncVersion} onMutate={triggerLocalRefresh} />}
            />
            <Route
              path="/shifts"
              element={<ModulePage type="shifts" user={user} syncVersion={syncVersion} onMutate={triggerLocalRefresh} />}
            />
            <Route
              path="/announcements"
              element={<ModulePage type="announcements" user={user} syncVersion={syncVersion} onMutate={triggerLocalRefresh} />}
            />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

function Auth({ register = false, onLogin }) {
  const [mode, setMode] = useState('password');
  const [step, setStep] = useState('credentials');
  const [otpPurpose, setOtpPurpose] = useState('login_otp');
  const [otpEmail, setOtpEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Employee',
    bootstrapSecret: '',
  });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    setStep('credentials');
    setOtp('');
    setError('');
    setInfo('');
  }, [register]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const completeLogin = (data) => {
    localStorage.setItem('staffsync_token', data.token);
    localStorage.setItem('staffsync_user', JSON.stringify(data.user));
    onLogin(data.user);
    navigate('/');
  };

  async function submitCredentials(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (register) {
        const { data } = await API.post('/auth/register', form);
        if (data.requiresVerification) {
          setOtpEmail(data.email || form.email);
          setOtpPurpose('verify_email');
          setStep('otp');
          setCooldown(30);
          setInfo(data.message || 'Verification OTP sent to your email.');
        } else if (data.token) {
          completeLogin(data);
        }
      } else if (mode === 'email_otp') {
        const { data } = await API.post('/auth/request-otp', {
          email: form.email,
          purpose: 'login_otp',
        });
        setOtpEmail(data.email || form.email);
        setOtpPurpose(data.purpose || 'login_otp');
        setStep('otp');
        setCooldown(30);
        setInfo(data.message || '6-digit OTP sent to your email.');
      } else {
        const { data } = await API.post('/auth/login', {
          email: form.email,
          password: form.password,
        });
        if (data.requiresVerification || data.requiresOtp) {
          setOtpEmail(data.email || form.email);
          setOtpPurpose(data.purpose || (data.requiresVerification ? 'verify_email' : 'login_otp'));
          setStep('otp');
          setCooldown(30);
          setInfo(data.message || '6-digit OTP sent to your email.');
        } else if (data.token) {
          completeLogin(data);
        }
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Could not connect to StaffSync API. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitOtp(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const endpoint = otpPurpose === 'verify_email' ? '/auth/verify-email' : '/auth/verify-otp';
      const { data } = await API.post(endpoint, {
        email: otpEmail,
        otp: otp.trim(),
        purpose: otpPurpose,
      });
      completeLogin(data);
    } catch (err) {
      setError(err.response?.data?.message || 'OTP verification failed. Please check the code.');
    } finally {
      setBusy(false);
    }
  }

  async function resendOtp() {
    if (cooldown > 0) return;
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const { data } = await API.post('/auth/request-otp', {
        email: otpEmail,
        purpose: otpPurpose,
      });
      setCooldown(30);
      setInfo(data.message || 'A fresh 6-digit OTP has been sent to your email.');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to resend OTP right now.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-art">
        <div className="auth-logo">
          <div className="brand-mark">S</div>
          <b>StaffSync</b>
        </div>
        <div className="art-copy">
          <span className="eyebrow">PEOPLE. PROCESSES. PROGRESS.</span>
          <h1>
            Great teams
            <br />
            start with <em>great people.</em>
          </h1>
          <p>One connected workspace with email OTP security and realtime database sync.</p>
          <div className="art-stat">
            <div className="stat-avatars">
              <i>J</i>
              <i>A</i>
              <i>M</i>
              <i>+</i>
            </div>
            <span>Bring your people operations together.</span>
          </div>
        </div>
        <div className="art-footer">
          STAFFSYNC HRMS <span>•</span> REALTIME MONGODB CLOUD
        </div>
      </div>

      <div className="auth-panel">
        {step === 'otp' ? (
          <form className="auth-form" onSubmit={submitOtp}>
            <span className="eyebrow">EMAIL VERIFICATION</span>
            <h2>Enter 6-digit OTP</h2>
            <p className="muted">Verify your email to finish signing in to StaffSync.</p>
            <div className="otp-banner">
              <MailCheck size={18} style={{ flexShrink: 0 }} />
              <span>
                We sent a 6-digit code to <b>{otpEmail}</b>
              </span>
            </div>
            <label>Verification code</label>
            <input
              className="otp-input"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              autoFocus
              required
            />
            {info && <div className="info-box">{info}</div>}
            {error && <div className="error-box">{error}</div>}
            <button className="primary-btn full" disabled={busy || otp.length !== 6}>
              {busy ? 'Verifying...' : 'Verify & Continue'} <ArrowUpRight size={17} />
            </button>
            <div className="otp-actions">
              <button
                type="button"
                className="link-btn"
                onClick={resendOtp}
                disabled={busy || cooldown > 0}
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
              </button>
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setStep('credentials');
                  setOtp('');
                  setError('');
                }}
              >
                Change email
              </button>
            </div>
          </form>
        ) : (
          <form className="auth-form" onSubmit={submitCredentials}>
            <span className="eyebrow">WELCOME {register ? 'ABOARD' : 'BACK'}</span>
            <h2>{register ? 'Create your account' : 'Sign in to StaffSync'}</h2>
            <p className="muted">
              {register
                ? 'Create your profile and verify your email via OTP.'
                : 'Sign in with email OTP verification to access your workspace.'}
            </p>
            {!register && (
              <div className="mode-tabs">
                <button
                  type="button"
                  className={`mode-tab ${mode === 'password' ? 'active' : ''}`}
                  onClick={() => {
                    setMode('password');
                    setError('');
                  }}
                >
                  Password + OTP
                </button>
                <button
                  type="button"
                  className={`mode-tab ${mode === 'email_otp' ? 'active' : ''}`}
                  onClick={() => {
                    setMode('email_otp');
                    setError('');
                  }}
                >
                  Email OTP Only
                </button>
              </div>
            )}
            {register && (
              <>
                <label>Full name</label>
                <input
                  name="name"
                  value={form.name}
                  onChange={change}
                  placeholder="Your full name"
                  required
                />
                <label>Admin setup code (first account only)</label>
                <input
                  name="bootstrapSecret"
                  type="password"
                  value={form.bootstrapSecret}
                  onChange={change}
                  placeholder="Provided during first setup"
                />
              </>
            )}
            <label>Work email</label>
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={change}
              placeholder="you@company.com"
              required
            />
            {(register || mode === 'password') && (
              <>
                <label>Password</label>
                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={change}
                  placeholder="At least 8 characters"
                  minLength="8"
                  required
                />
              </>
            )}
            {info && <div className="info-box">{info}</div>}
            {error && <div className="error-box">{error}</div>}
            <button className="primary-btn full" disabled={busy}>
              {busy
                ? 'Please wait...'
                : register
                  ? 'Create account & send OTP'
                  : mode === 'email_otp'
                    ? 'Send Sign-in OTP'
                    : 'Continue with Email OTP'}{' '}
              <ArrowUpRight size={17} />
            </button>
            <p className="auth-switch">
              {register ? 'Already have an account?' : 'New to StaffSync?'}{' '}
              <Link to={register ? '/login' : '/register'}>
                {register ? 'Sign in' : 'Create an account'}
              </Link>
            </p>
            <div className="demo-note">
              Email OTP verification protects every account. The first account requires the Admin
              setup code; later self-registrations receive Employee access.
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function Dashboard({ user, syncVersion }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    API.get('/dashboard')
      .then((r) => {
        setErr('');
        setData(r.data);
      })
      .catch((e) => setErr(e.response?.data?.message || 'Unable to load dashboard'));
  }, [syncVersion]);

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">OVERVIEW</span>
          <h1>
            Good{' '}
            {new Date().getHours() < 12
              ? 'morning'
              : new Date().getHours() < 17
                ? 'afternoon'
                : 'evening'}
            , {user.name.split(' ')[0]} <span className="wave">✦</span>
          </h1>
          <p>Here’s what’s happening across your workspace in real time.</p>
        </div>
        <div className="heading-date">
          <CalendarDays size={16} />
          {new Date().toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </div>
      </div>
      {err && <div className="error-box">{err}</div>}
      <div className="stat-grid">
        {[
          [Users, 'Total employees', data?.employees ?? '—', 'Active profiles'],
          [Building2, 'Departments', data?.departments ?? '—', 'Across the organization'],
          [CalendarDays, 'Pending leave', data?.pendingLeaves ?? '—', 'Awaiting review'],
          [CalendarCheck, 'Attendance today', data?.todayAttendance ?? '—', 'Check-ins recorded'],
        ].map(([Icon, label, value, sub]) => (
          <div className="stat-card" key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <div className="stat-icon">
                <Icon size={19} />
              </div>
            </div>
            <strong>{value}</strong>
            <small>{sub}</small>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Recent leave requests</h3>
              <p>Latest employee leave activity</p>
            </div>
            <Link to="/leaves">
              View all <ArrowUpRight size={14} />
            </Link>
          </div>
          {!data ? (
            <div className="empty">Loading requests...</div>
          ) : data.recentLeaves.length === 0 ? (
            <div className="empty">No leave requests yet.</div>
          ) : (
            <div className="request-list">
              {data.recentLeaves.map((l) => (
                <div className="request-row" key={l._id}>
                  <div className="avatar soft">{l.employee?.name?.[0] || 'U'}</div>
                  <div className="request-info">
                    <b>{l.employee?.name || 'Employee'}</b>
                    <small>
                      {l.leaveType} · {l.fromDate} to {l.toDate}
                    </small>
                  </div>
                  <Status value={l.status} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Company updates</h3>
              <p>Announcements from your team</p>
            </div>
            <Link to="/announcements">
              View all <ArrowUpRight size={14} />
            </Link>
          </div>
          {!data ? (
            <div className="empty">Loading updates...</div>
          ) : data.announcements.length === 0 ? (
            <div className="empty">No announcements posted.</div>
          ) : (
            <div className="announcement-list">
              {data.announcements.map((a) => (
                <div className="announcement" key={a._id}>
                  <div className="announce-icon">
                    <Megaphone size={17} />
                  </div>
                  <div>
                    <b>{a.title}</b>
                    <p>{a.message}</p>
                    <small>{a.createdBy || 'StaffSync team'}</small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <div className="welcome-strip">
        <div className="welcome-icon">
          <BriefcaseBusiness />
        </div>
        <div>
          <b>Your people operations, in sync.</b>
          <p>Changes across employees, attendance, leave, and payroll update in real time.</p>
        </div>
        <span className="role-pill">{user.role} workspace</span>
      </div>
    </>
  );
}

const configs = {
  employees: {
    title: 'Employees',
    desc: 'Manage your people, profiles and employee information.',
    endpoint: '/employees',
    columns: ['name', 'email', 'role', 'department', 'jobTitle'],
    labels: ['Employee', 'Email address', 'Role', 'Department', 'Job title'],
    add: 'Add employee',
  },
  departments: {
    title: 'Departments',
    desc: 'Organize teams and manage company departments.',
    endpoint: '/departments',
    columns: ['name', 'description', 'manager'],
    labels: ['Department', 'Description', 'Manager'],
    add: 'Add department',
  },
  attendance: {
    title: 'Attendance',
    desc: 'Review daily check-ins and check-outs.',
    endpoint: '/attendance',
    columns: ['employee.name', 'date', 'checkIn', 'checkOut', 'status'],
    labels: ['Employee', 'Date', 'Check in', 'Check out', 'Status'],
    add: null,
  },
  leaves: {
    title: 'Leave management',
    desc: 'Track employee time off and review requests.',
    endpoint: '/leaves',
    columns: ['employee.name', 'leaveType', 'fromDate', 'toDate', 'status'],
    labels: ['Employee', 'Leave type', 'From', 'To', 'Status'],
    add: 'Apply for leave',
  },
  payroll: {
    title: 'Payroll',
    desc: 'Manage employee salary records and payment status.',
    endpoint: '/payroll',
    columns: ['employee.name', 'month', 'year', 'netSalary', 'paid'],
    labels: ['Employee', 'Month', 'Year', 'Net salary', 'Payment'],
    add: 'Add payroll',
  },
  performance: {
    title: 'Performance',
    desc: 'Review employee goals, feedback and evaluations.',
    endpoint: '/performance',
    columns: ['employee.name', 'period', 'rating', 'comments', 'reviewer'],
    labels: ['Employee', 'Review period', 'Rating', 'Comments', 'Reviewer'],
    add: 'Add review',
  },
  shifts: {
    title: 'Work shifts',
    desc: 'View and assign employee work schedules.',
    endpoint: '/shifts',
    columns: ['employee.name', 'shiftName', 'startTime', 'endTime', 'workDays'],
    labels: ['Employee', 'Shift', 'Start', 'End', 'Work days'],
    add: 'Assign shift',
  },
  announcements: {
    title: 'Announcements',
    desc: 'Share important updates with your organization.',
    endpoint: '/announcements',
    columns: ['title', 'message', 'createdBy', 'createdAt'],
    labels: ['Title', 'Message', 'Posted by', 'Date'],
    add: 'New announcement',
  },
};

function getVal(obj, path) {
  return path.split('.').reduce((o, k) => o?.[k], obj);
}

function Status({ value }) {
  return <span className={`status ${String(value).toLowerCase()}`}>{String(value || '—')}</span>;
}

function ModulePage({ type, user, syncVersion, onMutate }) {
  const cfg = configs[type];
  const [items, setItems] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({});

  const canAdd =
    cfg.add &&
    (['Admin', 'HR'].includes(user.role) ||
      ['leaves'].includes(type) ||
      (['announcements', 'performance', 'shifts'].includes(type) && ['Manager'].includes(user.role)));
  const canReview = type === 'leaves' && ['Admin', 'HR', 'Manager'].includes(user.role);
  const canDelete = ['Admin', 'HR'].includes(user.role) && ['departments'].includes(type);
  const canMarkPaid = type === 'payroll' && ['Admin', 'HR'].includes(user.role);

  const load = useCallback(
    () =>
      API.get(cfg.endpoint, { params: type === 'employees' ? { q: query } : {} })
        .then((r) => {
          setError('');
          setItems(r.data);
        })
        .catch((e) => setError(e.response?.data?.message || 'Could not load records')),
    [cfg.endpoint, type, query]
  );

  useEffect(() => {
    load();
    if (['payroll', 'performance', 'shifts'].includes(type)) {
      API.get('/employees')
        .then((r) => setEmployees(r.data))
        .catch(() => {});
    }
  }, [type, syncVersion, load]);

  useEffect(() => {
    if (type === 'employees') {
      const t = setTimeout(load, 250);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [query, type, load]);

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const open = () => {
    setForm({});
    setError('');
    setModal(true);
  };

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await API.post(cfg.endpoint, form);
      setModal(false);
      await load();
      onMutate?.(type);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save record');
    } finally {
      setBusy(false);
    }
  }

  async function review(id, status) {
    try {
      await API.patch(`/leaves/${id}/status`, { status });
      await load();
      onMutate?.('leaves');
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to update request');
    }
  }

  async function markPaid(id) {
    try {
      await API.patch(`/payroll/${id}/paid`);
      await load();
      onMutate?.('payroll');
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to mark payroll paid');
    }
  }

  async function remove(id) {
    if (!confirm('Delete this department?')) return;
    try {
      await API.delete(`/departments/${id}`);
      await load();
      onMutate?.('departments');
    } catch (e) {
      setError(e.response?.data?.message || 'Delete failed');
    }
  }

  async function attendance(action) {
    try {
      await API.post(`/attendance/${action}`);
      await load();
      onMutate?.('attendance');
    } catch (e) {
      setError(e.response?.data?.message || 'Attendance action failed');
    }
  }

  const employeeOptions = employees.map((e) => ({
    value: e.id,
    label: `${e.name}${e.department ? ` (${e.department})` : ''}`,
  }));

  const field = (label, name, inputType = 'text', required = true, opts = null) => (
    <div className="field" key={name}>
      <label>{label}</label>
      {opts ? (
        <select value={form[name] || ''} onChange={(e) => set(name, e.target.value)} required={required}>
          <option value="">Select {label.toLowerCase()}</option>
          {opts.map((o) => {
            const val = typeof o === 'object' ? o.value : o;
            const text = typeof o === 'object' ? o.label : o;
            return (
              <option key={val} value={val}>
                {text}
              </option>
            );
          })}
        </select>
      ) : (
        <input
          type={inputType}
          value={form[name] ?? ''}
          onChange={(e) => set(name, e.target.value)}
          required={required}
        />
      )}
    </div>
  );

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">PEOPLE OPERATIONS</span>
          <h1>{cfg.title}</h1>
          <p>{cfg.desc}</p>
        </div>
        {canAdd && (
          <button className="primary-btn" onClick={open}>
            <Plus size={17} />
            {cfg.add}
          </button>
        )}
      </div>
      {error && <div className="error-box">{error}</div>}
      {type === 'attendance' && (
        <div className="attendance-actions">
          <div>
            <b>Today’s attendance</b>
            <p>Record your workday check-in and check-out.</p>
          </div>
          <div className="action-row">
            <button className="outline-btn" onClick={() => attendance('check-in')}>
              <Clock3 size={16} /> Check in
            </button>
            <button className="primary-btn" onClick={() => attendance('check-out')}>
              <CheckCircle2 size={16} /> Check out
            </button>
          </div>
        </div>
      )}
      {type === 'employees' && (
        <div className="toolbar">
          <div className="search-box">
            <Search size={17} />
            <input
              placeholder="Search by name, email or department..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <span>{items.length} records</span>
        </div>
      )}
      <div className="table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {cfg.labels.map((l) => (
                  <th key={l}>{l}</th>
                ))}
                {(canReview || canDelete || canMarkPaid) && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item._id || item.id}>
                  {cfg.columns.map((c) => (
                    <td key={c}>
                      {c === 'status' || (type === 'payroll' && c === 'paid') ? (
                        <Status
                          value={type === 'payroll' ? (item.paid ? 'Paid' : 'Unpaid') : item.status}
                        />
                      ) : c === 'netSalary' ? (
                        money(item.netSalary)
                      ) : c === 'createdAt' ? (
                        new Date(item.createdAt).toLocaleDateString()
                      ) : (
                        String(getVal(item, c) ?? '—')
                      )}
                    </td>
                  ))}
                  {canReview && (
                    <td>
                      <div className="table-actions">
                        {item.status === 'Pending' ? (
                          <>
                            <button className="approve" onClick={() => review(item._id, 'Approved')}>
                              Approve
                            </button>
                            <button className="reject" onClick={() => review(item._id, 'Rejected')}>
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="muted">Reviewed</span>
                        )}
                      </div>
                    </td>
                  )}
                  {canMarkPaid && (
                    <td>
                      {!item.paid ? (
                        <button className="approve" onClick={() => markPaid(item._id)}>
                          Mark paid
                        </button>
                      ) : (
                        <span className="muted">Settled</span>
                      )}
                    </td>
                  )}
                  {canDelete && (
                    <td>
                      <button className="reject" onClick={() => remove(item._id)}>
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {items.length === 0 && (
            <div className="empty">
              No records found. {canAdd ? 'Add your first record to get started.' : ''}
            </div>
          )}
        </div>
      </div>

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(false)}>
          <form className="modal" onSubmit={save} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">STAFFSYNC</span>
                <h2>{cfg.add}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setModal(false)}>
                <X />
              </button>
            </div>
            <div className="form-grid">
              {type === 'employees' && (
                <>
                  {field('Full name', 'name')}
                  {field('Email address', 'email', 'email')}
                  {field('Temporary password', 'password')}
                  {field('Role', 'role', 'text', true, ['Employee', 'Manager', 'HR', 'Admin'])}
                  {field('Department', 'department', 'text', false)}
                  {field('Job title', 'jobTitle', 'text', false)}
                  {field('Phone', 'phone', 'text', false)}
                  {field('Monthly salary (₹)', 'salary', 'number', false)}
                </>
              )}
              {type === 'departments' && (
                <>
                  {field('Department name', 'name')}
                  {field('Description', 'description', 'text', false)}
                  {field('Manager', 'manager', 'text', false)}
                </>
              )}
              {type === 'leaves' && (
                <>
                  {field('Leave type', 'leaveType', 'text', true, [
                    'Casual',
                    'Sick',
                    'Annual',
                    'Unpaid',
                  ])}
                  {field('From date', 'fromDate', 'date')}
                  {field('To date', 'toDate', 'date')}
                  <div className="field span-two">
                    <label>Reason</label>
                    <textarea
                      value={form.reason || ''}
                      onChange={(e) => set('reason', e.target.value)}
                      required
                    />
                  </div>
                </>
              )}
              {type === 'payroll' && (
                <>
                  {field('Employee', 'employee', 'text', true, employeeOptions)}
                  {field('Month', 'month', 'text', true, [
                    'January',
                    'February',
                    'March',
                    'April',
                    'May',
                    'June',
                    'July',
                    'August',
                    'September',
                    'October',
                    'November',
                    'December',
                  ])}
                  {field('Year', 'year', 'number')}
                  {field('Basic salary', 'basic', 'number')}
                  {field('Allowances', 'allowances', 'number', false)}
                  {field('Deductions', 'deductions', 'number', false)}
                </>
              )}
              {type === 'performance' && (
                <>
                  {field('Employee', 'employee', 'text', true, employeeOptions)}
                  {field('Review period', 'period')}
                  {field('Rating (1–5)', 'rating', 'number')}
                  <div className="field span-two">
                    <label>Comments</label>
                    <textarea
                      value={form.comments || ''}
                      onChange={(e) => set('comments', e.target.value)}
                    />
                  </div>
                </>
              )}
              {type === 'shifts' && (
                <>
                  {field('Employee', 'employee', 'text', true, employeeOptions)}
                  {field('Shift name', 'shiftName')}
                  {field('Start time', 'startTime', 'time')}
                  {field('End time', 'endTime', 'time')}
                  {field('Work days', 'workDays')}
                </>
              )}
              {type === 'announcements' && (
                <>
                  {field('Title', 'title')}
                  <div className="field span-two">
                    <label>Message</label>
                    <textarea
                      value={form.message || ''}
                      onChange={(e) => set('message', e.target.value)}
                      required
                    />
                  </div>
                </>
              )}
            </div>
            {error && <div className="error-box">{error}</div>}
            <div className="modal-footer">
              <button type="button" className="outline-btn" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button className="primary-btn" disabled={busy}>
                {busy ? 'Saving...' : 'Save record'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

export default App;
