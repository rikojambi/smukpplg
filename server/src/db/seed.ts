import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb, getDb, withTransaction } from './connection.js';
import { migrate } from './migrate.js';
import { uid } from '../utils/id.js';
import type Database from 'better-sqlite3';

type RubricSeed = {
  name: string;
  typeId: string;
  description: string;
  criteria: { name: string; weight: number; indicators: string[]; critical?: boolean; minScore?: number; code?: string }[];
};

function createRubric(db: Database.Database, seed: RubricSeed) {
  const rubricId = uid('rub');
  db.prepare(`INSERT INTO assessment_rubrics (id, examination_type_id, name, description, total_weight)
              VALUES (?,?,?,?,100)`).run(rubricId, seed.typeId, seed.name, seed.description);
  let order = 0;
  for (const c of seed.criteria) {
    const cid = uid('cri');
    db.prepare(`INSERT INTO rubric_criteria
      (id,rubric_id,code,name,weight,order_index,is_critical,min_score,competency_standard_id)
      VALUES (?,?,?,?,?,?,?,?,(SELECT id FROM competency_standards WHERE code=? LIMIT 1))`)
      .run(cid, rubricId, c.code || null, c.name, c.weight, order++, c.critical ? 1 : 0, c.minScore || 1, c.code || null);
    const iw = Math.round((c.weight / c.indicators.length) * 10000) / 10000;
    c.indicators.forEach((name, ii) => {
      db.prepare(`INSERT INTO rubric_indicators
        (id,criteria_id,name,weight,order_index,score1_desc,score2_desc,score3_desc,score4_desc)
        VALUES (?,?,?,?,?,?,?,?,?)`)
        .run(uid('ind'), cid, name, iw, ii,
          `Belum mampu menunjukkan "${name}" meskipun dengan arahan intensif.`,
          `Sebagian "${name}" terpenuhi, masih perlu bantuan.`,
          `"${name}" terpenuhi secara mandiri sesuai standar.`,
          `"${name}" terpenuhi mandiri, dapat menjelaskan alasan teknis dan variasi kasus.`);
    });
  }
  return rubricId;
}

