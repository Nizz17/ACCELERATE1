/**
 * ACCelerate'26 — Backend API Server
 * Express + Supabase (service role — full DB access, server-side only)
 *
 * Routes:
 *  POST /api/login/admin          Admin credential check
 *  POST /api/login/student        Student ID lookup
 *  GET  /api/participants         List all participants
 *  POST /api/participants         Register new participant
 *  GET  /api/participants/:id     Get single participant
 *  GET  /api/attendance           Get all (or filtered) attendance
 *  POST /api/attendance/checkin   Check in a participant
 *  POST /api/attendance/checkout  Check out a participant
 *  GET  /api/stats                Live stats (hero numbers)
 */

require('dotenv').config();
const express     = require('express');
const cors        = require('cors');
const helmet      = require('helmet');
const rateLimit   = require('express-rate-limit');
const { createClient } = require('@supabase/supabase-js');

// ─── Supabase client (service role — bypasses RLS for server-side ops) ───
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY   // service_role key, never expose to browser
);

const app  = express();
const PORT = process.env.PORT || 3001;

// ══════════════════════════════════════════
//  MIDDLEWARE
// ══════════════════════════════════════════
app.use(helmet());

app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));

app.use(express.json());

// Rate limiting — 100 req/minute per IP
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' }
});
app.use('/api/', limiter);

// ──────────────────────────────────────────
//  HELPERS
// ──────────────────────────────────────────
function ok(res, data, status = 200) {
  return res.status(status).json({ success: true, data });
}
function err(res, message, status = 400) {
  return res.status(status).json({ success: false, error: message });
}
function pad(n) { return String(n).padStart(2, '0'); }
function timeNow() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function dateNow() {
  return new Date().toISOString().split('T')[0];
}

// ══════════════════════════════════════════
//  HEALTH CHECK
// ══════════════════════════════════════════
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString(), service: "ACCelerate'26 API" });
});

// ══════════════════════════════════════════
//  AUTH — ADMIN LOGIN
// ══════════════════════════════════════════
app.post('/api/login/admin', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return err(res, 'Username and password required');
  if (
    username === process.env.ADMIN_USER &&
    password === process.env.ADMIN_PASS
  ) {
    return ok(res, { role: 'admin', message: 'Authenticated' });
  }
  return err(res, 'Invalid credentials', 401);
});

// ══════════════════════════════════════════
//  AUTH — STUDENT LOGIN
// ══════════════════════════════════════════
app.post('/api/login/student', async (req, res) => {
  const { participant_id } = req.body;
  if (!participant_id) return err(res, 'participant_id is required');

  const { data, error } = await supabase
    .from('participants')
    .select('*')
    .eq('id', participant_id)
    .single();

  if (error || !data) return err(res, 'Participant not found', 404);
  return ok(res, data);
});

// ══════════════════════════════════════════
//  PARTICIPANTS — LIST
// ══════════════════════════════════════════
app.get('/api/participants', async (req, res) => {
  const { search } = req.query;

  let query = supabase.from('participants').select('*').order('created_at', { ascending: false });

  if (search) {
    query = supabase.from('participants')
      .select('*')
      .or(`name.ilike.%${search}%,roll_no.ilike.%${search}%,email.ilike.%${search}%,id.ilike.%${search}%`)
      .order('created_at', { ascending: false });
  }

  const { data, error } = await query;
  if (error) return err(res, error.message, 500);
  return ok(res, data);
});

// ══════════════════════════════════════════
//  PARTICIPANTS — GET ONE
// ══════════════════════════════════════════
app.get('/api/participants/:id', async (req, res) => {
  const { data, error } = await supabase
    .from('participants')
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (error || !data) return err(res, 'Participant not found', 404);
  return ok(res, data);
});

// ══════════════════════════════════════════
//  PARTICIPANTS — REGISTER
// ══════════════════════════════════════════
app.post('/api/participants', async (req, res) => {
  const { name, email, roll_no, department, event_team, phone } = req.body;

  if (!name || !email) return err(res, 'name and email are required');

  // Check duplicate email
  const { data: existing } = await supabase
    .from('participants')
    .select('id')
    .eq('email', email)
    .maybeSingle();
  if (existing) return err(res, 'A participant with this email is already registered', 409);

  const pid = 'ACC26-' + Date.now().toString().slice(-6);
  const participant = {
    id: pid, name, email,
    roll_no:    roll_no    || null,
    department: department || null,
    event_team: event_team || null,
    phone:      phone      || null,
    status: 'registered',
    created_at: new Date().toISOString()
  };

  const { data, error } = await supabase.from('participants').insert([participant]).select().single();
  if (error) return err(res, error.message, 500);
  return ok(res, data, 201);
});

