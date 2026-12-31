const express=require('express'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const {DatabaseSync}=require('node:sqlite');
const {ADMIN_EMAIL='admin@yobbytech.com',ADMIN_PASSWORD='Admin@2027',PORTAL_URL='https://yobbytech.com/portal',RESEND_API_KEY,MAIL_FROM}=process.env;
fs.mkdirSync('uploads',{recursive:true});
const db=new DatabaseSync('./data/yobby.db');
db.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE,role TEXT DEFAULT 'applicant',title TEXT DEFAULT '',skills TEXT DEFAULT '',payinfo TEXT DEFAULT '',note TEXT DEFAULT '',pass TEXT,invite TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY,uid INTEGER,project TEXT,title TEXT,details TEXT,start TEXT,due TEXT,pay INTEGER,status TEXT DEFAULT 'assigned',submitted TEXT,score INTEGER,paid INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY,uid INTEGER,job INTEGER,kind TEXT,body TEXT,file TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP);`);
db.exec('CREATE TABLE IF NOT EXISTS content(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id))');
try{db.exec('ALTER TABLE jobs ADD COLUMN ref TEXT');db.exec('ALTER TABLE jobs ADD COLUMN payment TEXT')}catch{}
try{db.exec('ALTER TABLE jobs ADD COLUMN assigned_at INTEGER')}catch{}
db.exec('CREATE TABLE IF NOT EXISTS sent(job INTEGER,kind TEXT,day TEXT,PRIMARY KEY(job,kind,day))');
db.exec('CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,kind TEXT,uid INTEGER,title TEXT,start TEXT,end TEXT)');
db.exec('CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY,project TEXT,title TEXT,url TEXT,file TEXT)');
const W=require('@simplewebauthn/server');
db.exec('CREATE TABLE IF NOT EXISTS passkeys(id TEXT PRIMARY KEY,uid INTEGER,key BLOB,counter INTEGER)');
const rpID=new URL(PORTAL_URL).hostname,origin=new URL(PORTAL_URL).origin,challenges=new Map();
db.exec('CREATE TABLE IF NOT EXISTS agreement(id INTEGER PRIMARY KEY,body TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP)');
for(const c of ['users ADD COLUMN agreed INTEGER','users ADD COLUMN agreed_at TEXT','events ADD COLUMN url TEXT'])try{db.exec('ALTER TABLE '+c)}catch{}
db.exec(`CREATE TABLE IF NOT EXISTS board(id INTEGER PRIMARY KEY,kind TEXT,uid INTEGER,parent INTEGER,body TEXT,status TEXT DEFAULT 'open',points INTEGER);
CREATE TABLE IF NOT EXISTS push(endpoint TEXT PRIMARY KEY,uid INTEGER,sub TEXT);
CREATE TABLE IF NOT EXISTS social(name TEXT PRIMARY KEY,url TEXT);`);
const webpush=require('web-push'),{VAPID_PUBLIC,VAPID_PRIVATE}=process.env;
if(VAPID_PUBLIC&&VAPID_PRIVATE)webpush.setVapidDetails('mailto:'+(ADMIN_EMAIL||'admin@yobbytech.com'),VAPID_PUBLIC,VAPID_PRIVATE);
async function push(email,title,body){if(!VAPID_PUBLIC||!VAPID_PRIVATE)return false;let ok=false;
  for(const p of q('SELECT p.* FROM push p JOIN users u ON u.id=p.uid WHERE u.email=?',email))try{await webpush.sendNotification(JSON.parse(p.sub),JSON.stringify({title,body}),{timeout:10000});ok=true}catch(e){if(e.statusCode===404||e.statusCode===410)run('DELETE FROM push WHERE endpoint=?',p.endpoint)}
  return ok}
for(const c of ["users ADD COLUMN address TEXT DEFAULT ''",'users ADD COLUMN testing INTEGER DEFAULT 0','users ADD COLUMN fails INTEGER DEFAULT 0','users ADD COLUMN retry INTEGER DEFAULT 0','jobs ADD COLUMN test INTEGER DEFAULT 0'])try{db.exec('ALTER TABLE '+c)}catch{}
db.exec('CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY,value INTEGER)');
for(const c of ['jobs ADD COLUMN min_rating INTEGER DEFAULT 0','jobs ADD COLUMN revisions INTEGER DEFAULT 0','jobs ADD COLUMN opened INTEGER DEFAULT 0'])try{db.exec('ALTER TABLE '+c)}catch{}
for(const c of ["users ADD COLUMN dept TEXT DEFAULT ''",'users ADD COLUMN lead INTEGER DEFAULT 0','jobs ADD COLUMN needs_price INTEGER DEFAULT 0'])try{db.exec('ALTER TABLE '+c)}catch{}
db.exec(`CREATE TABLE IF NOT EXISTS enquiries(id INTEGER PRIMARY KEY,name TEXT,email TEXT,message TEXT,done INTEGER DEFAULT 0,at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS client_projects(uid INTEGER,project TEXT,PRIMARY KEY(uid,project));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,uid INTEGER,admin INTEGER,body TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP);`);
try{db.exec('ALTER TABLE docs ADD COLUMN client INTEGER DEFAULT 0')}catch{}
db.exec(`CREATE TABLE IF NOT EXISTS reactions(project TEXT,visitor TEXT,liked INTEGER,stars INTEGER,at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(project,visitor));
CREATE TABLE IF NOT EXISTS reviews(uid INTEGER PRIMARY KEY,stars INTEGER,body TEXT,approved INTEGER DEFAULT 0);`);
for(const c of ["users ADD COLUMN photo TEXT DEFAULT ''",'users ADD COLUMN public INTEGER DEFAULT 0',"users ADD COLUMN worktype TEXT DEFAULT ''",'jobs ADD COLUMN anyone INTEGER DEFAULT 0',"jobs ADD COLUMN type TEXT DEFAULT ''","jobs ADD COLUMN link TEXT DEFAULT ''","jobs ADD COLUMN posted TEXT DEFAULT ''"])try{db.exec('ALTER TABLE '+c)}catch{}
for(const c of ['users ADD COLUMN card TEXT','jobs ADD COLUMN lead_ok INTEGER DEFAULT 0'])try{db.exec('ALTER TABLE '+c)}catch{}
for(const c of ['users ADD COLUMN hr INTEGER DEFAULT 0',"users ADD COLUMN rec TEXT DEFAULT ''","users ADD COLUMN hr_note TEXT DEFAULT ''","reviews ADD COLUMN name TEXT"])try{db.exec('ALTER TABLE '+c)}catch{}
db.exec('CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,uid INTEGER,action TEXT,target TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP)');
const q=(s,...a)=>db.prepare(s).all(...a), run=(s,...a)=>db.prepare(s).run(...a), one=(s,...a)=>q(s,...a)[0];
const sha=s=>crypto.createHash('sha256').update(s).digest('hex'), rand=()=>crypto.randomBytes(24).toString('hex');
const hash=(p,s=rand())=>s+':'+crypto.scryptSync(p,s,64).toString('hex');
const check=(p,h)=>!!h&&crypto.timingSafeEqual(Buffer.from(hash(p,h.split(':')[0])),Buffer.from(h));
if(ADMIN_EMAIL&&ADMIN_PASSWORD) run("INSERT OR IGNORE INTO users(name,email,role,pass) VALUES('Admin',?,'admin',?)",ADMIN_EMAIL.toLowerCase(),hash(ADMIN_PASSWORD));
async function mail(to,subject,text){
  const pushed=await push(to,subject,text);
  if(!RESEND_API_KEY) return pushed;
  try{return (await fetch(process.env.MAIL_URL||'https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:MAIL_FROM,to,subject,text})})).ok||pushed}catch{return pushed}
}
if(!one("SELECT 1 FROM content WHERE kind='_seeded'")){
  for(const{kind,item}of JSON.parse(fs.readFileSync(path.join(__dirname,'seed.json'),'utf8'))){
    const old=one('SELECT data FROM content WHERE kind=? AND id=?',kind,item.id);
    run('INSERT OR REPLACE INTO content VALUES(?,?,?)',kind,item.id,JSON.stringify({...item,...(old&&JSON.parse(old.data))}))}
  run("INSERT INTO content VALUES('_seeded','1','{}')")}
if(!one("SELECT 1 FROM content WHERE kind='_seeded2'")){
  for(const{kind,item}of JSON.parse(fs.readFileSync(path.join(__dirname,'seed2.json'),'utf8')))run('INSERT OR IGNORE INTO content VALUES(?,?,?)',kind,item.id,JSON.stringify(item));
  run("INSERT INTO content VALUES('_seeded2','1','{}')")}
for(const x of JSON.parse(fs.readFileSync(path.join(__dirname,'seed3.json'),'utf8')))run('INSERT OR IGNORE INTO content VALUES(?,?,?)',x.kind,x.item.id,JSON.stringify(x.item));
const app=express();
// A lead looks after workers in their own department (entry tests stay with the admin).
const leads=(u,job)=>!!(u.lead&&u.dept&&one('SELECT 1 FROM jobs j JOIN users w ON w.id=j.uid WHERE j.id=? AND j.test=0 AND w.dept=?',job,u.dept));
const setting=(n,d)=>one('SELECT value FROM settings WHERE name=?',n)?.value??d;
// Open jobs: minimum rating applies, and top performers see them first.
const eligible=(u,j)=>{const rating=one('SELECT avg(score) r FROM jobs WHERE uid=?',u.id).r||0;
  return rating>=j.min_rating&&(rating>=setting('topRating',85)||Date.now()-j.opened>=setting('earlyHours',0)*36e5)&&(!!j.anyone||match(u,j)>0)};
const match=(u,j)=>{const t=` ${j.project} ${j.title} ${j.details} `.toLowerCase();
  return String(u.skills).toLowerCase().split(',').map(x=>x.trim()).filter(x=>x&&new RegExp('(^|[^a-z0-9])'+x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'($|[^a-z0-9])').test(t)).length};
app.set('trust proxy','loopback'); // real client IPs behind a local Nginx
app.use((r, s, n) => {
  const origin = r.headers.origin || '';
  if (
    origin === 'https://yobbytech.com' ||
    origin.endsWith('.yobbytech.com') ||
    origin.startsWith('http://localhost')
  ) {
    s.set('Access-Control-Allow-Origin', origin);
    s.set('Vary', 'Origin');
  }
  s.set({
    'Access-Control-Allow-Headers': 'Authorization,Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
  });
  r.method === 'OPTIONS' ? s.sendStatus(204) : n();
});
app.use(express.json());
const fail=(s,m,c=400)=>s.status(c).json({error:m});
const hits=new Map();
const limit=(r,s,n)=>{const k=r.ip+r.path,h=(hits.get(k)||[]).filter(t=>t>Date.now()-9e5);h.push(Date.now());hits.set(k,h);h.length>10?fail(s,'Too many tries, wait 15 minutes',429):n()};
app.get('/api/content',(r,s)=>s.json(q('SELECT * FROM content').map(c=>({kind:c.kind,item:JSON.parse(c.data)})).sort((a,b)=>(a.item.pos??-1)-(b.item.pos??-1))));
const M=process.env,BASE=M.MPESA_BASE||'https://sandbox.safaricom.co.ke';
app.post('/api/mpesa/:secret/:type',async(r,s)=>{if(!M.MPESA_CALLBACK_SECRET||r.params.secret!==M.MPESA_CALLBACK_SECRET)return s.sendStatus(404);
  const x=r.body?.Result;
  // A timeout is not a failure: leave the job as 'paying' until checked.
  if(x&&r.params.type==='result')run("UPDATE jobs SET status=?,paid=?,payment=? WHERE ref=? AND status='paying'",x.ResultCode==0?'paid':'approved',x.ResultCode==0?1:0,`${x.TransactionID||''} ${x.ResultDesc||''}`,x.OriginatorConversationID);
  s.json({ResultCode:0,ResultDesc:'Accepted'});
  const p=x?.ResultCode==0&&one("SELECT u.email,j.title FROM jobs j JOIN users u ON u.id=j.uid WHERE j.ref=? AND j.status='paid'",x.OriginatorConversationID);
  if(p)await mail(p.email,`Payment sent for "${p.title}"`,`Open the portal: ${PORTAL_URL}`)});
app.get('/api/agreement',(r,s)=>s.json(one('SELECT * FROM agreement ORDER BY id DESC')||{}));
app.get('/api/social',(r,s)=>s.json(q('SELECT * FROM social')));
app.use('/img',express.static('public-img'));
app.post('/api/enquiry',limit,(r,s)=>{const{name,email,message}=r.body||{};if(!name||!email||!message)return fail(s,'Name, email and message required');
  run('INSERT INTO enquiries(name,email,message) VALUES(?,?,?)',String(name).slice(0,100),String(email).slice(0,200),String(message).slice(0,4000));s.json({ok:1});
  for(const a of q("SELECT email FROM users WHERE role='admin'"))mail(a.email,'New enquiry from '+String(name).slice(0,100),String(message).slice(0,500))});
// Visitors stay anonymous: only a salted hash of the IP is kept, to count one vote each.
run("INSERT OR IGNORE INTO settings VALUES('salt',?)",'s'+rand());
const likesOf=p=>one('SELECT coalesce(sum(liked),0) n FROM reactions WHERE project=?',p).n;
app.get('/api/reactions',(r,s)=>s.json(Object.fromEntries(q('SELECT project,sum(liked) likes,avg(nullif(stars,0)) avg FROM reactions GROUP BY project').map(x=>[x.project,x]))));
const votes=new Map();
app.post('/api/react',(r,s)=>{const{id,liked,stars}=r.body||{},now=Date.now(),recent=(votes.get(r.ip)||[]).filter(t=>t>now-6e5);
  if(recent.length>60)return fail(s,'Slow down',429);votes.set(r.ip,[...recent,now]);
  if(!one("SELECT 1 FROM content WHERE kind='project' AND id=?",String(id)))return fail(s,'Unknown product');
  run('INSERT OR REPLACE INTO reactions(project,visitor,liked,stars) VALUES(?,?,?,?)',id,sha(one("SELECT value FROM settings WHERE name='salt'").value+r.ip),liked?1:0,Math.min(5,Math.max(0,Math.round(+stars)||0)));s.json({likes:likesOf(id)})});
app.get('/api/reviews',(r,s)=>s.json(q("SELECT coalesce(v.name,u.name) name,v.stars,v.body FROM reviews v LEFT JOIN users u ON u.id=v.uid WHERE v.approved=1")));
app.get('/api/team',(r,s)=>s.json(q("SELECT id,name,title,dept,lead,photo FROM users WHERE public=1 AND role='worker' ORDER BY lead DESC,name")));
// Public page behind the QR code on a staff card.
app.get('/api/verify/:code',(r,s)=>{const u=one("SELECT * FROM users WHERE card=?",r.params.code),ok=u?.role==='worker';
  const e=v=>String(v||'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  s.set('Cache-Control','no-store').send(`<!doctype html><meta name="viewport" content="width=device-width"><title>Yobby card check</title><body style="font-family:sans-serif;text-align:center;padding:32px;background:#0a1230;color:#fff"><h2>Yobby Technologies Ltd</h2><h1 style="color:${ok?'#4ade80':'#f87171'}">${ok?'Valid staff card':'Card not valid'}</h1>${ok?`${u.photo?`<img src="${e(u.photo.replace(/^https?:\/\/[^/]+/,''))}" alt="" style="width:160px;height:160px;object-fit:cover;border-radius:12px">`:''}<h2>${e(u.name)}</h2><p>${e(u.title)}<br>${e(u.dept)}<br>${e(u.worktype)}<br>Staff ID YT-${String(u.id).padStart(4,'0')}</p>`:''}`)});
app.post('/api/feedback',limit,(r,s)=>{const name=String(r.body?.name||'').trim().slice(0,60),body=String(r.body?.body||'').trim().slice(0,600),stars=Math.round(+r.body?.stars);
  if(!name||!body||!(stars>=1&&stars<=5))return fail(s,'Name, a rating and a few words are required');
  run('INSERT INTO reviews(uid,name,stars,body) VALUES(?,?,?,?)',-(Date.now()*100+Math.floor(Math.random()*100)),name+' (visitor)',stars,body);s.json({ok:1})});
app.post('/api/apply',limit,(r,s)=>{const{name,email,note=''}=r.body||{};if(!name||!email)return fail(s,'Name and email required');
  run('INSERT OR IGNORE INTO users(name,email,note) VALUES(?,?,?)',String(name),String(email).toLowerCase(),String(note));s.json({ok:1})});
const session=u=>{const t=rand();run('INSERT INTO sessions VALUES(?,?,?)',sha(t),u,Date.now()+6048e5);return{token:t}};
app.post('/api/login',limit,(r,s)=>{const u=one('SELECT * FROM users WHERE email=?',String(r.body.email).toLowerCase());
  u&&check(String(r.body.password),u.pass)?s.json(session(u.id)):fail(s,'Wrong email or password',401)});
app.post('/api/accept',limit,(r,s)=>{const{invite,password,agree}=r.body;
  const u=one('SELECT id,role FROM users WHERE invite=? AND expires>?',sha(String(invite)),Date.now());
  if(!u)return fail(s,'Link is invalid or expired');if(!agree||String(password).length<8)return fail(s,'Accept the agreement and use 8+ characters');
  const ag=one('SELECT max(id) id FROM agreement').id;
  if(u.role!=='client'&&ag!==null&&+r.body.version!==ag)return fail(s,'The agreement changed. Reload and read it again');
  run('UPDATE users SET pass=?,invite=NULL,agreed=?,agreed_at=CURRENT_TIMESTAMP WHERE id=?',hash(password),u.role==='client'?null:ag,u.id);s.json(session(u.id))});
app.post('/api/passkey/login-options',async(r,s)=>{const o=await W.generateAuthenticationOptions({rpID,userVerification:'required'});
  for(const[k,t]of challenges)if(t<Date.now())challenges.delete(k);challenges.set(o.challenge,Date.now()+3e5);s.json(o)});
app.post('/api/passkey/login',limit,async(r,s)=>{try{const k=one('SELECT * FROM passkeys WHERE id=?',r.body.id);if(!k)throw 0;
  const v=await W.verifyAuthenticationResponse({response:r.body,expectedOrigin:origin,expectedRPID:rpID,
    expectedChallenge:c=>{const ok=challenges.get(c)>Date.now();challenges.delete(c);return ok},credential:{id:k.id,publicKey:k.key,counter:k.counter}});
  if(!v.verified)throw 0;run('UPDATE passkeys SET counter=? WHERE id=?',v.authenticationInfo.newCounter,k.id);s.json(session(k.uid))}catch{fail(s,'Passkey sign-in failed. Use your password.',401)}});
app.use('/api',(r,s,n)=>{const t=(r.headers.authorization||'').slice(7);
  r.u=one("SELECT u.* FROM users u JOIN sessions x ON x.uid=u.id WHERE x.token=? AND x.expires>? AND u.role IN ('admin','worker','client')",sha(t),Date.now());r.u?n():fail(s,'Sign in',401)});
const progress=p=>one("SELECT count(*) total,sum(status IN ('approved','paying','paid')) done FROM jobs WHERE project=? AND test=0",p);
app.use('/api',(r,s,n)=>{if(r.u.role!=='client')return n();
  if(r.method==='GET'&&r.path==='/data'){const names=q('SELECT project FROM client_projects WHERE uid=?',r.u.id).map(x=>x.project);
    return s.json({client:true,me:{id:r.u.id,name:r.u.name},projects:names.map(name=>({name,...progress(name),docs:q('SELECT id,title,url,file FROM docs WHERE project=? AND client=1',name)})),messages:q('SELECT * FROM messages WHERE uid=? ORDER BY id',r.u.id)})}
  if(r.path==='/client/review'||r.path==='/client/message'||r.path.startsWith('/client/doc/'))return n();
  fail(s,'Not available',403)});
app.post('/api/client/message',(r,s)=>{const a=r.u.role==='admin',uid=a?+r.body.uid:r.u.id,body=String(r.body.body||'').trim().slice(0,4000);
  if(!body||!['admin','client'].includes(r.u.role)||!one("SELECT 1 FROM users WHERE id=? AND role='client'",uid))return fail(s,'Not allowed');
  run('INSERT INTO messages(uid,admin,body) VALUES(?,?,?)',uid,a?1:0,body);s.json({ok:1});
  for(const u of a?q('SELECT email FROM users WHERE id=?',uid):q("SELECT email FROM users WHERE role='admin'"))mail(u.email,'New message on the Yobby portal',PORTAL_URL)});
app.get('/api/client/doc/:id',(r,s)=>{const d=one('SELECT d.* FROM docs d JOIN client_projects c ON c.project=d.project WHERE d.id=? AND d.client=1 AND c.uid=?',r.params.id,r.u.id);
  d?.file?s.download(path.resolve('uploads',d.file)):fail(s,'Not found',404)});
app.post('/api/client/review',(r,s)=>{const stars=Math.round(+r.body.stars),body=String(r.body.body||'').trim().slice(0,600);
  if(r.u.role!=='client'||!(stars>=1&&stars<=5)||!body)return fail(s,'Choose 1 to 5 stars and write a few words');
  run('INSERT OR REPLACE INTO reviews VALUES(?,?,?,0)',r.u.id,stars,body);s.json({ok:1})});
app.use('/api',(r,s,n)=>{const v=one('SELECT max(id) v FROM agreement').v;
  if(r.u.role==='worker'&&v&&r.u.agreed!==v&&!['/data','/agree'].includes(r.path))return fail(s,'Read and accept the work agreement first',403);n()});
app.post('/api/agree',(r,s)=>{const v=one('SELECT max(id) v FROM agreement').v;if(!v||+r.body.version!==v)return fail(s,'The agreement changed. Reload and read it again');
  run('UPDATE users SET agreed=?,agreed_at=CURRENT_TIMESTAMP WHERE id=?',v,r.u.id);s.json({ok:1})});
app.use('/api',(r,s,n)=>{if(r.method==='POST'){const action=r.path,target=String(r.body?.id??r.body?.uid??r.query.job??'').slice(0,60);
  s.on('finish',()=>{if(s.statusCode<400)run('INSERT INTO audit(uid,action,target) VALUES(?,?,?)',r.u.id,action,target)})}n()});
const admin=(r,s,n)=>r.u.role==='admin'?n():fail(s,'Admins only',403);
const safe="hr,rec,hr_note,card,photo,public,worktype,dept,lead,address,testing,fails,retry,agreed,agreed_at,id,name,email,role,title,skills,payinfo,note";
app.get('/api/data',(r,s)=>{run("UPDATE users SET card=lower(hex(randomblob(12))) WHERE card IS NULL AND role='worker'");const a=r.u.role==='admin',w=a?'':' WHERE uid='+r.u.id;
  const users=q(`SELECT ${safe} FROM users${a?'':' WHERE id='+r.u.id}`).map(u=>({...u,...one('SELECT round(avg(score)) rating, sum(CASE WHEN paid THEN pay ELSE 0 END) paid, sum(CASE WHEN status IN (\'approved\',\'paying\') AND NOT paid THEN pay ELSE 0 END) owed FROM jobs WHERE uid=?',u.id)}));
  const projects=q("SELECT project name,count(*) total,sum(status IN ('approved','paying','paid')) done FROM jobs WHERE project!='' GROUP BY project").filter(p=>access(r.u,p.name));
  const mineRow="(SELECT id FROM board WHERE uid="+r.u.id+")";
  const board=q(`SELECT * FROM board${a?'':` WHERE kind='chat' OR uid=${r.u.id} OR (kind='challenge' AND parent IS NULL) OR parent IN ${mineRow} AND kind='ticket'`} ORDER BY id DESC LIMIT 300`);
  const names=Object.fromEntries(q('SELECT id,name FROM users').map(u=>[u.id,u.name]));
  for(const u of users)u.points=one('SELECT sum(points) p FROM board WHERE uid=?',u.id).p||0;
  const open=a||r.u.testing?[]:q('SELECT * FROM jobs WHERE uid IS NULL').map(j=>({...j,match:match(r.u,j)})).filter(j=>eligible(r.u,j)).sort((x,y)=>y.match-x.match);
  let team=null;
  if(r.u.lead&&r.u.dept){const members=q("SELECT id,name,skills,testing FROM users WHERE role='worker' AND dept=?",r.u.dept);
    const jobs=q("SELECT j.id,j.uid,j.project,j.title,j.details,j.due,j.status,j.lead_ok FROM jobs j JOIN users u ON u.id=j.uid WHERE u.dept=? AND j.test=0 ORDER BY due",r.u.dept);
    const posts=q('SELECT p.* FROM posts p JOIN jobs j ON j.id=p.job JOIN users u ON u.id=j.uid WHERE u.dept=? AND j.test=0 ORDER BY p.id DESC LIMIT 200',r.u.dept);team={members,jobs,posts}}
  s.json({audit:a?q('SELECT a.id,a.action,a.target,a.at,u.name FROM audit a LEFT JOIN users u ON u.id=a.uid ORDER BY a.id DESC LIMIT 200'):[],applications:a||r.u.hr?q("SELECT id,name,email,note,title,skills,rec,hr_note FROM users WHERE role='applicant' ORDER BY id DESC"):null,reviews:a?q('SELECT v.uid,v.stars,v.body,v.approved,coalesce(v.name,u.name) name FROM reviews v LEFT JOIN users u ON u.id=v.uid'):[],pay:a?{shortcode:String(setting('shortcode','')),initiator:String(setting('initiator','')),command:setting('command','BusinessPayment')}:null,enquiries:a?q('SELECT * FROM enquiries WHERE done=0 ORDER BY id DESC'):[],messages:a?q('SELECT * FROM messages ORDER BY id'):[],team,settings:{topRating:setting('topRating',85),earlyHours:setting('earlyHours',0)},open,board,names,projects,docs:q('SELECT * FROM docs ORDER BY id DESC').filter(x=>access(r.u,x.project)),events:q(`SELECT * FROM events WHERE end>=?${a?'':' AND (uid IS NULL OR uid='+r.u.id+')'} ORDER BY start`,new Date(Date.now()+108e5).toISOString().slice(0,16)),me:users.find(u=>u.id===r.u.id),users,jobs:q(`SELECT * FROM jobs${w} ORDER BY due`),posts:q(`SELECT * FROM posts${a?'':` WHERE uid=${r.u.id} OR job IN (SELECT id FROM jobs WHERE uid=${r.u.id})`} ORDER BY id DESC LIMIT 200`)})});
app.post('/api/invite',admin,async(r,s)=>{const{id,title='',skills='',test}=r.body,u=one("SELECT * FROM users WHERE id=? AND role!='admin'",id);if(!u)return fail(s,'No such person');
  const t=rand(),link=PORTAL_URL+'#invite='+t;run("UPDATE users SET testing=CASE WHEN ? THEN 1 ELSE testing END,fails=CASE WHEN role='suspended' THEN 0 ELSE fails END,role='worker',title=?,skills=?,invite=?,expires=? WHERE id=?",test?1:0,title,skills,sha(t),Date.now()+1728e5,id);
  s.json({link,emailed:await mail(u.email,'Your Yobby portal invite',`Hi ${u.name}, set your password within 48 hours: ${link}`)})});
app.post('/api/jobs',admin,async(r,s)=>{const{uid,project,title,details,start,due,pay,type='',link='',anyone}=r.body;
  if(link&&!/^https?:\/\//.test(link))return fail(s,'Links start with http:// or https://');
  const extra=id=>run("UPDATE jobs SET type=?,link=?,anyone=?,posted=date('now','+3 hours') WHERE id=?",String(type),String(link),anyone?1:0,id);
  if(!uid){if(!title||!due)return fail(s,'Title and due date required');
    const open=run('INSERT INTO jobs(project,title,details,start,due,pay) VALUES(?,?,?,?,?,?)',project||'',title,details||'',start||due,due,Math.max(0,+pay||0));
    run('UPDATE jobs SET min_rating=?,opened=? WHERE id=?',Math.min(100,Math.max(0,+r.body.minRating||0)),Date.now(),open.lastInsertRowid);
    extra(open.lastInsertRowid);
    const job=one('SELECT * FROM jobs WHERE id=?',open.lastInsertRowid);
    s.json({ok:1,id:Number(open.lastInsertRowid)});for(const w of q("SELECT * FROM users WHERE role='worker' AND testing=0"))if(eligible(w,job))await mail(w.email,'Recommended job: '+title,`It matches your skills. Claim it at ${PORTAL_URL}`);return}
  const u=one("SELECT * FROM users WHERE id=? AND role='worker'",uid);
  if(u?.testing&&u.fails&&!u.retry)return fail(s,'They have not asked for a second attempt yet');
  if(!u||!title||!due)return fail(s,'Worker, title and due date required');
  const made=run('INSERT INTO jobs(uid,project,title,details,start,due,pay,assigned_at) VALUES(?,?,?,?,?,?,?,?)',uid,project||'',title,details||'',start||due,due,u.testing?0:Math.max(0,+pay||0),Date.now());
  extra(made.lastInsertRowid);
  if(u.testing){run('UPDATE jobs SET test=1 WHERE id=?',made.lastInsertRowid);run('UPDATE users SET retry=0 WHERE id=?',uid)}
  await mail(u.email,'New job: '+title,`Due ${due}. Confirm receipt at ${PORTAL_URL}`);s.json({ok:1,id:Number(made.lastInsertRowid)})});
app.post('/api/content',admin,(r,s)=>{const{kind,item={},hidden}=r.body;
  const slug=String(item.id||item.title||item.name||'').trim(),id=item.id?slug:slug.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  if(!['project','article','job','service','member','skill','stack','text'].includes(kind)||!id)return fail(s,'Give it a title or name');
  run('INSERT OR REPLACE INTO content VALUES(?,?,?)',kind,id,JSON.stringify({...item,id,hidden:!!hidden}));
  if(process.env.DEPLOY_HOOK_URL)fetch(process.env.DEPLOY_HOOK_URL,{method:'POST'}).catch(()=>console.error('Deploy hook failed'));s.json({ok:1})});
app.post('/api/me',(r,s)=>{const p=String(r.body.phone||'').replace(/\D/g,'').replace(/^0/,'254');
  if(!/^254[17]\d{8}$/.test(p))return fail(s,'Use a Safaricom number like 07XXXXXXXX');run('UPDATE users SET payinfo=? WHERE id=?',p,r.u.id);s.json({ok:1})});
app.post('/api/pay',admin,async(r,s)=>{
  const{id,uid,month,manual}=r.body;
  const rows=q("SELECT j.*,u.payinfo phone FROM jobs j JOIN users u ON u.id=j.uid WHERE j.status='approved' AND (j.id=? OR (j.uid=? AND substr(coalesce(j.submitted,j.due),1,7)=?))",id??null,uid??null,month??null);
  const j=rows.length?{...rows[0],pay:rows.reduce((n,x)=>n+x.pay,0)}:null;
  if(manual){if(!j)return fail(s,'Nothing to pay');for(const x of rows)run("UPDATE jobs SET status='paid',paid=1,payment='Paid outside the portal' WHERE id=?",x.id);return s.json({ok:1})}
  if(!M.MPESA_KEY||!M.MPESA_CALLBACK_SECRET||!M.PUBLIC_API_URL)return fail(s,'M-Pesa is not configured');
  if(!j||j.status!=='approved'||!j.phone||j.pay<10)return fail(s,'Needs an approved job, a worker phone number and at least KES 10');
  const ref=crypto.randomUUID();
  for(const x of rows)run("UPDATE jobs SET status='paying',ref=?,payment='Sent, awaiting M-Pesa' WHERE id=? AND status='approved'",ref,x.id);
  const undo=m=>{run("UPDATE jobs SET status='approved',payment=? WHERE ref=?",m,ref);fail(s,m,502)};
  let token;try{token=(await (await fetch(BASE+'/oauth/v1/generate?grant_type=client_credentials',{headers:{Authorization:'Basic '+Buffer.from(M.MPESA_KEY+':'+M.MPESA_SECRET).toString('base64')},signal:AbortSignal.timeout(15000)})).json()).access_token}catch{}
  if(!token)return undo('M-Pesa sign-in failed, nothing was sent');
  const cb=`${M.PUBLIC_API_URL}/api/mpesa/${M.MPESA_CALLBACK_SECRET}/`;
  try{const res=await fetch(BASE+'/mpesa/b2c/v3/paymentrequest',{method:'POST',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({OriginatorConversationID:ref,InitiatorName:String(setting('initiator','')||M.MPESA_INITIATOR),SecurityCredential:M.MPESA_CREDENTIAL,CommandID:setting('command','BusinessPayment'),Amount:j.pay,PartyA:String(setting('shortcode','')||M.MPESA_SHORTCODE),PartyB:j.phone,Remarks:'Job '+j.id,QueueTimeOutURL:cb+'timeout',ResultURL:cb+'result',Occassion:'Job '+j.id})});
    const d=await res.json();
    if(d.ResponseCode==='0')return s.json({ok:1});
    if(res.status>=400&&res.status<500)return undo(d.errorMessage||'M-Pesa rejected the request');
  }catch{}
  fail(s,'Outcome unknown. Check the M-Pesa statement before doing anything else.',502)});
app.post('/api/events',async(r,s)=>{const{title='',start,end,url=''}=r.body,weeks=Math.min(12,Math.max(1,+r.body.weeks||1)),a=r.u.role==='admin';
  const kind=a?r.body.kind:'unavailable',uid=a?(+r.body.uid||null):r.u.id;
  if(!['shift','meeting','activity','unavailable'].includes(kind)||!start||!end||end<=start)return fail(s,'Check the type and times (end must be after start)');
  if(kind==='shift'&&!uid)return fail(s,'Choose who works this shift');
  const later=(t,i)=>new Date(Date.parse(t+':00Z')+i*6048e5).toISOString().slice(0,16);
  const dates=[...Array(weeks).keys()].map(i=>[later(start,i),later(end,i)]);
  const clash=kind==='shift'||kind==='unavailable'?dates.map(([x,y])=>one("SELECT kind FROM events WHERE uid=? AND kind IN ('shift','unavailable') AND start<? AND end>?",uid,y,x)).find(Boolean):null;
  if(clash)return fail(s,'Clashes with an existing '+(clash.kind==='shift'?'shift':'unavailable time'));
  if(url&&!/^https:\/\//.test(url))return fail(s,'Meeting links must start with https://');
  for(const[x,y]of dates)run('INSERT INTO events(kind,uid,title,start,end,url) VALUES(?,?,?,?,?,?)',kind,uid,title||kind,x,y,url);s.json({ok:1});
  const to=kind==='unavailable'?q("SELECT email FROM users WHERE role='admin'"):uid?q('SELECT email FROM users WHERE id=?',uid):q("SELECT email FROM users WHERE role='worker'");
  for(const u of to)await mail(u.email,`${kind}: ${title||kind}`,`${start.replace('T',' ')} to ${end.replace('T',' ')} (Nairobi). ${url} ${PORTAL_URL}`)});
app.post('/api/events/delete',async(r,s)=>{const e=one('SELECT * FROM events WHERE id=?',r.body.id);
  if(!e||(r.u.role!=='admin'&&!(e.kind==='unavailable'&&e.uid===r.u.id)))return fail(s,'Not allowed',403);run('DELETE FROM events WHERE id=?',e.id);s.json({ok:1});
  if(e.kind!=='unavailable')for(const u of e.uid?q('SELECT email FROM users WHERE id=?',e.uid):q("SELECT email FROM users WHERE role='worker'"))await mail(u.email,'Cancelled: '+e.title,`${e.start.replace('T',' ')} is cancelled.`)});
const access=(u,p)=>u.role==='admin'||!!one('SELECT 1 FROM jobs WHERE uid=? AND project=? AND test=0',u.id,p);
app.post('/api/doc',admin,express.raw({type:'application/octet-stream',limit:'200mb'}),(r,s)=>{const{project,title,url='',name}=r.query;
  if(!project||!title||(url&&!/^https:\/\//.test(url)))return fail(s,'Project and title required; links must start with https://');
  let file=null;if(Buffer.isBuffer(r.body)&&name){file=Date.now()+'-'+path.basename(String(name)).replace(/[^\w.-]/g,'_');fs.writeFileSync('uploads/'+file,r.body)}
  if(!file&&!url)return fail(s,'Add a file or a link');run('INSERT INTO docs(project,title,url,file) VALUES(?,?,?,?)',project,title,url,file);s.json({ok:1})});
app.get('/api/doc/:id',(r,s)=>{const d=one('SELECT * FROM docs WHERE id=?',r.params.id);
  d?.file&&access(r.u,d.project)?s.download(path.resolve('uploads',d.file)):fail(s,'Not found',404)});
const pending=new Map();
app.post('/api/passkey/register-options',async(r,s)=>{const o=await W.generateRegistrationOptions({rpName:'Yobby',rpID,userName:r.u.email,userID:Buffer.from(String(r.u.id)),authenticatorSelection:{residentKey:'required',userVerification:'required'}});
  pending.set(r.u.id,o.challenge);s.json(o)});
app.post('/api/passkey/register',async(r,s)=>{try{const expectedChallenge=pending.get(r.u.id);pending.delete(r.u.id);if(!expectedChallenge)throw 0;
  const v=await W.verifyRegistrationResponse({response:r.body,expectedChallenge,expectedOrigin:origin,expectedRPID:rpID});if(!v.verified)throw 0;
  const c=v.registrationInfo.credential;run('INSERT INTO passkeys VALUES(?,?,?,?)',c.id,r.u.id,Buffer.from(c.publicKey),c.counter);s.json({ok:1})}catch{fail(s,'Could not save the passkey')}});
app.post('/api/passkey/remove',(r,s)=>{run('DELETE FROM passkeys WHERE uid=?',r.u.id);s.json({ok:1})});
app.post('/api/deactivate',admin,(r,s)=>{const id=+r.body.id;
  if(!run("UPDATE users SET lead=0,hr=0,role='inactive',pass=NULL,invite=NULL WHERE id=? AND role!='admin'",id).changes)return fail(s,'No such person');
  run('DELETE FROM sessions WHERE uid=?',id);run('DELETE FROM passkeys WHERE uid=?',id);run('DELETE FROM push WHERE uid=?',id);run("DELETE FROM events WHERE uid=? AND end>?",id,new Date(Date.now()+108e5).toISOString().slice(0,16));s.json({ok:1})});
app.post('/api/reassign',admin,async(r,s)=>{const{id,uid}=r.body,u=one("SELECT email FROM users WHERE id=? AND role='worker' AND testing=0",+uid),j=one('SELECT title FROM jobs WHERE id=? AND test=0',id);
  if(!u||!j||!run("UPDATE jobs SET uid=?,status='assigned',assigned_at=? WHERE id=? AND status IN ('assigned','received','started')",+uid,Date.now(),id).changes)return fail(s,'Only unsubmitted jobs can move to an active worker');
  s.json({ok:1});await mail(u.email,'New job: '+j.title,`Confirm receipt at ${PORTAL_URL}`)});
app.post('/api/agreement',admin,(r,s)=>{const b=String(r.body.body||'').trim();if(!b)return fail(s,'Write the agreement first');run('INSERT INTO agreement(body) VALUES(?)',b);s.json({ok:1})});
app.post('/api/social',admin,(r,s)=>{const{name,url}=r.body;if(!name||(url&&!/^https:\/\//.test(url)))return fail(s,'Use a full https:// address');
  url?run('INSERT OR REPLACE INTO social VALUES(?,?)',name,url):run('DELETE FROM social WHERE name=?',name);s.json({ok:1})});
app.post('/api/image',admin,express.raw({type:'application/octet-stream',limit:'8mb'}),(r,s)=>{const ext=String(r.query.name).toLowerCase().match(/\.(png|jpe?g|webp)$/)?.[0];
  if(!ext||!Buffer.isBuffer(r.body))return fail(s,'Upload a PNG, JPG or WebP image');fs.mkdirSync('public-img',{recursive:true});
  const file=rand()+ext;fs.writeFileSync('public-img/'+file,r.body);s.json({url:'/img/'+file})});
app.get('/api/push/key',(r,s)=>s.json({key:VAPID_PUBLIC||null}));
app.post('/api/push',(r,s)=>{const sub=r.body;if(!String(sub?.endpoint).startsWith('https://'))return fail(s,'Bad subscription');run('INSERT OR REPLACE INTO push VALUES(?,?,?)',sub.endpoint,r.u.id,JSON.stringify(sub));s.json({ok:1})});
app.post('/api/board',(r,s)=>{const{kind,parent=null}=r.body,body=String(r.body.body||'').trim().slice(0,2000),a=r.u.role==='admin';
  const p=parent&&one('SELECT * FROM board WHERE id=? AND parent IS NULL',parent);
  if(!body||!['chat','ticket','challenge'].includes(kind)||(parent&&(!p||p.kind!==kind||(kind==='ticket'&&!a&&p.uid!==r.u.id)))||(kind==='challenge'&&!parent&&!a))return fail(s,'Not allowed');
  run('INSERT INTO board(kind,uid,parent,body) VALUES(?,?,?,?)',kind,r.u.id,parent,body);s.json({ok:1});
  if(kind==='ticket')for(const u of a?q('SELECT email FROM users WHERE id=?',p?.uid):q("SELECT email FROM users WHERE role='admin'"))mail(u.email,'Support ticket update',body)});
app.post('/api/board/update',(r,s)=>{const{id,status,points}=r.body,x=one('SELECT * FROM board WHERE id=?',id),a=r.u.role==='admin';
  if(x&&status==='closed'&&x.kind==='ticket'&&(a||x.uid===r.u.id))run("UPDATE board SET status='closed' WHERE id=?",id);
  else if(x&&a&&x.kind==='challenge'&&x.parent)run('UPDATE board SET points=? WHERE id=?',Math.min(100,Math.max(0,+points||0)),id);
  else return fail(s,'Not allowed');s.json({ok:1})});
app.post('/api/claim',(r,s)=>{const j=one('SELECT * FROM jobs WHERE id=? AND uid IS NULL',r.body.id);
  if(r.u.role!=='worker'||r.u.testing||!j||!eligible(r.u,j))return fail(s,'This job is no longer open to you');run('UPDATE jobs SET uid=?,assigned_at=? WHERE id=? AND uid IS NULL',r.u.id,Date.now(),j.id);s.json({ok:1})});
app.post('/api/test',admin,async(r,s)=>{const{id,pass}=r.body,j=one('SELECT * FROM jobs WHERE id=? AND test=1',id);
  if(!j||!['assigned','received','started','submitted'].includes(j.status)||(pass&&j.status!=='submitted'))return fail(s,'That test cannot be marked now');
  const u=one('SELECT * FROM users WHERE id=?',j.uid);let msg;
  if(pass){const late=Math.max(0,(Date.parse(j.submitted)-Date.parse(j.due))/864e5);
    run("UPDATE jobs SET status='paid',paid=1,score=? WHERE id=?",Math.max(40,100-late*10),id);run('UPDATE users SET testing=0,retry=0 WHERE id=?',u.id);msg='You passed. You can now take jobs.'}
  else{run("UPDATE jobs SET status='failed' WHERE id=?",id);run('UPDATE users SET fails=fails+1 WHERE id=?',u.id);
    if(u.fails>=1){run("UPDATE users SET role='suspended',pass=NULL,invite=NULL WHERE id=?",u.id);for(const t of['sessions','passkeys','push'])run(`DELETE FROM ${t} WHERE uid=?`,u.id);msg='You did not pass the second attempt. Your account is suspended.'}
    else msg='You did not pass. Sign in to request a second and final attempt.'}
  s.json({ok:1});await mail(u.email,'Yobby entry test result',msg)});
app.post('/api/retry',async(r,s)=>{if(!r.u.testing||r.u.fails!==1||r.u.retry)return fail(s,'No attempt to request');run('UPDATE users SET retry=1 WHERE id=?',r.u.id);s.json({ok:1});
  for(const a of q("SELECT email FROM users WHERE role='admin'"))await mail(a.email,r.u.name+' asks for a second test attempt',PORTAL_URL)});
app.post('/api/profile',(r,s)=>{const{address='',skills=[]}=r.body;run('UPDATE users SET address=?,skills=? WHERE id=?',String(address).slice(0,200),[].concat(skills).join(', ').slice(0,500),r.u.id);s.json({ok:1})});
app.post('/api/pay-settings',admin,(r,s)=>{const{shortcode='',initiator='',command}=r.body;
  if(shortcode&&!/^\d{5,7}$/.test(shortcode))return fail(s,'A paybill or shortcode is 5 to 7 digits');
  if(!['BusinessPayment','SalaryPayment'].includes(command))return fail(s,'Choose a payment type');
  for(const[n,v]of Object.entries({shortcode,initiator:String(initiator).slice(0,60),command}))run('INSERT OR REPLACE INTO settings VALUES(?,?)',n,v);s.json({ok:1})});
app.post('/api/settings',admin,(r,s)=>{for(const n of['topRating','earlyHours'])run('INSERT OR REPLACE INTO settings VALUES(?,?)',n,Math.max(0,+r.body[n]||0));s.json({ok:1})});
app.post('/api/dept',admin,(r,s)=>{run('UPDATE users SET dept=?,lead=? WHERE id=?',String(r.body.dept||''),r.body.lead?1:0,r.body.id);s.json({ok:1})});
app.post('/api/price',admin,(r,s)=>{const pay=Math.round(+r.body.pay);if(!(pay>0))return fail(s,'Enter a price above 0');
  if(!run("UPDATE jobs SET pay=?,needs_price=0 WHERE id=? AND test=0 AND status NOT IN ('paying','paid')",pay,r.body.id).changes)return fail(s,'This job cannot be priced');s.json({ok:1})});
app.post('/api/lead/job',async(r,s)=>{const{uid,project='',title,details='',due}=r.body;
  const w=r.u.lead&&r.u.dept&&one("SELECT * FROM users WHERE id=? AND role='worker' AND testing=0 AND dept=?",+uid,r.u.dept);
  if(!w||!title||!due)return fail(s,'Choose someone in your department, a title and a due date');
  // Only admin sets pay. A lead cannot use a new project name to open that project's documents.
  if(project&&!one('SELECT 1 FROM jobs j JOIN users u ON u.id=j.uid WHERE j.project=? AND j.test=0 AND u.dept=?',project,r.u.dept))return fail(s,'Use a project your department already works on, or leave it empty');
  run('INSERT INTO jobs(uid,project,title,details,start,due,pay,assigned_at,needs_price) VALUES(?,?,?,?,?,?,0,?,1)',w.id,project,title,details,due,due,Date.now());s.json({ok:1});
  await mail(w.email,'New job: '+title,`Due ${due}. Confirm receipt at ${PORTAL_URL}`);
  for(const a of q("SELECT email FROM users WHERE role='admin'"))await mail(a.email,'Job needs a price: '+title,PORTAL_URL)});
app.post('/api/client/invite',admin,async(r,s)=>{const{name,project}=r.body,email=String(r.body.email||'').toLowerCase();if(!name||!email||!project)return fail(s,'Name, email and project required');
  let u=one('SELECT * FROM users WHERE email=?',email);if(u&&!['applicant','client'].includes(u.role)&&u.title!=='Client')return fail(s,'That email belongs to a staff account');
  const t=rand(),link=PORTAL_URL+'#client-invite='+t;
  if(!u)run('INSERT INTO users(name,email) VALUES(?,?)',name,email);
  run("UPDATE users SET role='client',title='Client',invite=?,expires=? WHERE email=?",sha(t),Date.now()+1728e5,email);
  u=one('SELECT id FROM users WHERE email=?',email);run('INSERT OR IGNORE INTO client_projects VALUES(?,?)',u.id,project);
  s.json({link,emailed:await mail(email,'Your Yobby client portal invite',`Hi ${name}, set your password within 48 hours: ${link}`)})});
app.post('/api/client/share',admin,(r,s)=>{run('UPDATE docs SET client=? WHERE id=?',r.body.on?1:0,r.body.id);s.json({ok:1})});
app.post('/api/enquiry/done',admin,(r,s)=>{run('UPDATE enquiries SET done=1 WHERE id=?',r.body.id);s.json({ok:1})});
app.post('/api/content/delete',admin,(r,s)=>{if(r.body.kind==='_seeded'||!run('DELETE FROM content WHERE kind=? AND id=?',r.body.kind,r.body.id).changes)return fail(s,'Nothing to delete');s.json({ok:1})});
app.post('/api/user',admin,(r,s)=>{const name=String(r.body.name||'').trim(),email=String(r.body.email||'').trim().toLowerCase();
  if(!name||!/^\S+@\S+\.\S+$/.test(email))return fail(s,'Name and a valid email required');
  if(one('SELECT 1 FROM users WHERE email=?',email))return fail(s,'That email is already in the portal. Find them in the list below.');
  s.json({id:Number(run('INSERT INTO users(name,email) VALUES(?,?)',name,email).lastInsertRowid)})});
app.post('/api/review/approve',admin,(r,s)=>{run('UPDATE reviews SET approved=? WHERE uid=?',r.body.on?1:0,r.body.uid);s.json({ok:1})});
app.post('/api/pay-test',admin,async(r,s)=>{
  if(!BASE.includes('sandbox'))return fail(s,'Test payments only run against the Safaricom sandbox');
  if(!M.MPESA_KEY||!M.PUBLIC_API_URL||!M.MPESA_CALLBACK_SECRET)return fail(s,'Set the M-Pesa keys, PUBLIC_API_URL and callback secret first');
  const phone=String(r.body.phone||'').replace(/\D/g,'').replace(/^0/,'254'),cb=`${M.PUBLIC_API_URL}/api/mpesa/${M.MPESA_CALLBACK_SECRET}/`;
  try{const t=(await (await fetch(BASE+'/oauth/v1/generate?grant_type=client_credentials',{headers:{Authorization:'Basic '+Buffer.from(M.MPESA_KEY+':'+M.MPESA_SECRET).toString('base64')},signal:AbortSignal.timeout(15000)})).json()).access_token;
    const d=await (await fetch(BASE+'/mpesa/b2c/v3/paymentrequest',{method:'POST',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({OriginatorConversationID:crypto.randomUUID(),InitiatorName:String(setting('initiator','')||M.MPESA_INITIATOR),SecurityCredential:M.MPESA_CREDENTIAL,CommandID:setting('command','BusinessPayment'),Amount:10,PartyA:String(setting('shortcode','')||M.MPESA_SHORTCODE),PartyB:phone,Remarks:'Test',QueueTimeOutURL:cb+'timeout',ResultURL:cb+'result',Occassion:'Test'})})).json();
    s.json({message:d.ResponseDescription||d.errorMessage||'No description returned'})}catch{fail(s,'Could not reach the sandbox',502)}});
app.post('/api/person',admin,(r,s)=>{const b=r.body,str=v=>String(v||'').slice(0,500);
  if(!run("UPDATE users SET name=?,title=?,skills=?,worktype=?,photo=?,public=? WHERE id=? AND role!='admin'",str(b.name),str(b.title),str(b.skills),str(b.worktype),str(b.photo),b.public?1:0,b.id).changes)return fail(s,'No such person');s.json({ok:1})});
app.post('/api/job/update',admin,(r,s)=>{const{id,title,details='',due,link=''}=r.body;if(!title||!due||(link&&!/^https?:\/\//.test(link)))return fail(s,'Title and due date required; links start with http');
  if(!run("UPDATE jobs SET title=?,details=?,due=?,link=? WHERE id=?",title,details,due,link,id).changes)return fail(s,'No such job');s.json({ok:1})});
app.post('/api/job/delete',admin,(r,s)=>{const j=one('SELECT * FROM jobs WHERE id=?',r.body.id);
  if(!j||j.paid||j.status==='paying')return fail(s,'Paid jobs are kept for your records');run('DELETE FROM posts WHERE job=?',j.id);run('DELETE FROM jobs WHERE id=?',j.id);s.json({ok:1})});
app.post('/api/project/change',admin,(r,s)=>{const{name,to=''}=r.body;if(!name)return fail(s,'Choose a project');
  for(const t of['jobs','docs','client_projects'])run(`UPDATE OR IGNORE ${t} SET project=? WHERE project=?`,String(to).trim(),name);
  if(!to){run("DELETE FROM docs WHERE project=''");run("DELETE FROM client_projects WHERE project=''")}s.json({ok:1})});
app.post('/api/lead/approve',async(r,s)=>{const j=one("SELECT * FROM jobs WHERE id=? AND status='submitted'",r.body.id);
  if(!j||j.uid===r.u.id||!leads(r.u,j.id))return fail(s,'You cannot review this job',403);run('UPDATE jobs SET lead_ok=1 WHERE id=?',j.id);s.json({ok:1});
  for(const a of q("SELECT email FROM users WHERE role='admin'"))await mail(a.email,`${r.u.name} approved "${j.title}"`,`Ready for your final approval: ${PORTAL_URL}`)});
app.post('/api/hr/flag',admin,(r,s)=>{run("UPDATE users SET hr=? WHERE id=? AND role='worker'",r.body.hr?1:0,r.body.id);s.json({ok:1})});
app.post('/api/hr/review',async(r,s)=>{const{id,rec,note='',title='',skills=''}=r.body;
  if(!(r.u.hr||r.u.role==='admin')||!['recommended','declined'].includes(rec))return fail(s,'Not allowed',403);
  if(!run("UPDATE users SET rec=?,hr_note=?,title=?,skills=? WHERE id=? AND role='applicant'",rec,String(note).slice(0,600),String(title).slice(0,100),String(skills).slice(0,500),id).changes)return fail(s,'No such application');
  s.json({ok:1});for(const a of q("SELECT email FROM users WHERE role='admin'"))await mail(a.email,'Application '+rec+' by HR',PORTAL_URL)});
app.post('/api/hr/reject',admin,(r,s)=>{if(!run("UPDATE users SET role='rejected',invite=NULL WHERE id=? AND role='applicant'",r.body.id).changes)return fail(s,'No such application');s.json({ok:1})});
app.post('/api/step',async(r,s)=>{const{id,to}=r.body,j=one('SELECT * FROM jobs WHERE id=?',id),a=r.u.role==='admin';
  const from={received:'assigned',started:'received',submitted:'started',approved:'submitted',changes:'submitted',paid:'approved',reset:'paying'}[to];
  const adminStep=['approved','changes','paid','reset'].includes(to);
  if(j?.test&&['approved','changes'].includes(to)&&to==='approved')return fail(s,'Use Pass or Fail for a test');
  if(to==='approved'&&j?.needs_price)return fail(s,'Set the price first');
  if(!j||!from||(j.status!==from&&!(to==='paid'&&j.status==='paying'))||(adminStep?!a&&!(to==='changes'&&leads(r.u,j.id)):j.uid!==r.u.id))return fail(s,'Not allowed');
  if(j.status==='paying')run('UPDATE jobs SET status=?,paid=? WHERE ref=? AND status=\'paying\'',to==='paid'?'paid':'approved',to==='paid'?1:0,j.ref);
  else if(to==='paid')run('UPDATE jobs SET paid=1,status=? WHERE id=?','paid',id);
  else run('UPDATE jobs SET status=? WHERE id=?',to==='changes'?'started':to==='reset'?'approved':to,id);
  if(to==='submitted')run("UPDATE jobs SET submitted=date('now','+3 hours') WHERE id=?",id);
  if(to==='approved'){const late=Math.max(0,(Date.parse(j.submitted)-Date.parse(j.due))/864e5);run('UPDATE jobs SET score=? WHERE id=?',Math.max(40,100-late*10-j.revisions*5),id)}
  if(to==='changes')run('UPDATE jobs SET revisions=revisions+1,lead_ok=0 WHERE id=?',id);
  const note={submitted:'is ready for review',approved:'was approved',changes:'needs changes',paid:'was marked paid'}[to];
  s.json({ok:1});
  if(note)for(const u of to==='submitted'?q("SELECT email FROM users WHERE role='admin' OR (role='worker' AND lead=1 AND id!=? AND dept!='' AND dept=(SELECT dept FROM users WHERE id=?))",j.uid,j.uid):q('SELECT email FROM users WHERE id=?',j.uid))
    await mail(u.email,`Job "${j.title}" ${note}`,`Open the portal: ${PORTAL_URL}`)});
const mine=(r,job)=>!job||r.u.role==='admin'||leads(r.u,job)||!!one('SELECT 1 FROM jobs WHERE id=? AND uid=?',job,r.u.id);
app.post('/api/post',express.raw({type:'application/octet-stream',limit:'200mb'}),(r,s)=>{const{job=null,kind='report',body='',name}=r.query;
  if(!mine(r,job))return fail(s,'Not your job',403);let file=null;
  if(Buffer.isBuffer(r.body)&&name){file=Date.now()+'-'+path.basename(String(name)).replace(/[^\w.-]/g,'_');fs.writeFileSync('uploads/'+file,r.body)}
  run('INSERT INTO posts(uid,job,kind,body,file) VALUES(?,?,?,?,?)',r.u.id,job,kind,body,file);s.json({ok:1});
  if(kind==='comment'&&job)for(const u of r.u.role==='admin'?q('SELECT u.email FROM users u JOIN jobs j ON j.uid=u.id WHERE j.id=?',job):q("SELECT email FROM users WHERE role='admin'"))mail(u.email,'New message on job '+job,`${body}\n${PORTAL_URL}`)});
app.get('/api/file/:id',(r,s)=>{const p=one('SELECT * FROM posts WHERE id=?',r.params.id);
  p?.file&&(r.u.role==='admin'||p.uid===r.u.id||(p.job&&mine(r,p.job)))?s.download(path.resolve('uploads',p.file)):fail(s,'Not found',404)});
// Hourly reminders, 07:00-19:00 Nairobi time, once a day per job and type.
async function remind(){
  const now=new Date(Date.now()+108e5),today=now.toISOString().slice(0,10),hour=now.getUTCHours();
  if(!process.env.REMIND_ANYTIME&&(hour<7||hour>=19))return;
  const tomorrow=new Date(now.getTime()+864e5).toISOString().slice(0,10);
  const admins=q("SELECT email FROM users WHERE role='admin'").map(u=>u.email);
  for(const j of q("SELECT j.*,u.email,u.name FROM jobs j JOIN users u ON u.id=j.uid WHERE u.role='worker' AND j.status IN ('assigned','received','started','submitted')")){
    const open=j.status!=='submitted',alerts=[];
    if(j.status==='assigned'&&Date.now()-j.assigned_at>864e5)alerts.push(['unconfirmed','is not yet confirmed',[j.email,...admins]]);
    if(open&&j.due===tomorrow)alerts.push(['soon','is due tomorrow',[j.email]]);
    if(open&&j.due===today)alerts.push(['today','is due today',[j.email]]);
    if(open&&j.due<today)alerts.push(['overdue','is overdue',[j.email,...admins]]);
    if(!open)alerts.push(['review','is waiting for review',admins]);
    for(const [kind,text,to] of alerts){
      if(one('SELECT 1 FROM sent WHERE job=? AND kind=? AND day=?',j.id,kind,today))continue;
      let ok=false;for(const e of to)ok=await mail(e,`Job "${j.title}" ${text}`,`${j.name}: due ${j.due}. ${PORTAL_URL}`)||ok;
      if(ok)run('INSERT OR IGNORE INTO sent VALUES(?,?,?)',j.id,kind,today);
    }
  }
}
const tick=()=>remind().catch(e=>console.error('Reminders failed',e));
setTimeout(tick,5000);setInterval(tick,36e5);
app.listen(process.env.PORT||4000,()=>console.log('Yobby API up'));