function ensureRubrics(db: Database.Database) {
  const rubrics: RubricSeed[] = [
    {
      name: 'Rubrik Default AAS PPLG', typeId: 'ext-aas', description: 'Asesmen Akhir Semester kompetensi keahlian PPLG.',
      criteria: [
        { name: 'Pemahaman Konsep', weight: 15, indicators: ['Memahami konsep dasar', 'Menjelaskan istilah teknis', 'Mengaitkan konsep dengan praktik'], code: 'JW-A' },
        { name: 'Logika dan Algoritma', weight: 20, indicators: ['Menyusun alur logika', 'Menggunakan struktur kontrol', 'Memecahkan masalah secara sistematis'], code: 'JP-01' },
        { name: 'Implementasi Kode', weight: 25, indicators: ['Menulis kode sesuai spesifikasi', 'Struktur kode rapi', 'Fitur berjalan benar'], code: 'JW-B' },
        { name: 'Database', weight: 15, indicators: ['Desain tabel/relasi', 'Query CRUD benar', 'Integritas data'], code: 'JW-D' },
        { name: 'Debugging', weight: 15, indicators: ['Mengidentifikasi error', 'Memperbaiki bug', 'Menguji perbaikan'], code: 'JP-10' },
        { name: 'Penjelasan Program', weight: 10, indicators: ['Menjelaskan alur program', 'Menjawab pertanyaan teknis'] },
      ],
    },
    {
      name: 'Rubrik Default Seminar PKL', typeId: 'ext-pkl', description: 'Seminar hasil PKL dengan fokus identifikasi masalah, solusi aplikasi, dan live technical examination.',
      criteria: [
        { name: 'Identifikasi Masalah dan Analisis Kebutuhan', weight: 10, indicators: ['Masalah tempat PKL teridentifikasi jelas', 'Pengguna dan proses kerja dipetakan', 'Kebutuhan sistem dirumuskan'] },
        { name: 'Kualitas Laporan', weight: 10, indicators: ['Sistematika dan kelengkapan bab', 'Analisis dan perancangan terdokumentasi'] },
        { name: 'Perancangan Sistem', weight: 10, indicators: ['Desain struktur dan ERD jelas', 'Desain antarmuka sesuai kebutuhan'] },
        { name: 'Implementasi Aplikasi', weight: 25, indicators: ['Fitur utama berjalan', 'Kode sesuai praktik baik', 'Solusi sesuai masalah yang diidentifikasi'], code: 'JW-B' },
        { name: 'Database dan Pengolahan Data', weight: 10, indicators: ['Struktur database benar', 'CRUD dan validasi data berjalan'], code: 'JW-D' },
        { name: 'Pengujian dan Kualitas Aplikasi', weight: 10, indicators: ['Pengujian fungsional dilakukan', 'Penanganan error dan keamanan dasar'] },
        { name: 'Live Technical Examination', weight: 15, indicators: ['Memahami kode yang dibuat', 'Mampu melakukan perubahan kecil mandiri', 'Mampu debugging dan menjelaskan perubahan'], critical: true, minScore: 2, code: 'JP-15' },
        { name: 'Presentasi dan Pertanggungjawaban', weight: 10, indicators: ['Presentasi jelas dan sistematis', 'Menjawab pertanyaan teknis dengan tepat'] },
      ],
    },
    {
      name: 'Rubrik Default Latihan UKK', typeId: 'ext-ukk', description: 'Simulasi UKK berbasis proyek nyata dan perubahan kebutuhan mendadak.',
      criteria: [
        { name: 'Analisis Kebutuhan', weight: 10, indicators: ['Kebutuhan fungsional dipetakan', 'Pengguna dan batasan sistem dijelaskan'] },
        { name: 'Perancangan Sistem', weight: 10, indicators: ['Arsitektur dan modul jelas', 'Desain database dan alur sesuai kebutuhan'] },
        { name: 'Database', weight: 15, indicators: ['Skema dan relasi benar', 'Query dan transaksi tepat', 'Integritas data terjaga'], code: 'JW-D' },
        { name: 'Frontend', weight: 15, indicators: ['Antarmuka sesuai spesifikasi', 'Responsif dan dapat digunakan', 'Validasi input berjalan'], code: 'JW-B' },
        { name: 'Backend dan Logika', weight: 20, indicators: ['Logika bisnis benar', 'API/CRUD berfungsi', 'Autentikasi dan otorisasi dasar'], code: 'JW-C' },
        { name: 'Integrasi Sistem', weight: 10, indicators: ['Frontend dan backend terhubung', 'Perubahan kebutuhan diimplementasikan'] },
        { name: 'Testing dan Debugging', weight: 10, indicators: ['Pengujian dilakukan', 'Bug ditemukan dan diperbaiki'], code: 'JP-10' },
        { name: 'Dokumentasi dan Presentasi', weight: 10, indicators: ['Dokumentasi instalasi dan fitur', 'Presentasi dan tanya jawab'] },
      ],
    },
  ];
  for (const r of rubrics) {
    const exists = db.prepare(`SELECT 1 FROM assessment_rubrics WHERE name=?`).get(r.name);
    if (!exists) {
      createRubric(db, r);
      console.log(`[seed] rubric created: ${r.name}`);
    }
  }
}