// ══════════════════════════════════════════
//  ATTENDANCE — GET (with optional filters)
// ══════════════════════════════════════════
app.get('/api/attendance', async (req, res) => {
  const { day, participant_id, date } = req.query;

  let query = supabase
    .from('attendance')
    .select('*, participants(name, roll_no, department, event_team)')
    .order('check_in', { ascending: false });

  if (day && day !== 'all') query = query.eq('day', parseInt(day));
  if (participant_id)        query = query.eq('participant_id', participant_id);
  if (date)                  query = query.eq('date', date);

  const { data, error } = await query;
  if (error) return err(res, error.message, 500);
  return ok(res, data);
});

// ══════════════════════════════════════════
//  ATTENDANCE — CHECK IN
// ══════════════════════════════════════════
app.post('/api/attendance/checkin', async (req, res) => {
  const { participant_id, day } = req.body;

  if (!participant_id || !day) return err(res, 'participant_id and day are required');

  const dayNum = parseInt(day);
  if (dayNum < 1 || dayNum > 3) return err(res, 'day must be 1, 2, or 3');

  // Participant must exist
  const { data: participant } = await supabase
    .from('participants')
    .select('id, name')
    .eq('id', participant_id)
    .single();
  if (!participant) return err(res, 'Participant not found', 404);

  const today = dateNow();

  // Check if already checked in today for this day
  const { data: existing } = await supabase
    .from('attendance')
    .select('id')
    .eq('participant_id', participant_id)
    .eq('day', dayNum)
    .eq('date', today)
    .maybeSingle();
  if (existing) return err(res, `Already checked in for Day ${dayNum}`, 409);

  const record = {
    participant_id,
    day: dayNum,
    date: today,
    check_in: timeNow()
  };

  const { data, error } = await supabase.from('attendance').insert([record]).select().single();
  if (error) return err(res, error.message, 500);

  // Update participant status
  await supabase.from('participants').update({ status: 'checked_in' }).eq('id', participant_id);

  return ok(res, {
    attendance: data,
    participant: { id: participant.id, name: participant.name }
  }, 201);
});

// ══════════════════════════════════════════
//  ATTENDANCE — CHECK OUT
// ══════════════════════════════════════════
app.post('/api/attendance/checkout', async (req, res) => {
  const { participant_id, day } = req.body;

  if (!participant_id || !day) return err(res, 'participant_id and day are required');

  const dayNum = parseInt(day);
  const today  = dateNow();

  // Find today's check-in record
  const { data: record } = await supabase
    .from('attendance')
    .select('*')
    .eq('participant_id', participant_id)
    .eq('day', dayNum)
    .eq('date', today)
    .maybeSingle();

  if (!record)             return err(res, 'No check-in record found for today', 404);
  if (record.check_out)    return err(res, 'Already checked out', 409);

  const checkOutTime = timeNow();

  const { data, error } = await supabase
    .from('attendance')
    .update({ check_out: checkOutTime })
    .eq('id', record.id)
    .select()
    .single();

  if (error) return err(res, error.message, 500);

  // Update participant status
  await supabase.from('participants').update({ status: 'checked_out' }).eq('id', participant_id);

  return ok(res, data);
});

// ══════════════════════════════════════════
//  STATS — LIVE HERO NUMBERS
// ══════════════════════════════════════════
app.get('/api/stats', async (req, res) => {
  const today = dateNow();

  const [
    { count: totalParticipants },
    { data: todayAttendance },
    { data: allAttendance }
  ] = await Promise.all([
    supabase.from('participants').select('*', { count: 'exact', head: true }),
    supabase.from('attendance').select('id,check_out').eq('date', today),
    supabase.from('attendance').select('day,participant_id')
  ]);

  const today_recs    = todayAttendance || [];
  const checked_in    = today_recs.filter(a => !a.check_out).length;
  const checked_out   = today_recs.filter(a =>  a.check_out).length;
  const today_total   = today_recs.length;
  const attendance_pct = totalParticipants
    ? Math.round((today_total / totalParticipants) * 100) : 0;

  // Day-wise breakdown
  const all = allAttendance || [];
  const day_breakdown = [1,2,3].map(d => ({
    day: d,
    count: all.filter(a => a.day === d).length,
    unique: new Set(all.filter(a => a.day === d).map(a => a.participant_id)).size
  }));

  return ok(res, {
    total_registered: totalParticipants || 0,
    today_checked_in: checked_in,
    today_checked_out: checked_out,
    today_total,
    attendance_pct,
    day_breakdown
  });
});

// ══════════════════════════════════════════
//  FALLBACK
// ══════════════════════════════════════════
app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// Error handler
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

// ══════════════════════════════════════════
//  START
// ══════════════════════════════════════════
app.listen(PORT, () => {
  console.log(`\n🚀  ACCelerate'26 Backend running on port ${PORT}`);
  console.log(`📡  Health: http://localhost:${PORT}/api/health\n`);
});
