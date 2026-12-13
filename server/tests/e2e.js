/* End-to-end API test. Needs a throw-away Postgres: set TEST_PG_MODULE to an
   `embedded-postgres` install dir, or set DATABASE_URL to an empty scratch database. */
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const PORT_PG = 54000 + Math.floor(Math.random() * 900), PORT_API = 5099;
let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; };

(async () => {
  let pg;
  if (!process.env.DATABASE_URL) {
    const EP = require('module').createRequire(path.join(process.env.TEST_PG_MODULE, 'package.json'))('embedded-postgres').default;
    const dir = path.join(process.env.TEST_PG_MODULE, 'data-inst-' + Date.now());
    fs.rmSync(dir, { recursive: true, force: true });
    pg = new EP({ databaseDir: dir, user: 'postgres', password: 'pw', port: PORT_PG, persistent: false, initdbFlags: ['--encoding=UTF8', '--locale=C'] });
    await pg.initialise(); await pg.start(); await pg.createDatabase('inst');
    process.env.DATABASE_URL = `postgresql://postgres:pw@localhost:${PORT_PG}/inst`;
  }
  process.env.JWT_SECRET = 'x'.repeat(40);
  process.env.ADMIN_USERNAME = 'admin'; process.env.ADMIN_PASSWORD = 'Admin#12345';
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, [path.join(__dirname, '../src/setup.js')], { env: process.env, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);

  const app = require('../src/app');
  const server = app.listen(PORT_API);
  const base = `http://localhost:${PORT_API}/api`;
  const call = async (method, url, body, token) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await res.json().catch(() => ({}));
    return { s: res.status, ...j };
  };
  try {
    // auth
    let x = await call('POST', '/auth/login', { username: 'admin', password: 'wrong' });
    ok(x.s === 401, 'bad login rejected');
    x = await call('POST', '/auth/login', { username: 'admin', password: 'Admin#12345' });
    ok(x.s === 200 && x.data.token, 'admin login');
    const T = x.data.token;
    ok((await call('GET', '/students')).s === 401, 'no token => 401');

    // courses seeded, activate one with fee
    x = await call('GET', '/courses', null, T);
    ok(x.data.length === 13, '13 seeded courses');
    const c0 = x.data[0];
    x = await call('PUT', `/courses/${c0.id}`, { ...c0, fee: 30000, registration_fee: 5000, installments: 3, is_active: true }, T);
    ok(x.s === 200 && x.data.is_active, 'course activated: ' + x.message);

    // teacher + login
    x = await call('POST', '/teachers', { full_name: 'Ali Raza', phone: '03001234567', base_salary: 40000, create_login: true, username: 'aliraza' }, T);
    ok(x.s === 201 && x.login.temp_password, 'teacher + login');
    const teacher = x.data, tLogin = x.login;

    // batch
    x = await call('POST', '/batches', { course_id: c0.id, label: 'B1', start_date: '2026-12-01', schedule: 'Mon-Wed 4-6', capacity: 1, teacher_id: teacher.id, admissions_open: true }, T);
    ok(x.s === 201, 'batch created ' + x.message);
    const batch = x.data;

    // public
    x = await call('GET', '/public/info');
    ok(x.s === 200 && x.data.courses.some((c) => c.id === c0.id), 'public lists active course');
    const appBody = { full_name: 'Sara Khan', father_name: 'Khan', phone: '03111234567', email: 'sara@example.com', course_id: c0.id, batch_id: batch.id, payment_method: 'easypaisa', payment_amount: 5000, payment_ref: 'TX123' };
    x = await call('POST', '/public/applications', { ...appBody, website: 'spam' });
    ok(x.s === 201 || x.s === 200, 'honeypot is silently accepted');
    x = await call('GET', '/applications?status=pending', null, T);
    ok(x.data.length === 0, 'honeypot submission not stored');
    x = await call('POST', '/public/applications', appBody);
    ok(x.s === 201 && x.data.tracking_code, 'application submitted');
    const code = x.data.tracking_code;
    x = await call('GET', `/public/applications/${code}?phone=0300000000`);
    ok(x.s === 404, 'track needs matching phone');
    x = await call('GET', `/public/applications/${code}?phone=03111234567`);
    ok(x.s === 200 && x.data.status === 'pending', 'track ok');
    x = await call('POST', '/public/inquiries', { full_name: 'Bilal', phone: '03211234567', course_id: c0.id });
    ok(x.s === 201, 'inquiry');

    // approve
    x = await call('GET', '/applications?status=pending', null, T);
    const a = x.data[0];
    ok(a && a.tracking_code === code, 'pending application visible');
    x = await call('POST', `/applications/${a.id}/approve`, { batch_id: batch.id, confirm_payment: true, discount: 3000 }, T);
    ok(x.s === 200 && x.data.credentials?.password, 'approved: ' + JSON.stringify(x).slice(0, 300));
    const cred = x.data.credentials;
    x = await call('POST', `/applications/${a.id}/approve`, { batch_id: batch.id }, T);
    ok(x.s === 409, 'double approve blocked');

    // capacity
    x = await call('POST', '/public/applications', { ...appBody, full_name: 'Omar', phone: '03121234567', email: 'o@example.com', payment_ref: 'TX9' });
    x = await call('GET', '/applications?status=pending', null, T);
    x = await call('POST', `/applications/${x.data[0].id}/approve`, { batch_id: batch.id }, T);
    ok(x.s === 409 && x.code === 'BATCH_FULL', 'batch full');

    // student login → forced password change
    x = await call('POST', '/auth/login', { username: cred.username, password: cred.password });
    ok(x.s === 200 && x.data.user.must_change_password, 'student temp login');
    const ST = x.data.token;
    x = await call('GET', '/me/overview', null, ST);
    ok(x.s === 403 && x.code === 'PASSWORD_CHANGE_REQUIRED', 'blocked until password change');
    x = await call('POST', '/auth/change-password', { current_password: cred.password, new_password: 'NewPass#2026' }, ST);
    ok(x.s === 200, 'password changed ' + x.message);
    x = await call('POST', '/auth/login', { username: cred.username, password: 'NewPass#2026' });
    const ST2 = x.data.token;
    x = await call('GET', '/me/overview', null, ST2);
    ok(x.s === 200, 'student overview');
    ok((await call('GET', '/students', null, ST2)).s === 403, 'student cannot list students');
    ok((await call('GET', '/payments', null, ST2)).s === 403, 'student cannot see payments');

    // fees
    x = await call('GET', '/invoices?status=open', null, T);
    ok(x.data.length >= 2, 'open invoices exist');
    const inv = x.data[0];
    const bal = inv.balance;
    x = await call('POST', '/payments', { invoice_id: inv.id, amount: bal + 1000, method: 'cash' }, T);
    ok(x.s === 400, 'overpay rejected');
    x = await call('POST', '/payments', { invoice_id: inv.id, amount: 1000, method: 'cash' }, T);
    ok(x.s === 201 && x.data.receipt_no, 'payment recorded');
    const pid = x.data.payment_id;
    x = await call('GET', `/payments/${pid}`, null, T);
    ok(x.s === 200 && x.data.institute.institute_name, 'receipt data');
    x = await call('POST', `/payments/${pid}/void`, { reason: 'test' }, T);
    ok(x.s === 200, 'void');
    x = await call('POST', `/payments/${pid}/void`, { reason: 'again' }, T);
    ok(x.s === 409, 'double void blocked');

    // expenses / income / dashboard
    x = await call('POST', '/expenses', { category: 'Rent', title: 'Office rent', amount: 20000 }, T);
    ok(x.s === 201, 'expense');
    x = await call('POST', '/income', { source: 'Workshop', title: 'Seminar', amount: 5000 }, T);
    ok(x.s === 201, 'other income');
    x = await call('GET', '/dashboard', null, T);
    ok(x.s === 200 && x.data.finance.expenses === 20000 && x.data.trend.length === 6, 'dashboard ' + x.message);
    x = await call('GET', '/reports/finance', null, T);
    ok(x.s === 200 && x.data.totals.expenses === 20000, 'finance report');
    ok((await call('GET', '/reports/defaulters', null, T)).s === 200, 'defaulters');

    // payroll
    const month = new Date().toISOString().slice(0, 7);
    x = await call('POST', '/payroll/generate', { month }, T);
    ok(x.s === 200 && x.created === 1, 'payroll generated');
    x = await call('POST', '/payroll/generate', { month }, T);
    ok(x.created === 0, 'payroll idempotent');
    x = await call('GET', `/payroll?month=${month}`, null, T);
    const sp = x.data[0];
    x = await call('PATCH', `/payroll/${sp.id}`, { bonus: 5000, deductions: 2000 }, T);
    ok(x.s === 200 && Number(x.data.net) === 43000, 'payroll net');
    x = await call('POST', `/payroll/${sp.id}/pay`, { method: 'bank' }, T);
    ok(x.s === 200, 'salary paid');
    ok((await call('PATCH', `/payroll/${sp.id}`, { bonus: 1 }, T)).s === 409, 'paid salary locked');

    // attendance via teacher
    x = await call('POST', '/auth/login', { username: tLogin.username, password: tLogin.temp_password });
    await call('POST', '/auth/change-password', { current_password: tLogin.temp_password, new_password: 'Teach#2026x' }, x.data.token);
    x = await call('POST', '/auth/login', { username: tLogin.username, password: 'Teach#2026x' });
    const TT = x.data.token;
    x = await call('GET', `/attendance?batch_id=${batch.id}`, null, TT);
    ok(x.s === 200 && x.data.length === 1, 'teacher sees own roster');
    x = await call('PUT', '/attendance', { batch_id: batch.id, records: [{ student_id: x.data[0].student_id, status: 'present' }] }, TT);
    ok(x.s === 200, 'attendance saved');
    x = await call('GET', `/attendance/summary?batch_id=${batch.id}`, null, TT);
    ok(x.data[0].percent === 100, 'attendance summary');
    ok((await call('GET', '/payments', null, TT)).s === 403, 'teacher cannot see payments');
    x = await call('POST', '/batches', { course_id: c0.id, label: 'B2', capacity: 5 }, T);
    ok((await call('GET', `/attendance?batch_id=${x.data.id}`, null, TT)).s === 403, 'teacher blocked from others\' batch');

    // certificate
    x = await call('GET', '/students', null, T);
    const stu = x.data[0];
    x = await call('GET', `/students/${stu.id}`, null, T);
    const enr = (x.data.enrollments || [])[0];
    ok(enr, 'student has enrolment');
    x = await call('POST', '/certificates', { enrollment_id: enr.id, grade: 'A' }, T);
    ok(x.s === 201 && /^PLDI-C-/.test(x.data.cert_no), 'certificate issued');
    const cert = x.data;
    ok((await call('POST', '/certificates', { enrollment_id: enr.id }, T)).s === 409, 'duplicate cert blocked');
    x = await call('GET', `/public/certificates/${cert.cert_no}`);
    ok(x.s === 200 && x.data.valid !== false, 'public verify');
    await call('POST', `/certificates/${cert.id}/revoke`, {}, T);
    x = await call('GET', `/public/certificates/${cert.cert_no}`);
    ok(x.s === 404 || x.data?.revoked || x.data?.valid === false, 'revoked cert not valid');

    // settings
    x = await call('PUT', '/settings', { institute_phone: '0300 1111111' }, T);
    ok(x.s === 200 && x.data.institute_phone === '0300 1111111', 'settings');
    x = await call('GET', '/api-does-not-exist', null, T);
    ok(x.s === 404, '404 json');

    console.log(`\nALL ${pass} CHECKS PASSED`);
  } finally {
    server.close();
    if (pg) await pg.stop();
    require('../src/db').pool.end().catch(() => {});
  }
})().catch((e) => { console.error('\nFAILED after', pass, 'checks:', e.message); process.exit(1); });