function ensureCompetencyStandards(db: Database.Database) {
  const standards = [
    { track: 'junior_web', code: 'JW-A', name: 'Dasar Pemrograman', indicators: ['Variabel dan tipe data', 'Operator', 'Percabangan', 'Perulangan', 'Fungsi', 'Array dan objek', 'Algoritma', 'Debugging'] },
    { track: 'junior_web', code: 'JW-B', name: 'Frontend Development', indicators: ['HTML semantik', 'CSS', 'Responsive design', 'JavaScript', 'DOM manipulation', 'Event handling', 'Form validation', 'Fetch API', 'Dasar aksesibilitas'] },
    { track: 'junior_web', code: 'JW-C', name: 'Backend Development', indicators: ['Konsep server', 'HTTP/HTTPS', 'REST API', 'Routing', 'Request/response', 'CRUD', 'Autentikasi', 'Otorisasi', 'Validasi data', 'Error handling'] },
    { track: 'junior_web', code: 'JW-D', name: 'Database', indicators: ['Relational database', 'MySQL/PostgreSQL', 'SQL', 'Primary key', 'Foreign key', 'Relasi tabel', 'JOIN', 'Normalisasi dasar', 'Query dan transaksi'] },
    { track: 'junior_web', code: 'JW-E', name: 'Software Engineering', indicators: ['Git', 'GitHub', 'Struktur folder', 'Clean code', 'Dokumentasi', 'Testing', 'Debugging', 'Dasar keamanan aplikasi'] },
    { track: 'junior_programmer', code: 'JP-01', name: 'Dasar Algoritma dan Flowchart', indicators: ['Notasi algoritma', 'Flowchart', 'Pemecahan masalah'] },
    { track: 'junior_programmer', code: 'JP-02', name: 'Pemrograman Prosedural', indicators: ['Struktur program prosedural', 'Modularisasi'] },
    { track: 'junior_programmer', code: 'JP-03', name: 'Pemrograman Berorientasi Objek', indicators: ['Class dan objek', 'Enkapsulasi', 'Pewarisan', 'Polimorfisme'] },
    { track: 'junior_programmer', code: 'JP-04', name: 'Variabel dan Tipe Data', indicators: ['Deklarasi variabel', 'Tipe data primitif', 'Konversi tipe'] },
    { track: 'junior_programmer', code: 'JP-05', name: 'Percabangan dan Perulangan', indicators: ['Kondisi', 'Percabangan bersarang', 'Perulangan'] },
    { track: 'junior_programmer', code: 'JP-06', name: 'Fungsi dan Prosedur', indicators: ['Parameter dan nilai balik', 'Rekursi', 'Pemrograman modular'] },
    { track: 'junior_programmer', code: 'JP-07', name: 'Array dan Struktur Data Dasar', indicators: ['Array', 'List', 'Stack dan queue'] },
    { track: 'junior_programmer', code: 'JP-08', name: 'Pengolahan File', indicators: ['Membaca file', 'Menulis file', 'Format CSV/JSON'] },
    { track: 'junior_programmer', code: 'JP-09', name: 'Database dan SQL', indicators: ['Koneksi database', 'Query CRUD', 'Transaksi'] },
    { track: 'junior_programmer', code: 'JP-10', name: 'Debugging', indicators: ['Membaca pesan error', 'Melacak alur program', 'Memperbaiki bug'] },
    { track: 'junior_programmer', code: 'JP-11', name: 'Exception Handling', indicators: ['Try/catch', 'Penanganan error'] },
    { track: 'junior_programmer', code: 'JP-12', name: 'Pengujian Program', indicators: ['Unit test', 'Test case', 'Verifikasi hasil'] },
    { track: 'junior_programmer', code: 'JP-13', name: 'Dokumentasi Kode', indicators: ['Komentar kode', 'Dokumentasi fungsi', 'README'] },
    { track: 'junior_programmer', code: 'JP-14', name: 'Version Control', indicators: ['Git dasar', 'Branch dan merge', 'Kolaborasi GitHub'] },
    { track: 'junior_programmer', code: 'JP-15', name: 'Pemecahan Masalah', indicators: ['Memahami perubahan', 'Mendesain solusi', 'Menguji solusi'] },
  ];
  for (const s of standards) {
    const exists = db.prepare(`SELECT 1 FROM competency_standards WHERE code=?`).get(s.code);
    if (exists) continue;
    const sid = uid('std');
    db.prepare(`INSERT INTO competency_standards (id,track,code,name,description) VALUES (?,?,?,?,?)`)
      .run(sid, s.track, s.code, s.name, `${s.track === 'junior_web' ? 'Junior Web Programmer' : 'Junior Programmer'} — ${s.name}`);
    for (const ind of s.indicators) {
      db.prepare(`INSERT INTO competency_indicators (id,standard_id,name) VALUES (?,?,?)`).run(uid('cin'), sid, ind);
    }
  }
  console.log('[seed] competency standards ensured');
}

