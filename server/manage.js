// Management features: projects, people, departments, plans, passwords, schedule, feedback.
const fs=require('fs'),path=require('path'),express=require('express');

const TEMPLATE=(title,steps)=>({name:title,title:'',guide:steps.map((s,i)=>`${i+1}. ${s}`).join('\n')});
const DEFAULT_LISTS={
  ranks:['Intern','Junior','Associate','Senior','Team lead','Manager','Director'],
  roles:['Coding','Research','Design','Testing','Documentation','Paperwork','Marketing','Articles','Project management','Support'],
  worktypes:['Full time','Part time','Contract','Intern'],
  jobTypes:[
    TEMPLATE('Programming',['Read the brief and ask anything unclear before you start.','Build it in small steps and test each one.','Upload the code or a repository link.','Say how to run it and what is not finished.']),
    TEMPLATE('Research',['State the question you are answering.','Compare the options and note your sources.','Upload a short recommendation.']),
    TEMPLATE('Article writing',['Agree the topic and audience.','Draft a headline, introduction and sections.','Check facts and link sources.','Upload the article with a cover image.']),
    TEMPLATE('Marketing',['Name the audience and the goal.','Draft posts with images and captions.','Give the posting dates and channels.','Report reach and responses.']),
    TEMPLATE('Design',['Review the brand and the brief.','Share two directions.','Upload source and exported files.']),
    TEMPLATE('Testing',['Create an account and sign in.','Try each main screen on phone and desktop.','Report steps, what happened and screenshots.']),
    TEMPLATE('Documentation',['Say who will read it.','Write setup and usage steps.','Upload the document.']),
    TEMPLATE('Paperwork',['List the documents needed and who signs them.','Prepare them and check names, dates and amounts.','Upload signed copies.']),
    TEMPLATE('Support or IT',['Record the problem and who has it.','Fix it and note what you changed.','Confirm with the person that it works.']),
    {name:'Other',title:'',guide:''}
  ]
};
const DEFAULT_DEPTS=[['Software','#2f6fe4'],['IT and networking','#0891b2'],['Telecoms','#7c3aed'],['Robotics and IoT','#ea580c'],['Design','#db2777'],['Marketing','#16a34a'],['Testing','#ca8a04'],['Management','#475569']];
const PROJECT_STATUS=['planning','active','live','on hold','done','archived'];
const TESTS={
  code:['Build a small web page','1. Build a page with a form (name, email, message).\n2. Validate every field and show a clear success message.\n3. Make it work on a phone.\n4. Upload the code (zip) or a repository link, with notes on how to run it.'],
  marketing:['One week campaign','1. Pick one Yobby product.\n2. Name the audience and the goal.\n3. Write five posts with captions and suggested images.\n4. Upload the plan with posting dates.'],
  design:['Design a promo card','1. Design one social post and one phone screen for a Yobby product.\n2. Explain your colour and type choices.\n3. Upload PNG exports and the source file or link.'],
  testing:['Test the Yobby website','1. Try yobbytech.com on phone and desktop.\n2. Report at least five issues or suggestions with steps and screenshots.\n3. Upload the report.'],
  writing:['Write a short article','1. Write 500 words on a technology topic you know.\n2. Include a headline, introduction and sources.\n3. Upload the document.'],
  it:['Troubleshooting plan','1. A client says the office internet is very slow.\n2. Write the checks you would do, in order, and why.\n3. Say how you would confirm it is fixed.'],
  general:['Introduce your approach','1. Pick a task you have done before.\n2. Describe how you planned it, did it and checked it.\n3. Upload the write-up with any samples.']
};
const testFor=skills=>{const s=String(skills||'').toLowerCase();
  return TESTS[/coding|react|node|python|mobile|iot|robot/.test(s)?'code':/market|social/.test(s)?'marketing':/graphic|video|design/.test(s)?'design':/test/.test(s)?'testing':/writ/.test(s)?'writing':/network|telecom|it support/.test(s)?'it':'general']};

