const api = {
  login: (u,p)=> fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})}).then(r=>r.json()),
  searchStudent: (sn)=> fetch(`/api/students/${encodeURIComponent(sn)}`).then(r=>r.json()),
  getAnnouncements: ()=> fetch('/api/announcements').then(r=>r.json()),
  postAnnouncement: (title,message,posted_by)=> fetch('/api/announcements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,message,posted_by})}).then(r=>r.json()),
  getSubjects: ()=> fetch('/api/subjects').then(r=>r.json()),
  postMarks: (m)=> fetch('/api/marks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(m)}).then(r=>r.json()),
  getStudents: ()=> fetch('/api/students').then(r=>r.json()),
  sendSms: (phone,message)=> fetch('/api/send-sms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,message})}).then(r=>r.json()),
  sendEmail: (email,subject,message)=> fetch('/api/send-email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,subject,message})}).then(r=>r.json())
}

let currentUser = null;

document.getElementById('searchBtn').addEventListener('click', async ()=>{
  const sn = document.getElementById('searchStudentNumber').value.trim();
  if(!sn) return alert('Enter student number');
  const res = await api.searchStudent(sn);
  if(res.error) return document.getElementById('resultArea').innerText = 'Student not found';
  renderResult(res);
});

function renderResult(data){
  const s = data.student;
  const marks = data.marks || [];
  let html = `<h3>${s.firstname} ${s.lastname} — ${s.class}</h3>`;
  html += `<p>Student Number: ${s.student_number}</p>`;
  if(marks.length===0) html += '<p>No marks found</p>';
  else{
    html += '<table class="marks"><tr><th>Subject</th><th>Term</th><th>Year</th><th>Mark</th></tr>';
    marks.forEach(m=> html += `<tr><td>${m.subject}</td><td>${m.term}</td><td>${m.year}</td><td>${m.mark}</td></tr>`);
    html += '</table>';
  }
  document.getElementById('resultArea').innerHTML = html;
}

// PDF download
document.getElementById('downloadPdfBtn').addEventListener('click', async ()=>{
  const sn = document.getElementById('searchStudentNumber').value.trim();
  if(!sn) return alert('Enter student number');
  const res = await api.searchStudent(sn);
  if(res.error) return alert('Student not found');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const s = res.student;
  doc.setFontSize(14); doc.text('Mangana Primary & Secondary School',14,20);
  doc.setFontSize(11); doc.text(`Student: ${s.firstname} ${s.lastname}`,14,30);
  doc.text(`Student Number: ${s.student_number}`,14,36);
  let y=46;
  doc.text('Results:',14,y); y+=6;
  const marks = res.marks||[];
  if(marks.length===0) doc.text('No marks found',14,y);
  else{
    marks.forEach(m=>{ doc.text(`${m.subject} - ${m.term} ${m.year}: ${m.mark}`,14,y); y+=6; });
  }
  doc.save(`${s.student_number}_results.pdf`);
});

// Announcements
async function loadAnnouncements(){
  const anns = await api.getAnnouncements();
  const el = document.getElementById('announcementsList');
  el.innerHTML = '';
  anns.forEach(a => {
    const d = document.createElement('div');
    d.className = 'announcement';
    d.innerHTML = `<strong>${a.title}</strong> <em>(${a.posted_at})</em><p>${a.message}</p>`;
    el.appendChild(d);
  })
}
loadAnnouncements();

// Login
document.getElementById('loginBtn').addEventListener('click', async ()=>{
  const u = document.getElementById('username').value.trim();
  const p = document.getElementById('password').value;
  if(!u||!p) return alert('Enter credentials');
  const res = await api.login(u,p);
  if(res.error) return alert('Login failed');
  currentUser = res;
  showAdminArea();
});

async function showAdminArea(){
  const area = document.getElementById('adminArea');
  area.style.display='block';
  area.innerHTML='';
  if(!currentUser) return;
  if(currentUser.role === 'admin'){
    area.innerHTML = `
      <h3>Welcome, ${currentUser.fullname} (Admin)</h3>
      <div>
        <h4>Post Announcement</h4>
        <input id="annTitle" placeholder="Title" /><br/>
        <textarea id="annMsg" placeholder="Message"></textarea><br/>
        <button id="postAnnBtn">Post</button>
      </div>
      <div>
        <h4>Send SMS / Email</h4>
        <input id="destPhone" placeholder="Phone" />
        <input id="destEmail" placeholder="Email" />
        <input id="emailSub" placeholder="Email Subject" />
        <textarea id="emailMsg" placeholder="Message"></textarea>
        <button id="sendSmsBtn">Send SMS</button>
        <button id="sendEmailBtn">Send Email</button>
      </div>
      <div>
        <h4>Students</h4>
        <button id="newStudentBtn">Add Student</button>
        <div id="studentsList"></div>
      </div>
    `;

    document.getElementById('postAnnBtn').addEventListener('click', async ()=>{
      const title = document.getElementById('annTitle').value;
      const message = document.getElementById('annMsg').value;
      await api.postAnnouncement(title,message,currentUser.id);
      alert('Posted');
      loadAnnouncements();
    });

    document.getElementById('sendSmsBtn').addEventListener('click', async ()=>{
      const phone = document.getElementById('destPhone').value;
      const message = document.getElementById('emailMsg').value;
      await api.sendSms(phone,message);
      alert('SMS simulated');
    });
    document.getElementById('sendEmailBtn').addEventListener('click', async ()=>{
      const email = document.getElementById('destEmail').value;
      const subject = document.getElementById('emailSub').value;
      const message = document.getElementById('emailMsg').value;
      await api.sendEmail(email,subject,message);
      alert('Email simulated');
    });

    document.getElementById('newStudentBtn').addEventListener('click', async ()=>{
      const sn = prompt('Student number');
      if(!sn) return;
      const firstname = prompt('First name');
      const lastname = prompt('Last name');
      const cls = prompt('Class');
      const phone = prompt('Parent phone');
      const email = prompt('Parent email');
      await fetch('/api/students',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({student_number:sn,firstname,lastname,class:cls,parent_phone:phone,parent_email:email})});
      alert('Student added');
      loadStudents();
    });

    async function loadStudents(){
      const students = await api.getStudents();
      const list = document.getElementById('studentsList');
      list.innerHTML = '';
      students.forEach(s=>{ const d = document.createElement('div'); d.innerText = `${s.student_number} - ${s.firstname} ${s.lastname} (${s.class})`; list.appendChild(d); });
    }

    loadStudents();

  } else if(currentUser.role === 'teacher'){
    area.innerHTML = `
      <h3>Welcome, ${currentUser.fullname} (Teacher)</h3>
      <div>
        <h4>Enter Marks</h4>
        <input id="t_student_number" placeholder="Student number" />
        <select id="t_subject"></select>
        <input id="t_term" placeholder="Term (e.g. Term 1)" />
        <input id="t_year" placeholder="Year" value="2025" />
        <input id="t_mark" placeholder="Mark" />
        <button id="enterMarkBtn">Enter Mark</button>
      </div>
      <div id="teacherMsg"></div>
    `;
    const subjects = await api.getSubjects();
    const sel = document.getElementById('t_subject');
    subjects.forEach(s=>{ const o = document.createElement('option'); o.value = s.id; o.text = s.name; sel.appendChild(o); });

    document.getElementById('enterMarkBtn').addEventListener('click', async ()=>{
      const sn = document.getElementById('t_student_number').value.trim();
      const subj = document.getElementById('t_subject').value;
      const term = document.getElementById('t_term').value;
      const year = parseInt(document.getElementById('t_year').value,10);
      const mark = parseFloat(document.getElementById('t_mark').value);
      if(!sn) return alert('Student number required');
      const studentRes = await api.searchStudent(sn);
      if(studentRes.error) return alert('Student not found');
      const payload = { student_id: studentRes.student.id, subject_id: subj, term, year, mark, entered_by: currentUser.id };
      await api.postMarks(payload);
      alert('Mark entered');
    });
  }
}


// initial