function ensureQuestions(db: Database.Database) {
  const qs: { level: number; track: string; area: string; question: string; expected: string; tags?: string }[] = [
    { level: 1, track: 'junior_web', area: 'Dasar Web', question: 'Apa fungsi HTML dalam sebuah halaman web?', expected: 'HTML menyusun struktur dan makna konten (semantik) halaman web.', tags: 'html' },
    { level: 1, track: 'junior_web', area: 'Dasar Web', question: 'Apa fungsi CSS dan bagaimana CSS membantu responsive design?', expected: 'CSS mengatur tampilan; media query dan unit relatif membantu tampilan menyesuaikan ukuran layar.', tags: 'css' },
    { level: 1, track: 'junior_web', area: 'Dasar Web', question: 'Apa perbedaan frontend dan backend?', expected: 'Frontend berjalan di browser untuk antarmuka; backend berjalan di server untuk logika, data, dan otorisasi.', tags: 'umum' },
    { level: 1, track: 'junior_programmer', area: 'Dasar', question: 'Apa perbedaan variabel dan konstanta?', expected: 'Variabel nilainya dapat diubah, konstanta tidak dapat diubah setelah didefinisikan.', tags: 'dasar' },
    { level: 2, track: 'junior_web', area: 'Backend', question: 'Bagaimana proses login bekerja dari browser sampai server?', expected: 'Kredensial dikirim via HTTPS, server memverifikasi hash password, membuat sesi/token, cookie httpOnly dikirim kembali.', tags: 'auth' },
    { level: 2, track: 'junior_web', area: 'Backend', question: 'Bagaimana aplikasi menyimpan data dengan aman?', expected: 'Menggunakan database dengan transaksi, validasi input, prepared statement, dan kontrol akses.', tags: 'database' },
    { level: 2, track: 'junior_programmer', area: 'Algoritma', question: 'Kapan sebaiknya menggunakan perulangan for dan while?', expected: 'For untuk jumlah iterasi diketahui; while untuk iterasi bergantung kondisi.', tags: 'algoritma' },
    { level: 2, track: 'junior_programmer', area: 'Database', question: 'Apa fungsi primary key dan foreign key?', expected: 'Primary key mengidentifikasi baris unik; foreign key menjaga relasi dan integritas antartabel.', tags: 'database' },
    { level: 3, track: 'junior_web', area: 'Analisis', question: 'Apa kelemahan aplikasi yang tidak memiliki validasi input di server?', expected: 'Data tidak valid/injeksi dapat masuk, integritas dan keamanan menurun; validasi client saja tidak cukup.', tags: 'security' },
    { level: 3, track: 'junior_web', area: 'Analisis', question: 'Bagaimana jika jumlah pengguna aplikasi meningkat 10x?', expected: 'Perlu indeks database, caching, optimasi query, pembatasan konkurensi, dan skalabilitas server.', tags: 'performance' },
    { level: 3, track: 'junior_programmer', area: 'Analisis', question: 'Bagaimana mengatasi data tidak valid sebelum disimpan?', expected: 'Validasi tipe, rentang, format; gunakan constraint database dan transaksi.', tags: 'validasi' },
    { level: 3, track: 'junior_programmer', area: 'Analisis', question: 'Bagaimana mencegah akses tanpa izin pada fitur admin?', expected: 'Autentikasi, otorisasi berbasis peran, pemeriksaan di server setiap endpoint, audit log.', tags: 'security' },
    { level: 4, track: 'junior_web', area: 'Pemecahan Masalah', question: 'Bagaimana mengembangkan aplikasi jika kebutuhan pengguna berubah mendadak?', expected: 'Memetakan dampak, memprioritaskan perubahan kecil, menjaga modularitas, regression test, komunikasi.', tags: 'adaptasi' },
    { level: 4, track: 'junior_web', area: 'Pemecahan Masalah', question: 'Bagaimana meningkatkan keamanan aplikasi web secara bertahap?', expected: 'HTTPS, hashing password, session aman, CSRF, validasi, sanitasi output, RBAC, audit, backup.', tags: 'security' },
    { level: 4, track: 'junior_programmer', area: 'Pemecahan Masalah', question: 'Bagaimana memperbaiki bug yang hanya muncul pada data tertentu?', expected: 'Reproduksi dengan data minimum,isolasi penyebab, unit test regresi, perbaikan, verifikasi.', tags: 'debugging' },
    { level: 4, track: 'junior_programmer', area: 'Pemecahan Masalah', question: 'Bagaimana mengembangkan program menjadi sistem yang lebih besar?', expected: 'Pemisahan modul, arsitektur berlapis, konfigurasi, logging, testing otomatis, dokumentasi.', tags: 'arsitektur' },
  ];
  if ((db.prepare(`SELECT COUNT(*) as c FROM technical_questions`).get() as any).c > 0) return;
  const ins = db.prepare(`INSERT INTO technical_questions (id, examination_type_id, competency_area, level, question, expected_answer, is_active, track, tags)
    VALUES (?,?,?,?,?,?,1,?,?)`);
  for (const q of qs) ins.run(uid('qst'), null, q.area, q.level, q.question, q.expected, q.track, q.tags || null);
  console.log(`[seed] ${qs.length} technical questions created`);
}

