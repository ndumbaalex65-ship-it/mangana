const express = require('express');
const path = require('path');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const cors = require('cors');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Initialize SQLite DB
const DBSOURCE = "mangana.db";
const db = new sqlite3.Database(DBSOURCE, (err) => {
  if (err) {
    console.error(err.message);
    throw err;
  } else {
    console.log('Connected to SQLite database.');
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password TEXT,
      role TEXT,
      fullname TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_number TEXT UNIQUE,
      firstname TEXT,
      lastname TEXT,
      class TEXT,
      parent_phone TEXT,
      parent_email TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER,
      subject_id INTEGER,
      term TEXT,
      year INTEGER,
      mark REAL,
      entered_by INTEGER,
      entered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(student_id) REFERENCES students(id),
      FOREIGN KEY(subject_id) REFERENCES subjects(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT,
      message TEXT,
      posted_by INTEGER,
      posted_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Seed default users and subjects
    const seedUsers = () => {
      const adminPass = bcrypt.hashSync('Admin@123', 8);
      const teacherPass = bcrypt.hashSync('Teach@123', 8);
      db.get("SELECT COUNT(*) as cnt FROM users", (err, row) => {
        if (row.cnt === 0) {
          db.run(`INSERT INTO users (username, password, role, fullname) VALUES (?, ?, ?, ?)`, ['admin', adminPass, 'admin', 'School Admin']);
          db.run(`INSERT INTO users (username, password, role, fullname) VALUES (?, ?, ?, ?)`, ['teacher1', teacherPass, 'teacher', 'Teacher One']);
        }
      });
    };

    const seedSubjects = () => {
      const subjects = ['ICT','BIOLOGY','ACCOUNTS','PHYSICS','CIVICS','ENGLISH','LUVALA','MATHS','GEOGRAPHY','CHEMISTRY','HOME ECONOMICS','PHYSICAL EDUCATION','RE'];
      subjects.forEach(s => {
        db.run(`INSERT OR IGNORE INTO subjects (name) VALUES (?)`, [s]);
      });
    };

    seedUsers();
    seedSubjects();
  }
});

// Auth (simple sessionless auth using username/password checks)
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  db.get('SELECT * FROM users WHERE username = ?', [username], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    const pwOk = bcrypt.compareSync(password, user.password);
    if (!pwOk) return res.status(401).json({ error: 'Invalid credentials' });
    // return user info (no token for simplicity)
    res.json({ id: user.id, username: user.username, role: user.role, fullname: user.fullname });
  });
});

// Students CRUD
app.post('/api/students', (req, res) => {
  const { student_number, firstname, lastname, class: cls, parent_phone, parent_email } = req.body;
  const sql = 'INSERT INTO students (student_number, firstname, lastname, class, parent_phone, parent_email) VALUES (?,?,?,?,?,?)';
  db.run(sql, [student_number, firstname, lastname, cls, parent_phone, parent_email], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID });
  });
});

app.get('/api/students', (req, res) => {
  db.all('SELECT * FROM students', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.get('/api/students/:student_number', (req, res) => {
  const sn = req.params.student_number;
  db.get('SELECT * FROM students WHERE student_number = ?', [sn], (err, student) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!student) return res.status(404).json({ error: 'Student not found' });
    // get marks
    db.all(`SELECT m.*, s.name as subject FROM marks m JOIN subjects s ON m.subject_id = s.id WHERE student_id = ?`, [student.id], (err, marks) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ student, marks });
    });
  });
});

// Subjects
app.get('/api/subjects', (req, res) => {
  db.all('SELECT * FROM subjects', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Marks
app.post('/api/marks', (req, res) => {
  const { student_id, subject_id, term, year, mark, entered_by } = req.body;
  const sql = 'INSERT INTO marks (student_id, subject_id, term, year, mark, entered_by) VALUES (?,?,?,?,?,?)';
  db.run(sql, [student_id, subject_id, term, year, mark, entered_by], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID });
  });
});

app.put('/api/marks/:id', (req, res) => {
  const id = req.params.id;
  const { mark } = req.body;
  db.run('UPDATE marks SET mark = ? WHERE id = ?', [mark, id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ changes: this.changes });
  });
});

app.delete('/api/marks/:id', (req, res) => {
  const id = req.params.id;
  db.run('DELETE FROM marks WHERE id = ?', [id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ changes: this.changes });
  });
});

app.get('/api/marks/history/:student_id', (req, res) => {
  const sid = req.params.student_id;
  db.all('SELECT m.*, s.name as subject FROM marks m JOIN subjects s ON m.subject_id = s.id WHERE m.student_id = ? ORDER BY entered_at DESC', [sid], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Announcements
app.post('/api/announcements', (req, res) => {
  const { title, message, posted_by } = req.body;
  db.run('INSERT INTO announcements (title, message, posted_by) VALUES (?,?,?)', [title, message, posted_by], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID });
  });
});

app.get('/api/announcements', (req, res) => {
  db.all('SELECT a.*, u.fullname as posted_by_name FROM announcements a LEFT JOIN users u ON a.posted_by = u.id ORDER BY posted_at DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Search results by student number (already covered by /api/students/:student_number)

// Simple SMS/Email send endpoints (placeholders) - these only simulate sending
app.post('/api/send-sms', (req, res) => {
  const { phone, message } = req.body;
  console.log(`Simulated SMS to ${phone}: ${message}`);
  res.json({ success: true });
});

app.post('/api/send-email', (req, res) => {
  const { email, subject, message } = req.body;
  console.log(`Simulated Email to ${email}: ${subject} - ${message}`);
  res.json({ success: true });
});

// Fallback to serve index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));