function setup(db){
  db.exec(`CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY,name TEXT UNIQUE,summary TEXT DEFAULT '',kind TEXT DEFAULT '',status TEXT DEFAULT 'active',priority TEXT DEFAULT 'normal',lead_uid INTEGER,dept TEXT DEFAULT '',start TEXT DEFAULT '',due TEXT DEFAULT '',links TEXT DEFAULT '',image TEXT DEFAULT '',content_id TEXT DEFAULT '',outcome TEXT DEFAULT '',created TEXT DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS project_members(project_id INTEGER,uid INTEGER,role TEXT DEFAULT '',task TEXT DEFAULT '',PRIMARY KEY(project_id,uid,role));
  CREATE TABLE IF NOT EXISTS project_notes(id INTEGER PRIMARY KEY,project_id INTEGER,uid INTEGER,body TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS departments(name TEXT PRIMARY KEY,about TEXT DEFAULT '',color TEXT DEFAULT '#2f6fe4');
  CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY,dept TEXT,title TEXT,owner INTEGER,due TEXT DEFAULT '',status TEXT DEFAULT 'planned',note TEXT DEFAULT '');
  CREATE TABLE IF NOT EXISTS job_log(id INTEGER PRIMARY KEY,job INTEGER,uid INTEGER,what TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS signatures(id INTEGER PRIMARY KEY,uid INTEGER,version INTEGER,signature TEXT,ip TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS lists(name TEXT PRIMARY KEY,value TEXT);`);
  for(const c of ["users ADD COLUMN rank TEXT DEFAULT ''",'users ADD COLUMN reset TEXT','users ADD COLUMN reset_expires INTEGER',
    "jobs ADD COLUMN expires TEXT DEFAULT ''","jobs ADD COLUMN priority TEXT DEFAULT 'normal'",'jobs ADD COLUMN paid_at TEXT',
    "events ADD COLUMN grp TEXT DEFAULT ''","events ADD COLUMN project TEXT DEFAULT ''","events ADD COLUMN notes TEXT DEFAULT ''",
    "posts ADD COLUMN status TEXT DEFAULT 'new'","reviews ADD COLUMN company TEXT DEFAULT ''",'reviews ADD COLUMN at TEXT'])
    try{db.exec('ALTER TABLE '+c)}catch{}
  const ins=db.prepare('INSERT OR IGNORE INTO departments(name,color) VALUES(?,?)');
  if(!db.prepare("SELECT 1 FROM lists WHERE name='_depts'").get()){DEFAULT_DEPTS.forEach(d=>ins.run(...d));db.prepare("INSERT INTO lists VALUES('_depts','1')").run()}
  for(const u of db.prepare("SELECT DISTINCT dept FROM users WHERE dept!=''").all())ins.run(u.dept,'#2f6fe4');
}

// Runs once: the public website's products and any project names already on jobs become real projects.
function importProjects({q,run,one}){
  if(!one("SELECT 1 FROM lists WHERE name='_projects'")){
    for(const c of q("SELECT * FROM content WHERE kind='project'")){const p=JSON.parse(c.data);
      run('INSERT OR IGNORE INTO projects(name,summary,kind,status,links,image,content_id) VALUES(?,?,?,?,?,?,?)',p.name||c.id,p.tagline||p.description||'',p.category||'',p.status==='live'?'live':'active',p.url||'',p.image||'',c.id)}
    run("INSERT INTO lists VALUES('_projects','1')")}
  run("INSERT OR IGNORE INTO projects(name) SELECT DISTINCT project FROM jobs WHERE project IS NOT NULL AND project!=''");
}

const listsOf=({one})=>Object.fromEntries(Object.entries(DEFAULT_LISTS).map(([k,v])=>{const x=one('SELECT value FROM lists WHERE name=?',k);return[k,x?JSON.parse(x.value):v]}));