function ensureProjects(db: Database.Database) {
  if ((db.prepare(`SELECT COUNT(*) as c FROM projects WHERE is_template=1`).get() as any).c > 0) return;
  const projects = [
    { title: 'Aplikasi Pencatatan Inventaris', level: 'basic', tech: 'HTML, CSS, JavaScript, SQLite', users: 'Admin gudang', functional: ['Tambah, ubah, hapus barang', 'Pencarian barang', 'Laporan stok sederhana'], nonfunctional: ['Responsive', 'Validasi input'] },
    { title: 'Aplikasi Daftar Siswa', level: 'basic', tech: 'PHP/Node.js, MySQL/SQLite', users: 'Tata usaha', functional: ['CRUD data siswa', 'Filter kelas', 'Ekspor CSV'], nonfunctional: ['Data unik NIS', 'Tampilan sederhana'] },
    { title: 'Aplikasi Kas Sederhana', level: 'basic', tech: 'Python/JavaScript, SQLite', users: 'Bendahara', functional: ['Catat pemasukan dan pengeluaran', 'Saldo otomatis', 'Laporan harian'], nonfunctional: ['Perhitungan presisi', 'Validasi angka'] },
    { title: 'Aplikasi Perpustakaan Sederhana', level: 'basic', tech: 'HTML, CSS, JS, SQLite', users: 'Pustakawan, siswa', functional: ['CRUD buku', 'Peminjaman dan pengembalian', 'Pencarian judul'], nonfunctional: ['Status peminjaman jelas'] },
    { title: 'Sistem Informasi Penjualan', level: 'intermediate', tech: 'Node.js/Express, SQLite, React', users: 'Kasir, manajer', functional: ['Produk, pelanggan, transaksi', 'Laporan penjualan', 'Diskon sederhana'], nonfunctional: ['Login kasir', 'Transaksi database'] },
    { title: 'Sistem Reservasi', level: 'intermediate', tech: 'PHP/Node.js, MySQL', users: 'Resepsionis, pelanggan', functional: ['CRUD jadwal', 'Form reservasi', 'Konfirmasi reservasi'], nonfunctional: ['Cegah double booking'] },
    { title: 'Aplikasi Manajemen Stok', level: 'intermediate', tech: 'Node.js, SQLite, React', users: 'Admin stok', functional: ['Stok masuk/keluar', 'Minimal stok', 'Laporan stok'], nonfunctional: ['Audit perubahan stok'] },
    { title: 'Sistem Informasi Akademik', level: 'intermediate', tech: 'Python Flask/Node.js, SQLite', users: 'Guru, siswa', functional: ['Data siswa, kelas, nilai', 'Input nilai', 'Rekap nilai'], nonfunctional: ['RBAC', 'Validasi nilai'] },
    { title: 'Aplikasi Pengelolaan Layanan Pelanggan', level: 'intermediate', tech: 'Node.js, SQLite', users: 'Customer service', functional: ['Tiket keluhan', 'Status tiket', 'Balasan'], nonfunctional: ['Riwayat tiket'] },
    { title: 'Sistem POS Terintegrasi', level: 'advanced', tech: 'Node.js, SQLite, React', users: 'Kasir, manajer, admin', functional: ['Produk, transaksi, pembayaran', 'Laporan harian', 'Manajemen user'], nonfunctional: ['RBAC', 'Transaksi', 'Audit'] },
    { title: 'Sistem Manajemen Sekolah', level: 'advanced', tech: 'NestJS/Express, PostgreSQL/SQLite', users: 'Admin, guru, siswa', functional: ['Academic year, kelas, siswa', 'Jadwal, absensi, nilai', 'Laporan'], nonfunctional: ['Multi-role', 'Keamanan', 'Skalabilitas'] },
    { title: 'Aplikasi Manajemen Proyek', level: 'advanced', tech: 'Node.js, React, SQLite', users: 'Manajer, anggota tim', functional: ['Proyek, tugas, status', 'Tenggat waktu', 'Dashboard progres'], nonfunctional: ['Kolaborasi', 'Notifikasi'] },
    { title: 'Sistem Pengelolaan Keuangan', level: 'advanced', tech: 'Python/Node.js, SQLite', users: 'Bendahara, pimpinan', functional: ['Anggaran, pemasukan, pengeluaran', 'Laporan bulanan', 'Persetujuan'], nonfunctional: ['Integritas data', 'Audit trail'] },
    { title: 'Aplikasi API Multi-Role', level: 'advanced', tech: 'Node.js/Express, SQLite, JWT', users: 'Admin, staff, publik', functional: ['REST API CRUD', 'Autentikasi dan otorisasi', 'Dokumentasi API'], nonfunctional: ['Rate limit', 'Validasi', 'Error handling'] },
  ];
  const insProject = db.prepare(`INSERT INTO projects
    (id,title,problem_description,level,functional_spec,nonfunctional_spec,is_template,category,time_limit_minutes)
    VALUES (?,?,?,?,?,?,1,'ukk_bank',240)`);
  const insReq = db.prepare(`INSERT INTO project_requirements (id,project_id,kind,description,order_index) VALUES (?,?,?,?,?)`);
  for (const p of projects) {
    const pid = uid('prj');
    insProject.run(pid, p.title, `Bank proyek latihan UKK level ${p.level}. Teknologi: ${p.tech}. Pengguna: ${p.users}.`, p.level, p.tech, p.users);
    p.functional.forEach((d, i) => insReq.run(uid('pre'), pid, 'functional', d, i));
    p.nonfunctional.forEach((d, i) => insReq.run(uid('pre'), pid, 'nonfunctional', d, i));
  }
  const pklId = uid('prj');
  db.prepare(`INSERT INTO projects (id,title,problem_description,is_template,category,time_limit_minutes)
    VALUES (?,?,?,1,'pkl_template',240)`).run(pklId, 'Template Proyek Seminar PKL', 'Template identitas proyek PKL: gunakan sebagai contoh saat membuat sesi seminar.');
  insReq.run(uid('pre'), pklId, 'user', 'Identifikasi masalah tempat PKL dan pengguna aplikasi.', 0);
  insReq.run(uid('pre'), pklId, 'functional', 'Demonstrasikan login, CRUD, validasi, dan penyimpanan data.', 1);
  insReq.run(uid('pre'), pklId, 'functional', 'Terima perubahan kecil dari penguji (live coding).', 2);
  console.log(`[seed] ${projects.length + 1} project templates created`);
}

