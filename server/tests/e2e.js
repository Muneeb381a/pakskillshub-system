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
    ok(x.s === 201 && /^PSH-C-\d{4}-\d{4,}-[A-Z2-9]{6}$/.test(x.data.cert_no), 'certificate issued');
    const cert = x.data;
    ok((await call('POST', '/certificates', { enrollment_id: enr.id }, T)).s === 409, 'duplicate cert blocked');
    x = await call('GET', `/public/certificates/${cert.cert_no}`);
    ok(x.s === 200 && x.data.valid !== false, 'public verify');
    await call('POST', `/certificates/${cert.id}/revoke`, {}, T);
    x = await call('GET', `/public/certificates/${cert.cert_no}`);
    ok(x.s === 404 || x.data?.revoked || x.data?.valid === false, 'revoked cert not valid');

    // ── v2 features ──
    const day = new Date().toISOString().slice(0, 10);
    x = await call('GET', '/invoices', null, T);
    const inv0 = x.data[0];
    x = await call('GET', `/invoices/${inv0.id}/voucher`, null, T);
    ok(x.s === 200 && x.data.invoice.invoice_no && x.data.institute, 'fee voucher');
    ok((await call('GET', '/reports/courses', null, T)).s === 200, 'course revenue report');
    ok((await call('GET', '/reports/referrals', null, T)).s === 200, 'referral report');
    x = await call('GET', '/dashboard', null, T);
    ok(Array.isArray(x.data.low_attendance), 'dashboard low attendance');

    // export
    const r = await fetch(base + '/export/students', { headers: { Authorization: 'Bearer ' + T } });
    const csv = await r.text();
    ok(r.status === 200 && /student_no/.test(csv) && /text\/csv/.test(r.headers.get('content-type')), 'csv export');
    ok((await fetch(base + '/export/nope', { headers: { Authorization: 'Bearer ' + T } })).status === 404, 'unknown export 404');

    // logo
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    ok((await call('PUT', '/settings', { institute_logo: 'data:text/html;base64,AAAA' }, T)).s === 400, 'bad logo rejected');
    ok((await call('PUT', '/settings', { institute_logo: png }, T)).s === 200, 'logo saved');
    const r2 = await fetch(base + '/public/logo');
    ok(r2.status === 200 && r2.headers.get('content-type') === 'image/png', 'public logo served');
    x = await call('GET', '/public/info');
    ok(x.data.institute.has_logo === true, 'has_logo flag');

    // assessments & results
    x = await call('POST', '/assessments', { batch_id: batch.id, title: 'Quiz 1', kind: 'quiz', total_marks: 20 }, T);
    ok(x.s === 201, 'assessment created');
    const asx = x.data;
    x = await call('GET', `/assessments/${asx.id}/marks`, null, T);
    ok(x.s === 200 && x.data.students.length >= 1, 'marks sheet');
    const stuId = x.data.students[0].student_id;
    ok((await call('PUT', `/assessments/${asx.id}/marks`, { marks: [{ student_id: stuId, marks: 99 }] }, T)).s === 400, 'marks above total rejected');
    ok((await call('PUT', `/assessments/${asx.id}/marks`, { marks: [{ student_id: stuId, marks: 18 }] }, T)).s === 200, 'marks saved');
    x = await call('GET', `/batches/${batch.id}/results`, null, TT);
    ok(x.s === 200 && x.data.students[0].percentage === 90 && x.data.students[0].grade === 'A', 'batch results + grade');
    ok((await call('POST', '/assessments', { batch_id: batch.id, title: 'x', total_marks: 10 }, TT)).s === 201, 'teacher adds assessment to own batch');

    // materials
    x = await call('POST', '/materials', { batch_id: batch.id, title: 'Slides week 1', kind: 'slides', url: 'https://example.com/s' }, TT);
    ok(x.s === 201, 'material added');
    ok((await call('POST', '/materials', { batch_id: batch.id, title: 'bad', url: 'javascript:alert(1)' }, TT)).s === 400, 'unsafe material link rejected');

    // timetable clash
    x = await call('POST', '/batches', { course_id: c0.id, label: 'T1', capacity: 5, class_days: 'Mon,Wed', start_time: '10:00', end_time: '12:00', room: 'R1' }, T);
    ok(x.s === 201, 'batch with timetable');
    x = await call('POST', '/batches', { course_id: c0.id, label: 'T2', capacity: 5, class_days: 'Wed', start_time: '11:00', end_time: '13:00', room: 'r1' }, T);
    ok(x.s === 409 && x.code === 'CLASH', 'timetable clash detected');
    x = await call('POST', '/batches', { course_id: c0.id, label: 'T3', capacity: 5, class_days: 'Wed', start_time: '12:00', end_time: '13:00', room: 'R1' }, T);
    ok(x.s === 201, 'back-to-back classes allowed');
    ok((await call('GET', '/timetable', null, T)).data.length >= 2, 'timetable listed');

    // teacher attendance -> payroll deduction
    x = await call('GET', '/teachers', null, T);
    const tid = x.data[0].id;
    

    ok((await call('PUT', '/teacher-attendance', { date: day, records: [{ teacher_id: tid, status: 'present' }] }, T)).s === 200, 'teacher attendance saved');
    x = await call('GET', '/teacher-attendance/summary', null, T);
    ok(x.s === 200 && x.data.rows.length >= 1, 'teacher attendance summary');

    // promo codes + waitlist
    x = await call('POST', '/promos', { code: 'save10', kind: 'percent', value: 10, max_uses: 5 }, T);
    ok(x.s === 201 && x.data.code === 'SAVE10', 'promo created');
    ok((await call('POST', '/promos', { code: 'save10', kind: 'percent', value: 10 }, T)).s === 409, 'duplicate promo blocked');
    x = await call('GET', `/public/promo/SAVE10?course_id=${c0.id}`);
    ok(x.s === 200 && x.data.kind === 'percent', 'public promo check');
    ok((await call('GET', '/public/promo/NOPE')).s === 404, 'unknown promo 404');

    // testimonials
    x = await call('POST', '/testimonials', { name: 'Ali', course: 'Web', text: 'Great teachers', rating: 5 }, T);
    ok(x.s === 201, 'testimonial created');
    x = await call('GET', '/public/info');
    ok(x.data.testimonials.length === 1, 'testimonial public');

    // cash closing
    x = await call('GET', `/closings?day=${day}`, null, T);
    ok(x.s === 200 && typeof x.data.live.expected === 'number', 'closing figures');
    const exp = x.data.live.expected;
    x = await call('PUT', '/closings', { day, counted: Math.max(0, exp) }, T);
    ok(x.s === 200 && Math.abs(Number(x.data.difference) - (exp < 0 ? -exp : 0)) < 0.01, 'day closed, difference computed');

    // receptionist role + audit
    x = await call('POST', '/users', { username: 'desk1', name: 'Front Desk', role: 'receptionist' }, T);
    ok(x.s === 201, 'receptionist created');
    const dl = x.login;
    x = await call('POST', '/auth/login', { username: dl.username, password: dl.temp_password });
    await call('POST', '/auth/change-password', { current_password: dl.temp_password, new_password: 'Desk#2026xx' }, x.data.token);
    x = await call('POST', '/auth/login', { username: 'desk1', password: 'Desk#2026xx' });
    const RT = x.data.token;
    ok((await call('GET', '/applications', null, RT)).s === 200, 'receptionist sees applications');
    ok((await call('GET', '/counts', null, RT)).s === 200, 'receptionist counts');
    ok((await call('GET', '/students', null, RT)).s === 200, 'receptionist views students');
    ok((await call('GET', '/payments', null, RT)).s === 403, 'receptionist blocked from payments');
    ok((await call('GET', '/payroll', null, RT)).s === 403, 'receptionist blocked from payroll');
    ok((await call('GET', '/audit', null, RT)).s === 403, 'receptionist blocked from audit');
    x = await call('GET', '/audit', null, T);
    ok(x.s === 200 && x.data.length > 0, 'audit log has entries');

    // promo applied at approval + waitlist
    x = await call('POST', '/public/applications', { full_name: 'Zed Ali', phone: '03131234567', email: 'z@example.com', course_id: c0.id, promo_code: 'save10', referred_by: 'Sara Khan' });
    ok(x.s === 201, 'application with promo');
    x = await call('GET', '/applications?status=pending', null, T);
    const zed = x.data.find((a) => a.full_name === 'Zed Ali');
    ok(zed && zed.promo_discount === Math.round(Number(zed.fee) * 0.1), 'promo discount computed on application');
    ok((await call('POST', `/applications/${zed.id}/waitlist`, { note: 'full' }, RT)).s === 200, 'receptionist can waitlist');
    ok((await call('POST', `/applications/${zed.id}/approve`, { batch_id: 1 }, RT)).s === 403, 'receptionist cannot approve');
    x = await call('GET', '/batches', null, T);
    const open = x.data.find((b) => b.label === 'T3');
    x = await call('POST', `/applications/${zed.id}/approve`, { batch_id: open.id }, T);
    ok(x.s === 200, 'waitlisted application approved: ' + (x.message || ''));
    x = await call('GET', '/promos', null, T);
    ok(x.data.find((p) => p.code === 'SAVE10').used === 1, 'promo use counted');
    x = await call('GET', '/reports/referrals', null, T);
    ok(x.data.referrers.some((r) => r.name === 'Sara Khan' && r.admitted === 1), 'referral report');

    // security rules
    await call('POST', '/users', { username: 'acct', name: 'Acct', role: 'accountant' }, T).then(async (u) => {
      const first = await call('POST', '/auth/login', { username: 'acct', password: u.login.temp_password });
      const changed = await call('POST', '/auth/change-password', { current_password: u.login.temp_password, new_password: 'Acct#2026xx' }, first.data.token);
      const AT = changed.data.token;
      ok((await call('GET', '/auth/me', null, first.data.token)).s === 401, 'old token dies after password change');
      ok((await call('GET', '/auth/me', null, AT)).s === 200, 'new token works after password change');
      const st = (await call('GET', '/students', null, AT)).data[0];
      const bt = (await call('GET', '/batches', null, AT)).data.find((b) => b.status === 'active');
      ok((await call('POST', `/students/${st.id}/enroll`, { batch_id: bt.id, discount: 100 }, AT)).s === 403, 'accountant cannot give a discount');
      const inv = (await call('POST', '/invoices', { student_id: st.id, title: 'Extra', amount: 1000 }, AT)).data;
      ok((await call('POST', '/payments', { invoice_id: inv.id, amount: 100, method: 'easypaisa', reference: 'DUP 123456' }, AT)).s === 201, 'first use of a transaction id');
      ok((await call('POST', '/payments', { invoice_id: inv.id, amount: 100, method: 'easypaisa', reference: 'dup123456' }, AT)).s === 409, 'repeat transaction id blocked for staff');
      ok((await call('POST', '/payments', { invoice_id: inv.id, amount: 100, method: 'easypaisa', reference: 'dup123456' }, T)).s === 201, 'admin may repeat it');
      const ex = (await call('POST', '/expenses', { category: 'Rent', title: 'Office', amount: 500 }, AT)).data;
      await call('PUT', `/expenses/${ex.id}`, { category: 'Rent', title: 'Office', amount: 50 }, AT);
      const log = (await call('GET', '/audit', null, T)).data;
      ok(JSON.stringify(log).includes('expenses.update'), 'expense edit is logged');
    });
    for (let i = 0; i < 8; i++) await call('POST', '/auth/login', { username: 'nobody', password: 'x' });
    ok((await call('POST', '/auth/login', { username: 'nobody', password: 'x' })).s === 429, 'account locks after repeated wrong passwords');

    ok((await call('POST', '/settings/test-email', {}, T)).s === 400, 'test email says it is not set up');

    // settings
    x = await call('PUT', '/settings', { institute_phone: '0300 1111111' }, T);
    ok(x.s === 200 && x.data.institute_phone === '0300 1111111', 'settings');
    x = await call('GET', '/api-does-not-exist', null, T);
    ok(x.s === 404, '404 json');

    // students added at the counter
    {
      const bt = (await call('GET', '/batches', null, T)).data.find((b) => b.status === 'active');
      const body = { full_name: 'Counter Student', phone: '0300 7778899', batch_id: bt.id, override_capacity: true };
      let y = await call('POST', '/students', body, T);
      ok(y.s === 201 && y.data.credentials.password, 'student added at the counter: ' + (y.message || ''));
      const sid = y.data.student.id;
      const prof = (await call('GET', `/students/${sid}`, null, T)).data;
      ok(prof.enrollments.length === 1 && prof.invoices.length >= 1, 'enrolment and fee plan made');
      ok((await call('POST', '/students', body, T)).s === 409, 'same phone asks first');
      y = await call('POST', '/students', { full_name: 'Sibling', phone: '03007778899', allow_duplicate: true }, T);
      ok(y.s === 201, 'sibling with same phone, no batch');
      ok((await call('POST', '/students', { full_name: 'No Phone' }, T)).s === 400, 'phone is required');
      y = await call('PUT', `/students/${sid}`, { full_name: 'Counter Renamed', phone: '03007778899', city: 'Faisalabad' }, T);
      ok(y.s === 200 && y.data.full_name === 'Counter Renamed' && y.data.city === 'Faisalabad', 'student edited');
    }

    // lead source and demo classes
    const demoList = (await call('GET', '/demos', null, T));
    ok(demoList.s === 200 && /^\d{4}-\d{2}-\d{2}$/.test(demoList.today), 'demo list gives today');
    ok((await call('POST', '/public/inquiries', { full_name: 'Flyer Visitor', phone: '03331234567', source: 'flyer', demo_date: demoList.tomorrow, demo_time: '3:00 PM' })).s === 201, 'demo booking from a flyer');
    ok((await call('POST', '/public/inquiries', { full_name: 'Odd Link', phone: '03341234567', source: "x'; drop table users;--", demo_date: 'soon' })).s === 201, 'unknown source and bad date are tolerated');
    x = await call('GET', '/demos', null, T);
    const dm = x.data.find((d) => d.full_name === 'Flyer Visitor');
    ok(dm && dm.demo_date === demoList.tomorrow && dm.demo_time === '3:00 PM', 'booking is on the demo list with its exact day');
    ok(!x.data.some((d) => d.full_name === 'Odd Link'), 'no demo without a real date');
    ok((await call('PATCH', `/inquiries/${dm.id}`, { demo_result: 'maybe' }, T)).s === 400, 'bad demo result rejected');
    x = await call('PATCH', `/inquiries/${dm.id}`, { demo_result: 'attended' }, T);
    ok(x.s === 200 && x.data.demo_result === 'attended' && x.data.demo_time === '3:00 PM', 'attendance marked, booking kept');
    x = await call('GET', '/inquiry-sources', null, T);
    ok(x.data.some((r) => r.source === 'flyer' && r.total === 1) && x.data.every((r) => r.source !== undefined), 'sources are counted');
    ok((await call('GET', '/demos')).s === 401, 'demo list needs a login');

    // backup and restore
    ok((await call('GET', '/backup')).s === 401, 'backup needs a login');
    const raw = await fetch(`${base}/backup`, { headers: { Authorization: `Bearer ${T}` } });
    const text = await raw.text();
    const bk = JSON.parse(text);
    ok(raw.status === 200 && bk.tables.students.length > 0 && bk.tables.users.length > 0 && bk.tables.payments.length > 0, 'backup holds the data');
    if (pg) {
      const file = path.join(process.env.TEST_PG_MODULE, 'backup-test.json');
      fs.writeFileSync(file, text);
      await pg.createDatabase('restored');
      const env = { ...process.env, DATABASE_URL: `postgresql://postgres:pw@localhost:${PORT_PG}/restored` };
      const run = () => spawnSync(process.execPath, [path.join(__dirname, '../src/restore.js'), file], { env, encoding: 'utf8' });
      const first = run();
      ok(first.status === 0, 'restore into an empty database: ' + first.stdout + first.stderr);
      const second = run();
      ok(second.status !== 0 && /empty database/.test(second.stderr), 'restore refuses a database that has data');
      const { Client } = require('pg');
      const c = new Client({ connectionString: env.DATABASE_URL });
      await c.connect();
      for (const [t, rows] of Object.entries(bk.tables)) {
        const { rows: [n] } = await c.query(`SELECT COALESCE(json_agg(x), '[]') AS j FROM ${t} x`);
        const norm = (list) => JSON.stringify(list.map((r) => JSON.stringify(r)).sort());
        assert.strictEqual(norm(n.j), norm(rows), 'restored rows differ in ' + t);
      }
      ok(true, 'every table came back identical');
      await c.query(`INSERT INTO inquiries (full_name, phone) VALUES ('After restore', '03001112222')`);
      ok(true, 'new ids continue after restore');
      await c.end();
      fs.rmSync(file);
    }

    // instalment plans, due dates and dropping a course
    {
      const { dueDates } = require('../src/services/people');
      ok(dueDates(3, null, Date.UTC(2026, 11, 28)).join() === '2027-01-04,2027-02-10,2027-03-10', 'late-month admission keeps a month between instalments');
      ok(dueDates(2, null, Date.UTC(2027, 0, 5)).join() === '2027-01-12,2027-02-10', 'early-month admission');
      const cs = (await call('GET', '/courses', null, T)).data;
      const bs = (await call('GET', '/batches', null, T)).data.filter((b) => b.status === 'active');
      const bt = bs[0];
      const course = cs.find((c) => c.id === bt.course_id);
      const setFee = (fee, registration_fee) => call('PUT', `/courses/${course.id}`, { ...course, fee, registration_fee, installments: 3 }, T);
      const profile = async (id) => (await call('GET', `/students/${id}`, null, T)).data;
      const add = async (name, phone, extra) => (await call('POST', '/students', { full_name: name, phone, batch_id: bt.id, override_capacity: true, ...extra }, T));

      await setFee(10000, 1000);
      let r = await add('Plan One', '03001110001', { installments: 4, discount: 1001 });
      ok(r.s === 201, 'student with own number of instalments');
      let p = await profile(r.data.student.id);
      const net = (l) => l.filter((i) => i.status !== 'cancelled').reduce((t, i) => t + Number(i.amount) - Number(i.discount), 0);
      ok(p.invoices.length === 4 && net(p.invoices) === 9999, 'four instalments add up to fee + registration - discount');
      ok(p.invoices.every((i) => Number.isInteger(Number(i.amount) - Number(i.discount))), 'whole rupees');
      ok((await add('Bad Count', '03001110002', { installments: 13 })).s === 400, '13 instalments refused');

      const first = p.invoices[0];
      ok((await call('PATCH', `/invoices/${first.id}/due-date`, { due_date: '2027-05-20' }, T)).s === 200, 'due date changed');
      ok((await call('PATCH', `/invoices/${first.id}/due-date`, { due_date: 'soon' }, T)).s === 400, 'bad date refused');

      await call('POST', '/payments', { invoice_id: first.id, amount: 500, method: 'cash' }, T);
      r = await call('PATCH', `/enrollments/${p.enrollments[0].id}`, { status: 'dropped', cancel_unpaid: true }, T);
      ok(r.s === 200 && r.data.cancelled === 3 && r.data.part_paid === 1, 'dropping cancels untouched instalments only');

      await setFee(0, 0);
      r = await add('Plan Later', '03001110003');
      const sid = r.data.student.id;
      p = await profile(sid);
      const eid = p.enrollments[0].id;
      ok(p.invoices.length === 0, 'no fee, no instalments');
      ok((await call('POST', `/enrollments/${eid}/plan`, {}, T)).s === 400, 'plan needs a course fee');
      await setFee(9000, 0);
      ok((await call('POST', `/enrollments/${eid}/plan`, { installments: 2, discount: 1000 }, T)).s === 201, 'plan created afterwards');
      p = await profile(sid);
      ok(p.invoices.length === 2 && net(p.invoices) === 8000, 'late plan adds up');
      ok((await call('POST', `/enrollments/${eid}/plan`, {}, T)).s === 409, 'no second plan');
    }

    console.log(`\nALL ${pass} CHECKS PASSED`);
  } finally {
    server.close();
    if (pg) await pg.stop();
    require('../src/db').pool.end().catch(() => {});
  }
})().catch((e) => { console.error('\nFAILED after', pass, 'checks:', e.message); process.exit(1); });