// Passwords reset by email link: no sign-in needed.
function publicRoutes(app,ctx){
  const{run,one,fail,mail,hash,sha,rand,limit,PORTAL_URL,emailOn}=ctx;
  app.post('/api/forgot',limit,async(r,s)=>{
    const u=one("SELECT * FROM users WHERE email=? AND role IN ('admin','worker','client') AND pass IS NOT NULL",String(r.body?.email||'').trim().toLowerCase());
    s.json({ok:1,email:emailOn});
    if(!u)return;const t=rand();run('UPDATE users SET reset=?,reset_expires=? WHERE id=?',sha(t),Date.now()+36e5,u.id);
    await mail(u.email,'Reset your Yobby password',`Hi ${u.name}, set a new password within 1 hour: ${PORTAL_URL}#reset=${t}\nIf you did not ask for this, ignore this message.`)});
  app.post('/api/reset',limit,(r,s)=>{const{token,password}=r.body||{};
    const u=one("SELECT id FROM users WHERE reset=? AND reset_expires>? AND role IN ('admin','worker','client')",sha(String(token)),Date.now());
    if(!u)return fail(s,'This link is invalid or has expired');if(String(password||'').length<8)return fail(s,'Use 8 or more characters');
    run('UPDATE users SET pass=?,reset=NULL,reset_expires=NULL WHERE id=?',hash(String(password)),u.id);run('DELETE FROM sessions WHERE uid=?',u.id);s.json(ctx.session(u.id))});
}