function ensureSettings(db: Database.Database) {
  const defaults: Record<string, unknown> = {
    school: { name: 'SMK PPLG', address: '', principal: '', logo_path: '', signature_name: '' },
    assessment: { scale: 4, passScore: 75, scoreLabels: ['Belum Kompeten', 'Mulai Berkembang', 'Kompeten', 'Sangat Kompeten'], criticalCompetencies: ['Live Technical Examination', 'Integritas Kerja'] },
    examStages: [
      { name: 'Analisis soal', minutes: 20 }, { name: 'Perancangan', minutes: 30 },
      { name: 'Implementasi', minutes: 120 }, { name: 'Pengujian dan debugging', minutes: 30 },
      { name: 'Presentasi', minutes: 10 }, { name: 'Live coding', minutes: 20 }, { name: 'Tanya jawab', minutes: 10 },
    ],
    backup: { autoEnabled: false, intervalHours: 24, keepLast: 10 },
  };
  const ins = db.prepare(`INSERT OR IGNORE INTO system_settings (key,value_json) VALUES (?,?)`);
  for (const [key, value] of Object.entries(defaults)) ins.run(key, JSON.stringify(value));
}

export function seed() {
  initDb();
  migrate();
  const db = getDb();
  withTransaction(() => {
    ensureCompetencyStandards(db);
    ensureRubrics(db);
    ensureQuestions(db);
    ensureProjects(db);
    ensureSettings(db);
  });
  console.log('[seed] done');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  try { seed(); } catch (e) { console.error(e); process.exit(1); }
}