function routes(app,ctx){
  const{q,run,one,fail,admin,mail,hash,check,sha,rand,PORTAL_URL,saveImage}=ctx;
  const S=(v,n=500)=>String(v??'').trim().slice(0,n);
  const day=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v:'';
  const links=v=>S(v,2000).split(/\s+/).filter(Boolean);
  const badLink=v=>links(v).some(l=>!/^https?:\/\//.test(l));
  const isAdmin=u=>u.role==='admin';
  const leadOf=(u,dept)=>isAdmin(u)||!!(u.lead&&u.dept&&u.dept===dept);

  // Passwords
  app.post('/api/password',(r,s)=>{const{current,password}=r.body||{};
    if(!check(String(current),r.u.pass))return fail(s,'Your current password is wrong');
    if(String(password||'').length<8)return fail(s,'Use 8 or more characters');
    run('UPDATE users SET pass=? WHERE id=?',hash(String(password)),r.u.id);
    run('DELETE FROM sessions WHERE uid=? AND token!=?',r.u.id,sha((r.headers.authorization||'').slice(7)));s.json({ok:1})});
  app.post('/api/reset-link',admin,async(r,s)=>{const u=one("SELECT * FROM users WHERE id=? AND role IN ('worker','client')",r.body.id);
    if(!u)return fail(s,'Only active staff and clients can be sent a reset link');
    const t=rand(),link=PORTAL_URL+'#reset='+t;run('UPDATE users SET reset=?,reset_expires=? WHERE id=?',sha(t),Date.now()+1728e5,u.id);
    s.json({link,emailed:await mail(u.email,'Set a new Yobby password',`Hi ${u.name}, set a new password within 48 hours: ${link}`)})});

  // Own profile
  app.post('/api/me/profile',(r,s)=>{const b=r.body;
    if('address' in b)run('UPDATE users SET address=? WHERE id=?',S(b.address,200),r.u.id);
    if('skills' in b)run('UPDATE users SET skills=? WHERE id=?',S([].concat(b.skills).join(', ')),r.u.id);
    if('public' in b&&!r.u.lead)run('UPDATE users SET public=? WHERE id=?',b.public?1:0,r.u.id);s.json({ok:1})});
  app.post('/api/me/photo',express.raw({type:'application/octet-stream',limit:'8mb'}),(r,s)=>{const url=saveImage(r.body,r.query.name);
    if(!url)return fail(s,'Upload a PNG, JPG or WebP image');run('UPDATE users SET photo=? WHERE id=?',url,r.u.id);s.json({url})});

  // People (admin)
  app.post('/api/person/save',admin,(r,s)=>{const b=r.body,u=one("SELECT * FROM users WHERE id=?",b.id);
    if(!u||isAdmin(u)&&u.id!==r.u.id)return fail(s,'No such person');
    if('email' in b){const email=S(b.email,200).toLowerCase();if(!/^\S+@\S+\.\S+$/.test(email))return fail(s,'Enter a valid email');
      if(one('SELECT 1 FROM users WHERE email=? AND id!=?',email,u.id))return fail(s,'Another person already uses that email');run('UPDATE users SET email=? WHERE id=?',email,u.id)}
    if('name' in b&&!S(b.name))return fail(s,'A name is required');
    for(const k of ['name','title','rank','skills','worktype','photo','dept'])if(k in b)run(`UPDATE users SET ${k}=? WHERE id=?`,S([].concat(b[k]).join(', ')),u.id);
    for(const k of ['public','lead','hr'])if(k in b)run(`UPDATE users SET ${k}=? WHERE id=?`,b[k]?1:0,u.id);
    // A new lead appears on the public team page unless the admin turns it off.
    if(b.lead&&!u.lead&&!('public' in b&&!b.public))run('UPDATE users SET public=1 WHERE id=?',u.id);
    s.json({ok:1})});
  app.post('/api/person/delete',admin,(r,s)=>{const u=one("SELECT * FROM users WHERE id=? AND role!='admin'",r.body.id);if(!u)return fail(s,'No such person');
    if(one("SELECT 1 FROM jobs WHERE uid=? AND (paid=1 OR status='paying')",u.id))return fail(s,'They have payment records. Deactivate instead, so the records stay.');
    if(one("SELECT 1 FROM jobs WHERE uid=? AND test=0 AND status!='failed'",u.id))return fail(s,'Move or delete their jobs first, then delete them');
    run('DELETE FROM posts WHERE job IN (SELECT id FROM jobs WHERE uid=?)',u.id);
    for(const t of ['jobs','sessions','passkeys','push','events','project_members','client_projects','messages','reviews','signatures','app_files'])run(`DELETE FROM ${t} WHERE uid=?`,u.id);
    run('UPDATE projects SET lead_uid=NULL WHERE lead_uid=?',u.id);run('DELETE FROM users WHERE id=?',u.id);s.json({ok:1})});
  const autoTest=(u,days=3)=>{if(one("SELECT 1 FROM jobs WHERE uid=? AND test=1 AND status IN ('assigned','received','started','submitted')",u.id))return null;
    const[title,details]=testFor(u.skills),today=new Date(Date.now()+108e5).toISOString().slice(0,10),due=new Date(Date.now()+108e5+days*864e5).toISOString().slice(0,10);
    const made=run('INSERT INTO jobs(uid,project,title,details,start,due,pay,assigned_at,test,posted) VALUES(?,?,?,?,?,?,0,?,1,?)',u.id,'','Entry test: '+title,details,today,due,Date.now(),today);
    run('UPDATE users SET retry=0,testing=1 WHERE id=?',u.id);return{id:Number(made.lastInsertRowid),title,due}};
  app.post('/api/test/assign',admin,async(r,s)=>{const u=one("SELECT * FROM users WHERE id=? AND role='worker'",r.body.uid);
    if(!u)return fail(s,'Invite them first, then give the test');
    if(u.testing&&u.fails&&!u.retry)return fail(s,'They have not asked for a second attempt yet');
    const t=autoTest(u);if(!t)return fail(s,'They already have a test in progress');s.json({ok:1,...t});
    await mail(u.email,'Your Yobby entry test',`${t.title}, due ${t.due}. Sign in at ${PORTAL_URL}`)});
  ctx.autoTest=autoTest;

  // Projects
  const canRun=(u,p)=>isAdmin(u)||p.lead_uid===u.id;
  const involved=(u,p)=>canRun(u,p)||!!one('SELECT 1 FROM project_members WHERE project_id=? AND uid=?',p.id,u.id)||!!one('SELECT 1 FROM jobs WHERE uid=? AND project=? AND test=0',u.id,p.name)||!!(u.lead&&u.dept&&u.dept===p.dept);
  app.post('/api/project/save',async(r,s)=>{const b=r.body,old=b.id?one('SELECT * FROM projects WHERE id=?',b.id):null;
    if(b.id&&!old)return fail(s,'No such project');
    if(old?!canRun(r.u,old):!isAdmin(r.u))return fail(s,'Only an admin or the project lead can do this',403);
    const p={...old,...b},name=S(p.name,120);if(!name)return fail(s,'Name the project');
    if(one('SELECT 1 FROM projects WHERE name=? COLLATE NOCASE AND id!=?',name,old?.id??0))return fail(s,'A project with that name already exists');
    if(badLink(p.links))return fail(s,'Links start with http:// or https://');
    const status=PROJECT_STATUS.includes(p.status)?p.status:'active';
    const vals=[name,S(p.summary,4000),S(p.kind,80),status,S(p.priority,20)||'normal',+p.lead_uid||null,S(p.dept,80),day(p.start),day(p.due),links(p.links).join('\n'),S(p.image,300),S(p.outcome,4000)];
    let id=old?.id;
    if(old){run('UPDATE projects SET name=?,summary=?,kind=?,status=?,priority=?,lead_uid=?,dept=?,start=?,due=?,links=?,image=?,outcome=? WHERE id=?',...vals,id);
      if(name!==old.name)for(const t of ['jobs','docs','client_projects','events'])run(`UPDATE OR IGNORE ${t} SET project=? WHERE project=?`,name,old.name)}
    else id=Number(run('INSERT INTO projects(name,summary,kind,status,priority,lead_uid,dept,start,due,links,image,outcome) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',...vals).lastInsertRowid);
    const added=[];
    if(Array.isArray(b.members)){const before=new Set(q('SELECT uid FROM project_members WHERE project_id=?',id).map(x=>x.uid));
      run('DELETE FROM project_members WHERE project_id=?',id);
      for(const m of b.members){if(!one("SELECT 1 FROM users WHERE id=? AND role IN ('worker','admin')",+m.uid))continue;
        run('INSERT OR REPLACE INTO project_members VALUES(?,?,?,?)',id,+m.uid,S(m.role,60),S(m.task,500));if(!before.has(+m.uid))added.push({uid:+m.uid,role:S(m.role,60),task:S(m.task,500)})}}
    s.json({ok:1,id});
    for(const m of added){const u=one('SELECT email FROM users WHERE id=?',m.uid);await mail(u.email,'You were added to '+name,`${m.role}${m.task?': '+m.task:''}\n${PORTAL_URL}`)}});
  app.post('/api/project/delete',admin,(r,s)=>{const p=one('SELECT * FROM projects WHERE id=?',r.body.id);if(!p)return fail(s,'No such project');
    for(const d of q('SELECT file FROM docs WHERE project=?',p.name))ctx.removeUpload(d.file);
    if(r.body.deleteJobs){const gone="SELECT id FROM jobs WHERE project=? AND paid=0 AND status!='paying'";
      run(`DELETE FROM posts WHERE job IN (${gone})`,p.name);run("DELETE FROM jobs WHERE project=? AND paid=0 AND status!='paying'",p.name)}
    run("UPDATE jobs SET project='' WHERE project=?",p.name);run("UPDATE events SET project='' WHERE project=?",p.name);
    for(const t of ['docs','client_projects'])run(`DELETE FROM ${t} WHERE project=?`,p.name);
    for(const t of ['project_members','project_notes','hits','checks','metrics'])run(`DELETE FROM ${t} WHERE project_id=?`,p.id);
    if(p.content_id&&r.body.hideOnSite){const c=one("SELECT data FROM content WHERE kind='project' AND id=?",p.content_id);
      if(c)run("UPDATE content SET data=? WHERE kind='project' AND id=?",JSON.stringify({...JSON.parse(c.data),hidden:true}),p.content_id)}
    run('DELETE FROM projects WHERE id=?',p.id);s.json({ok:1})});
  app.post('/api/project/note',(r,s)=>{const p=one('SELECT * FROM projects WHERE id=?',r.body.id),body=S(r.body.body,4000);
    if(!p||!body)return fail(s,'Write something first');if(!involved(r.u,p))return fail(s,'Only people on this project can post updates',403);
    const to=Number(r.body.to)||null,them=to&&one('SELECT * FROM users WHERE id=?',to);
    if(to&&!(them&&involved(them,p)))return fail(s,'That person is not on this project');
    run('INSERT INTO project_notes(project_id,uid,body,to_uid) VALUES(?,?,?,?)',p.id,r.u.id,body,to);s.json({ok:1});
    if(them)ctx.mail(them.email,'A message for you on '+p.name,`${body}\n${ctx.PORTAL_URL}`)});
  app.post('/api/project/note/delete',(r,s)=>{const n=one('SELECT * FROM project_notes WHERE id=?',r.body.id);
    if(!n||!isAdmin(r.u)&&n.uid!==r.u.id)return fail(s,'Not allowed',403);run('DELETE FROM project_notes WHERE id=?',n.id);s.json({ok:1})});
  app.post('/api/doc/delete',admin,(r,s)=>{const d=one('SELECT * FROM docs WHERE id=?',r.body.id);if(!d)return fail(s,'No such file');
    ctx.removeUpload(d.file);run('DELETE FROM docs WHERE id=?',d.id);s.json({ok:1})});

  // Departments and plans
  app.post('/api/department/save',admin,(r,s)=>{const{old,about,color}=r.body,name=S(r.body.name,80);if(!name)return fail(s,'Name the department');
    if(name!==old&&one('SELECT 1 FROM departments WHERE name=? COLLATE NOCASE',name))return fail(s,'That department already exists');
    const c=/^#[0-9a-f]{6}$/i.test(color)?color:'#2f6fe4';
    if(old){run('UPDATE departments SET name=?,about=?,color=? WHERE name=?',name,S(about,600),c,old);for(const t of ['users','plans','projects'])run(`UPDATE ${t} SET dept=? WHERE dept=?`,name,old)}
    else run('INSERT INTO departments VALUES(?,?,?)',name,S(about,600),c);s.json({ok:1})});
  app.post('/api/department/delete',admin,(r,s)=>{const name=r.body.name;if(!run('DELETE FROM departments WHERE name=?',name).changes)return fail(s,'No such department');
    run("UPDATE users SET dept='',lead=0 WHERE dept=?",name);run("UPDATE projects SET dept='' WHERE dept=?",name);run('DELETE FROM plans WHERE dept=?',name);s.json({ok:1})});
  app.post('/api/plan/save',(r,s)=>{const b=r.body,old=b.id?one('SELECT * FROM plans WHERE id=?',b.id):null;
    const p={...old,...b},dept=S(old?old.dept:p.dept,80),title=S(p.title,200);
    // The person a task belongs to may move its status.
    const ownerOnly=old&&old.owner===r.u.id&&!leadOf(r.u,old.dept);
    if(!ownerOnly&&!leadOf(r.u,dept))return fail(s,'Only the department lead or an admin can plan',403);
    const status=['planned','doing','blocked','done'].includes(p.status)?p.status:'planned';
    if(ownerOnly){run('UPDATE plans SET status=? WHERE id=?',status,old.id);return s.json({ok:1})}
    if(!title||!dept)return fail(s,'Give the plan item a title');
    if(old)run('UPDATE plans SET title=?,owner=?,due=?,status=?,note=? WHERE id=?',title,+p.owner||null,day(p.due),status,S(p.note,2000),old.id);
    else run('INSERT INTO plans(dept,title,owner,due,status,note) VALUES(?,?,?,?,?,?)',dept,title,+p.owner||null,day(p.due),status,S(p.note,2000));s.json({ok:1})});
  app.post('/api/plan/delete',(r,s)=>{const p=one('SELECT * FROM plans WHERE id=?',r.body.id);if(!p||!leadOf(r.u,p.dept))return fail(s,'Not allowed',403);
    run('DELETE FROM plans WHERE id=?',p.id);s.json({ok:1})});

  // Lists the admin can extend
  app.post('/api/lists',admin,(r,s)=>{const{name,value}=r.body;if(!DEFAULT_LISTS[name]||!Array.isArray(value))return fail(s,'Unknown list');
    const clean=name==='jobTypes'?value.filter(x=>S(x.name)).map(x=>({name:S(x.name,60),title:S(x.title,120),guide:S(x.guide,4000)})):[...new Set(value.map(x=>S(x,60)).filter(Boolean))];
    if(!clean.length)return fail(s,'Keep at least one entry');run('INSERT OR REPLACE INTO lists VALUES(?,?)',name,JSON.stringify(clean));s.json({ok:1})});

  // Schedule edits
  app.post('/api/events/update',admin,(r,s)=>{const{id,title,start,end,url='',notes='',project='',series}=r.body,e=one('SELECT * FROM events WHERE id=?',id);
    if(!e||!start||!end||end<=start)return fail(s,'End must be after start');if(url&&!/^https:\/\//.test(url))return fail(s,'Meeting links must start with https://');
    // "series" changes the words on every copy; times change only on the one being edited.
    if(series&&e.grp)run('UPDATE events SET title=?,url=?,notes=?,project=? WHERE grp=?',S(title,120)||e.kind,url,S(notes,1000),S(project,120),e.grp);
    run('UPDATE events SET title=?,start=?,end=?,url=?,notes=?,project=? WHERE id=?',S(title,120)||e.kind,start,end,url,S(notes,1000),S(project,120),id);s.json({ok:1})});

  // Reports, feedback, enquiries, applications, board
  app.post('/api/report/status',async(r,s)=>{const p=one('SELECT * FROM posts WHERE id=? AND job IS NULL',r.body.id);
    if(!p)return fail(s,'No such report');if(!isAdmin(r.u))return fail(s,'Admins only',403);
    run('UPDATE posts SET status=? WHERE id=?',r.body.status==='reviewed'?'reviewed':'new',p.id);s.json({ok:1})});
  app.post('/api/post/delete',admin,(r,s)=>{const p=one('SELECT * FROM posts WHERE id=?',r.body.id);if(!p)return fail(s,'Nothing to delete');
    if(!one('SELECT 1 FROM posts WHERE file=? AND id!=?',p.file,p.id))ctx.removeUpload(p.file);run('DELETE FROM posts WHERE id=?',p.id);s.json({ok:1})});
  app.post('/api/review/save',admin,(r,s)=>{const{uid,body,name}=r.body,stars=Math.round(+r.body.stars);if(!S(body)||!(stars>=1&&stars<=5))return fail(s,'A rating and text are required');
    run('UPDATE reviews SET body=?,stars=?,name=?,company=? WHERE uid=?',S(body,600),stars,S(name,80)||null,S(r.body.company,80),uid);s.json({ok:1})});
  app.post('/api/review/delete',admin,(r,s)=>{run('DELETE FROM reviews WHERE uid=?',r.body.uid);s.json({ok:1})});
  app.post('/api/enquiry/delete',admin,(r,s)=>{run('DELETE FROM enquiries WHERE id=?',r.body.id);s.json({ok:1})});
  app.post('/api/application/delete',admin,(r,s)=>{if(!run("DELETE FROM users WHERE id=? AND role IN ('applicant','rejected')",r.body.id).changes)return fail(s,'No such application');run('DELETE FROM app_files WHERE uid=?',r.body.id);s.json({ok:1})});
  app.post('/api/board/delete',admin,(r,s)=>{run('DELETE FROM board WHERE id=? OR parent=?',r.body.id,r.body.id);s.json({ok:1})});
}

module.exports={setup,importProjects,listsOf,publicRoutes,routes,DEFAULT_LISTS,testFor};
