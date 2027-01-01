const express=require('express'),crypto=require('crypto'),fs=require('fs'),path=require('path');
const {DatabaseSync}=require('node:sqlite');
const M2=require('./manage'),X=require('./extra');
const {ADMIN_EMAIL='admin@yobbytech.com',ADMIN_PASSWORD='Admin@2027',PORTAL_URL='https://yobbytech.com/portal',RESEND_API_KEY,MAIL_FROM}=process.env;
// Everything that must survive a redeploy lives in data/ (the Docker volume).
const UPLOADS=path.resolve('data/uploads'),IMAGES=path.resolve('data/public-img');
for(const[old,now]of[['uploads',UPLOADS],['public-img',IMAGES]]){fs.mkdirSync(now,{recursive:true});
  if(fs.existsSync(old))for(const f of fs.readdirSync(old))if(!fs.existsSync(path.join(now,f)))fs.cpSync(path.join(old,f),path.join(now,f),{recursive:true})}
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
const webpush=require('web-push');
let{VAPID_PUBLIC,VAPID_PRIVATE}=process.env;
if(!VAPID_PUBLIC||!VAPID_PRIVATE){const f='data/vapid.json';
  if(!fs.existsSync(f))fs.writeFileSync(f,JSON.stringify(webpush.generateVAPIDKeys()),{mode:0o600});
  ({publicKey:VAPID_PUBLIC,privateKey:VAPID_PRIVATE}=JSON.parse(fs.readFileSync(f,'utf8')))}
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
M2.setup(db);X.setup(db);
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
M2.importProjects({q,run,one});
const app=express();
const emailOn=!!(RESEND_API_KEY&&MAIL_FROM);
const removeUpload=f=>{if(f)fs.rm(path.join(UPLOADS,path.basename(f)),{force:true},()=>{})};
// Checks the file's first bytes, not just its name.
const saveImage=(body,name)=>{const ext=String(name).toLowerCase().match(/\.(png|jpe?g|webp)$/)?.[0];
  if(!ext||!Buffer.isBuffer(body)||!(body.subarray(1,4).toString()==='PNG'||body[0]===0xff&&body[1]===0xd8||body.subarray(8,12).toString()==='WEBP'))return null;
  const file=rand()+ext;fs.writeFileSync(path.join(IMAGES,file),body);return'/img/'+file};
// A lead looks after workers in their own department (entry tests stay with the admin).
const leads=(u,job)=>!!(u.lead&&u.dept&&one('SELECT 1 FROM jobs j JOIN users w ON w.id=j.uid WHERE j.id=? AND j.test=0 AND w.dept=?',job,u.dept));
const setting=(n,d)=>one('SELECT value FROM settings WHERE name=?',n)?.value??d;
// One job for several people: the open listing (no uid) keeps `slots`; each claim is a copy with grp = listing id,
// so everyone submits, is scored and is paid separately.
for(const c of ['jobs ADD COLUMN slots INTEGER DEFAULT 1','jobs ADD COLUMN grp INTEGER',"jobs ADD COLUMN needs TEXT DEFAULT ''"])try{db.exec('ALTER TABLE '+c)}catch{}
const takenBy=j=>one('SELECT count(*) n FROM jobs WHERE grp=? AND uid IS NOT NULL',j.id).n;
const hasRoom=(u,j)=>takenBy(j)<(j.slots||1)&&!one('SELECT 1 FROM jobs WHERE grp=? AND uid=?',j.id,u.id);
// A listing that people have already claimed is not extra work to count.
const REAL="NOT (uid IS NULL AND EXISTS(SELECT 1 FROM jobs c WHERE c.grp=jobs.id AND c.uid IS NOT NULL))";
const COPY='project,title,details,start,due,pay,type,link,anyone,posted,priority,expires,min_rating,needs,needs_price,slots,opened';
const copyBriefs=(from,to)=>run("INSERT INTO posts(uid,job,kind,body,file,at) SELECT uid,?,kind,body,file,at FROM posts WHERE job=? AND kind='brief'",to,from);
// Open jobs: minimum rating applies. "Every worker" means everyone at once; the top-performer head start is for skill-matched jobs.
const eligible=(u,j)=>{const rating=one('SELECT avg(score) r FROM jobs WHERE uid=?',u.id).r||0;
  const today=new Date(Date.now()+108e5).toISOString().slice(0,10);
  return (!j.expires||j.expires>=today)&&rating>=j.min_rating&&(!!j.anyone||(rating>=setting('topRating',85)||Date.now()-j.opened>=setting('earlyHours',0)*36e5)&&match(u,j)>0)};
// Other words that mean the same skill, so "app test" reaches people who ticked Testing.
const SAME={testing:'test(s|er|ers|ing)?|qa',coding:'cod(e|ing|er)|program(ming|mer)?|develop(er|ment)?',writing:'writ(e|ing|er)|articles?|blogs?|documentation',
  graphics:'graphics?|design(er)?|posters?|logos?',marketing:'market(ing|er)?|campaigns?','social media':'social',networking:'network(s|ing)?',management:'manag(e|er|ement|ing)','it support':'support',video:'videos?'};
const list=v=>String(v||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
const match=(u,j)=>{const have=list(u.skills),need=list(j.needs);
  if(need.length)return have.filter(x=>need.includes(x)).length;
  const t=` ${j.type} ${j.project} ${j.title} ${j.details} `.toLowerCase();
  return have.filter(x=>new RegExp('(^|[^a-z0-9])('+x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+(SAME[x]?'|'+SAME[x]:'')+')($|[^a-z0-9])').test(t)).length};
app.set('trust proxy',['loopback','linklocal','uniquelocal']); // real client IPs behind Nginx, also when Nginx is another container
app.use((r, s, n) => {
  const origin = r.headers.origin || '';
  if (
    origin === 'https://yobbytech.com' ||
    origin.endsWith('.yobbytech.com') ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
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
  if(x&&r.params.type==='result')run("UPDATE jobs SET status=?,paid=?,paid_at=CASE WHEN ?=1 THEN CURRENT_TIMESTAMP END,payment=? WHERE ref=? AND status='paying'",x.ResultCode==0?'paid':'approved',x.ResultCode==0?1:0,x.ResultCode==0?1:0,`${x.TransactionID||''} ${x.ResultDesc||''}`,x.OriginatorConversationID);
  s.json({ResultCode:0,ResultDesc:'Accepted'});
  const p=x?.ResultCode==0&&one("SELECT u.email,j.title FROM jobs j JOIN users u ON u.id=j.uid WHERE j.ref=? AND j.status='paid'",x.OriginatorConversationID);
  if(p)await mail(p.email,`Payment sent for "${p.title}"`,`Open the portal: ${PORTAL_URL}`)});
app.get('/api/agreement',(r,s)=>s.json(one('SELECT * FROM agreement ORDER BY id DESC')||{}));
app.get('/api/social',(r,s)=>s.json(q('SELECT * FROM social')));
app.use('/img',express.static(IMAGES,{maxAge:'7d',setHeaders:r=>r.set('X-Content-Type-Options','nosniff')}));
app.post('/api/enquiry',limit,(r,s)=>{const{name,email,message}=r.body||{};if(!name||!email||!message)return fail(s,'Name, email and message required');
  run('INSERT INTO enquiries(name,email,message) VALUES(?,?,?)',String(name).slice(0,100),String(email).slice(0,200),String(message).slice(0,4000));s.json({ok:1});
  for(const a of q("SELECT email FROM users WHERE role='admin'"))mail(a.email,'New enquiry from '+String(name).slice(0,100),String(message).slice(0,500))});
// Visitors stay anonymous: only a salted hash of the IP is kept, to count one vote each.
run("INSERT OR IGNORE INTO settings VALUES('salt',?)",'s'+rand());
const likesOf=p=>one('SELECT coalesce(sum(liked),0) n FROM reactions WHERE project=?',p).n;
app.get('/api/reactions',(r,s)=>s.json(Object.fromEntries(q('SELECT project,sum(liked) likes,avg(nullif(stars,0)) avg,count(nullif(stars,0)) votes FROM reactions GROUP BY project').map(x=>[x.project,x]))));
const votes=new Map();
app.post('/api/react',(r,s)=>{const{id,liked,stars}=r.body||{},now=Date.now(),recent=(votes.get(r.ip)||[]).filter(t=>t>now-6e5);
  if(recent.length>60)return fail(s,'Slow down',429);votes.set(r.ip,[...recent,now]);
  if(!one("SELECT 1 FROM content WHERE kind='project' AND id=?",String(id)))return fail(s,'Unknown product');
  run('INSERT OR REPLACE INTO reactions(project,visitor,liked,stars) VALUES(?,?,?,?)',id,sha(one("SELECT value FROM settings WHERE name='salt'").value+r.ip),liked?1:0,Math.min(5,Math.max(0,Math.round(+stars)||0)));s.json({likes:likesOf(id),...one('SELECT avg(nullif(stars,0)) avg,count(nullif(stars,0)) votes FROM reactions WHERE project=?',id)})});
app.get('/api/reviews',(r,s)=>s.json(q("SELECT coalesce(v.name,u.name) name,v.company,v.stars,v.body FROM reviews v LEFT JOIN users u ON u.id=v.uid WHERE v.approved=1")));
app.get('/api/team',(r,s)=>s.json(q("SELECT id,name,title,rank,dept,lead,photo FROM users WHERE public=1 AND role='worker' ORDER BY lead DESC,name")));
// Public page behind the QR code on a staff card.
app.get('/api/verify/:code',(r,s)=>{const u=one("SELECT * FROM users WHERE card=?",r.params.code),ok=u?.role==='worker';
  const e=v=>String(v||'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const row=(k,v)=>v?`<div class="r"><span>${k}</span><b>${e(v)}</b></div>`:'';
  s.set('Cache-Control','no-store').send(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Yobby card check</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#0a1230;color:#fff;display:grid;place-items:center;min-height:100vh;padding:16px;box-sizing:border-box}main{width:100%;max-width:360px;background:#111b40;border-radius:18px;overflow:hidden;text-align:center}header{padding:18px;background:${ok?'#0f7a43':'#a32222'}}header h1{margin:4px 0 0;font-size:22px}section{padding:20px}img{width:150px;height:150px;object-fit:cover;border-radius:50%;border:4px solid #2f6fe4}.r{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #263666;text-align:left}.r span{color:#93a4d4}.r b{text-align:right}</style>
<main><header><small>YOBBY TECHNOLOGIES LTD</small><h1>${ok?'✓ Valid staff card':'✕ Card not valid'}</h1></header><section>${ok?`${u.photo?`<img src="${e(u.photo.replace(/^https?:\/\/[^/]+/,''))}" alt="">`:''}<h2>${e(u.name)}</h2>${row('Designation',u.title)}${row('Department',u.dept)}${row('Role',u.lead?'Team lead':u.rank)}${row('Work type',u.worktype)}${row('Staff ID','YT-'+String(u.id).padStart(4,'0'))}`:'<p>This card is not active. The person may no longer work with us. Contact Yobby Technologies to check.</p>'}</section></main></html>`)});
app.post('/api/feedback',limit,(r,s)=>{const company=String(r.body?.company||'').trim().slice(0,60),name=String(r.body?.name||'').trim().slice(0,60),body=String(r.body?.body||'').trim().slice(0,600),stars=Math.round(+r.body?.stars);
  if(!name||!body||!(stars>=1&&stars<=5))return fail(s,'Name, a rating and a few words are required');
  run('INSERT INTO reviews(uid,name,company,stars,body,at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)',-(Date.now()*100+Math.floor(Math.random()*100)),name,company,stars,body);s.json({ok:1});
  for(const a of q("SELECT email FROM users WHERE role='admin'"))mail(a.email,'New feedback waiting for approval',name+': '+body.slice(0,200))});
const uploadKey=X.publicRoutes(app,{q,run,one,fail,limit,sha,rand});
app.post('/api/apply',limit,(r,s)=>{const{name,email,note=''}=r.body||{};if(!name||!email)return fail(s,'Name and email required');
  const e=String(email).trim().toLowerCase().slice(0,200),n=String(note).slice(0,4000),had=one('SELECT id,role FROM users WHERE email=?',e);
  if(!had)run('INSERT INTO users(name,email,note) VALUES(?,?,?)',String(name).slice(0,100),e,n);
  else if(['applicant','rejected'].includes(had.role))run("UPDATE users SET role='applicant',note=substr(?||' | '||note,1,4000),rec='' WHERE id=?",n,had.id);
  const applicant=one("SELECT id FROM users WHERE email=? AND role='applicant'",e);
  s.json({ok:1,key:uploadKey(applicant?.id)});for(const a of q("SELECT email FROM users WHERE role='admin'"))mail(a.email,'New job application',String(name).slice(0,100))});
const session=u=>{const t=rand();run('INSERT INTO sessions VALUES(?,?,?)',sha(t),u,Date.now()+6048e5);return{token:t}};
app.post('/api/login',limit,(r,s)=>{const u=one('SELECT * FROM users WHERE email=?',String(r.body.email).toLowerCase());
  if(!u||!['admin','worker','client'].includes(u.role)||!check(String(r.body.password),u.pass))return fail(s,'Wrong email or password',401);
  run('INSERT INTO audit(uid,action,target) VALUES(?,?,?)',u.id,'/login','');s.json(session(u.id))});
app.post('/api/accept',limit,(r,s)=>{const{invite,password,agree}=r.body,signature=String(r.body.signature||'').trim().slice(0,100);
  const u=one('SELECT id,role FROM users WHERE invite=? AND expires>?',sha(String(invite)),Date.now());
  if(!u)return fail(s,'Link is invalid or expired');if(!agree||String(password).length<8)return fail(s,'Accept the agreement and use 8+ characters');
  const ag=one('SELECT max(id) id FROM agreement').id;
  if(u.role!=='client'&&ag!==null&&+r.body.version!==ag)return fail(s,'The agreement changed. Reload and read it again');
  if(u.role!=='client'&&ag!==null){if(signature.length<3)return fail(s,'Type your full name to sign the agreement');
    run('INSERT INTO signatures(uid,version,signature,ip) VALUES(?,?,?,?)',u.id,ag,signature,r.ip)}
  run('UPDATE users SET pass=?,invite=NULL,agreed=?,agreed_at=CURRENT_TIMESTAMP WHERE id=?',hash(password),u.role==='client'?null:ag,u.id);s.json(session(u.id))});
M2.publicRoutes(app,{run,one,fail,mail,hash,sha,rand,limit,PORTAL_URL,emailOn,session});
app.post('/api/passkey/login-options',async(r,s)=>{const o=await W.generateAuthenticationOptions({rpID,userVerification:'required'});
  for(const[k,t]of challenges)if(t<Date.now())challenges.delete(k);challenges.set(o.challenge,Date.now()+3e5);s.json(o)});
app.post('/api/passkey/login',limit,async(r,s)=>{try{const k=one('SELECT * FROM passkeys WHERE id=?',r.body.id);if(!k)throw 0;
  const v=await W.verifyAuthenticationResponse({response:r.body,expectedOrigin:origin,expectedRPID:rpID,
    expectedChallenge:c=>{const ok=challenges.get(c)>Date.now();challenges.delete(c);return ok},credential:{id:k.id,publicKey:k.key,counter:k.counter}});
  if(!v.verified)throw 0;run('UPDATE passkeys SET counter=? WHERE id=?',v.authenticationInfo.newCounter,k.id);s.json(session(k.uid))}catch{fail(s,'Passkey sign-in failed. Use your password.',401)}});
app.use('/api',(r,s,n)=>{const t=(r.headers.authorization||'').slice(7);
  r.u=one("SELECT u.* FROM users u JOIN sessions x ON x.uid=u.id WHERE x.token=? AND x.expires>? AND u.role IN ('admin','worker','client')",sha(t),Date.now());r.u?n():fail(s,'Sign in',401)});
const progress=p=>one("SELECT count(*) total,sum(status IN ('approved','paying','paid')) done FROM jobs WHERE project=? AND test=0 AND "+REAL,p);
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
  d?.file?s.download(path.resolve(UPLOADS,d.file)):fail(s,'Not found',404)});
app.post('/api/client/review',(r,s)=>{const stars=Math.round(+r.body.stars),body=String(r.body.body||'').trim().slice(0,600);
  if(r.u.role!=='client'||!(stars>=1&&stars<=5)||!body)return fail(s,'Choose 1 to 5 stars and write a few words');
  run('INSERT OR REPLACE INTO reviews VALUES(?,?,?,0)',r.u.id,stars,body);s.json({ok:1})});
app.use('/api',(r,s,n)=>{const v=one('SELECT max(id) v FROM agreement').v;
  if(r.u.role==='worker'&&v&&r.u.agreed!==v&&!['/data','/agree','/password'].includes(r.path))return fail(s,'Read and accept the work agreement first',403);n()});
app.post('/api/agree',(r,s)=>{const v=one('SELECT max(id) v FROM agreement').v;if(!v||+r.body.version!==v)return fail(s,'The agreement changed. Reload and read it again');
  const signature=String(r.body.signature||'').trim().slice(0,100);if(signature.length<3)return fail(s,'Type your full name to sign');
  run('INSERT INTO signatures(uid,version,signature,ip) VALUES(?,?,?,?)',r.u.id,v,signature,r.ip);
  run('UPDATE users SET agreed=?,agreed_at=CURRENT_TIMESTAMP WHERE id=?',v,r.u.id);s.json({ok:1})});
app.use('/api',(r,s,n)=>{if(r.method==='POST'){const action=r.path,b=Buffer.isBuffer(r.body)?{}:r.body||{},
    id=b.id??b.uid??r.query.job??'',who=/person|invite|dept|deactivate|reset-link|test\/assign|hr\//.test(r.path)&&!/department/.test(r.path)&&one('SELECT name FROM users WHERE id=?',b.id??b.uid??0)?.name,label=who||b.name||b.title||r.query.title||'',
    target=(label?label+' ':'')+(id!==''?'#'+id:'');
  s.on('finish',()=>{if(s.statusCode<400)run('INSERT INTO audit(uid,action,target) VALUES(?,?,?)',r.u.id,action,String(target).slice(0,120))})}n()});
const admin=(r,s,n)=>r.u.role==='admin'?n():fail(s,'Admins only',403);
const ctx={q,run,one,fail,admin,mail,hash,check,sha,rand,PORTAL_URL,saveImage,removeUpload};
M2.routes(app,ctx);X.routes(app,{q,run,one,fail,admin,rand,REAL,progress});
const safe="rank,hr,rec,hr_note,card,photo,public,worktype,dept,lead,address,testing,fails,retry,agreed,agreed_at,id,name,email,role,title,skills,payinfo,note";
// Why a worker cannot see an open job, in plain words.
const blocked=(u,j)=>{const rating=one('SELECT avg(score) r FROM jobs WHERE uid=?',u.id).r||0,today=new Date(Date.now()+108e5).toISOString().slice(0,10),
  v=one('SELECT max(id) v FROM agreement').v;
  if(u.testing)return'on entry test';if(j.expires&&j.expires<today)return'job expired';if(rating<j.min_rating)return'rating too low';
  if(!j.anyone&&rating<setting('topRating',85)&&Date.now()-j.opened<setting('earlyHours',0)*36e5)return'top performers see it first';
  if(!j.anyone&&!match(u,j))return'no matching skill';if(v&&u.agreed!==v)return'has not signed the agreement';return''};
const defaultPass=new Map();
const usingDefault=u=>{if(u.role!=='admin')return false;if(!defaultPass.has(u.pass))defaultPass.set(u.pass,check('Admin@2027',u.pass));return defaultPass.get(u.pass)};
app.get('/api/data',(r,s)=>{run("UPDATE users SET card=lower(hex(randomblob(12))) WHERE card IS NULL AND role='worker'");M2.importProjects({q,run,one});
  const a=r.u.role==='admin',me=r.u.id,today=new Date(Date.now()+108e5).toISOString().slice(0,10);
  const users=q(`SELECT ${safe} FROM users${a?'':' WHERE id='+me}`).map(u=>({...u,...one("SELECT round(avg(score)) rating, sum(CASE WHEN paid THEN pay ELSE 0 END) paid, sum(CASE WHEN status IN ('approved','paying') AND NOT paid THEN pay ELSE 0 END) owed FROM jobs WHERE uid=?",u.id),points:one('SELECT sum(points) p FROM board WHERE uid=?',u.id).p||0}));
  // Colleagues: names and roles only, never contact or pay details.
  const team=q("SELECT id,name,title,rank,dept,lead,photo,role FROM users WHERE role IN ('worker','admin') ORDER BY lead DESC,name");
  const ids=r.u.lead&&r.u.dept?q("SELECT id FROM users WHERE role='worker' AND dept=?",r.u.dept).map(x=>x.id):[];
  const inDept=ids.length?ids.join(','):'-1';
  const projects=q('SELECT * FROM projects ORDER BY name').map(p=>{const members=q('SELECT uid,role,task FROM project_members WHERE project_id=?',p.id);
    const mine=a||p.lead_uid===me||members.some(m=>m.uid===me)||access(r.u,p.name);
    const j=q("SELECT uid,status FROM jobs WHERE project=? AND test=0 AND "+REAL,p.name);
    return{...p,members,mine,total:j.length,done:j.filter(x=>['approved','paying','paid'].includes(x.status)).length,
      people:[...new Set([...members.map(m=>m.uid),...j.map(x=>x.uid).filter(Boolean),...(p.lead_uid?[p.lead_uid]:[])])],
      notes:q('SELECT * FROM project_notes WHERE project_id=? ORDER BY id DESC LIMIT 100',p.id).filter(n=>X.canSee(r.u,n)),
      ...one('SELECT coalesce(sum(liked),0) likes,round(avg(nullif(stars,0)),1) stars,count(nullif(stars,0)) votes FROM reactions WHERE project=?',p.content_id||'')}});
  const allowed=new Set(projects.filter(p=>p.mine).map(p=>p.name));
  const jobs=q(`SELECT * FROM jobs WHERE ${a?REAL:`uid=${me} OR (test=0 AND uid IN (${inDept}))`} ORDER BY due`);
  const jobIds=new Set(jobs.map(j=>j.id));
  const log=q('SELECT * FROM job_log ORDER BY id LIMIT 5000').filter(x=>jobIds.has(x.job));
  const workers=a?q("SELECT * FROM users WHERE role='worker'"):[];
  const open=a?q('SELECT * FROM jobs WHERE uid IS NULL ORDER BY id DESC').map(j=>{const why={},taken=takenBy(j),full=taken>=(j.slots||1);let see=0;
      if(!full)for(const w of workers){if(one('SELECT 1 FROM jobs WHERE grp=? AND uid=?',j.id,w.id))continue;const b=blocked(w,j);b?(why[b]||=[]).push(w.name):see++}return{...j,see,why,taken,full}})
    :r.u.testing?[]:q('SELECT * FROM jobs WHERE uid IS NULL').map(j=>({...j,match:match(r.u,j),taken:takenBy(j)})).filter(j=>hasRoom(r.u,j)&&eligible(r.u,j)).sort((x,y)=>y.match-x.match);
  const openIds=new Set(open.map(j=>j.id));
  // Briefs and announcements on open jobs can be read before claiming.
  const posts=q('SELECT * FROM posts ORDER BY id DESC LIMIT 2000').filter(p=>X.canSee(r.u,p)&&(a||p.uid===me||p.to_uid===me||p.job&&(jobIds.has(p.job)||openIds.has(p.job))));
  const mineRow="(SELECT id FROM board WHERE uid="+me+")";
  const board=q(`SELECT * FROM board${a?'':` WHERE kind='chat' OR uid=${me} OR (kind='challenge' AND parent IS NULL) OR (kind='ticket' AND (parent IN ${mineRow} OR uid IN (${inDept}) OR parent IN (SELECT id FROM board WHERE uid IN (${inDept}))))`} ORDER BY id DESC LIMIT 400`);
  const since=new Date(Date.now()-90*864e5).toISOString().slice(0,16);
  const events=q(`SELECT * FROM events WHERE end>=?${a?'':` AND (uid IS NULL OR uid=${me} OR uid IN (${inDept}))`} ORDER BY start`,since);
  const plans=q('SELECT * FROM plans ORDER BY due').filter(p=>a||p.dept&&p.dept===r.u.dept||p.owner===me);
  const names=Object.fromEntries(q('SELECT id,name FROM users').map(u=>[u.id,u.name]));
  s.json({today,agreementVersion:one('SELECT max(id) v FROM agreement').v,me:users.find(u=>u.id===me),users,team,names,jobs,posts,log,open,board,events,plans,projects,
    departments:q('SELECT * FROM departments ORDER BY name'),lists:M2.listsOf({one}),
    docs:q('SELECT * FROM docs ORDER BY id DESC').filter(x=>a||allowed.has(x.project)),
    applications:a||r.u.hr?q("SELECT id,name,email,note,title,skills,rec,hr_note FROM users WHERE role='applicant' ORDER BY id DESC").map(u=>({...u,files:q('SELECT id,name,at FROM app_files WHERE uid=? ORDER BY id DESC',u.id)})):null,
    audit:a?q('SELECT a.id,a.action,a.target,a.at,u.name FROM audit a LEFT JOIN users u ON u.id=a.uid ORDER BY a.id DESC LIMIT 1000'):[],
    reviews:a?q('SELECT v.uid,v.stars,v.body,v.approved,v.company,v.at,coalesce(v.name,u.name) name FROM reviews v LEFT JOIN users u ON u.id=v.uid ORDER BY v.approved,v.at DESC'):[],
    enquiries:a?q('SELECT * FROM enquiries ORDER BY done,id DESC LIMIT 300'):[],messages:a?q('SELECT * FROM messages ORDER BY id'):[],
    signatures:a?q('SELECT s.*,u.name FROM signatures s JOIN users u ON u.id=s.uid ORDER BY s.id DESC'):q('SELECT * FROM signatures WHERE uid=? ORDER BY id DESC',me),
    pay:a?{shortcode:String(setting('shortcode','')),initiator:String(setting('initiator','')),command:setting('command','BusinessPayment'),ready:!!(M.MPESA_KEY&&M.MPESA_CALLBACK_SECRET&&M.PUBLIC_API_URL),sandbox:BASE.includes('sandbox')}:null,
    settings:{topRating:setting('topRating',85),earlyHours:setting('earlyHours',0)},
    health:a?{email:emailOn,push:!!VAPID_PUBLIC,devices:one('SELECT count(*) n FROM push').n,defaultPassword:usingDefault(r.u),agreement:!!one('SELECT 1 FROM agreement'),portal:PORTAL_URL,publicApi:M.PUBLIC_API_URL||''}:null});
});
// A CV stored on Cloudinary, fetched here so the portal can preview it.
const CLOUD=`https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD||'dwcrt1wtv'}/`;
app.get('/api/application/:id/file',async(r,s)=>{if(!(r.u.role==='admin'||r.u.hr))return fail(s,'Not allowed',403);
  const u=one('SELECT note FROM users WHERE id=?',r.params.id),url=(u?.note.match(/https?:\/\/\S+/g)||[])[+r.query.n||0];
  if(!url?.startsWith(CLOUD))return fail(s,'No file to preview',404);
  try{const res=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'error'});
    if(!res.ok)return fail(s,res.status===401?'Cloudinary is blocking PDF delivery. Turn on "Allow delivery of PDF and ZIP files" in Cloudinary security settings.':'The file could not be fetched',502);
    const body=Buffer.from(await res.arrayBuffer());if(body.length>20e6)return fail(s,'File too large to preview',413);
    const type=body.subarray(0,4).toString()==='%PDF'?'application/pdf':body.subarray(1,4).toString()==='PNG'?'image/png':body[0]===0xff&&body[1]===0xd8?'image/jpeg':'application/octet-stream';
    s.set({'Content-Type':type,'X-Content-Type-Options':'nosniff'}).send(body)}catch{fail(s,'The file could not be fetched',502)}});
app.post('/api/invite',admin,async(r,s)=>{const{id,test}=r.body,u=one("SELECT * FROM users WHERE id=? AND role NOT IN ('admin','client')",Number(id)||0);if(!u)return fail(s,'No such person');
  const title=r.body.title===undefined?u.title:String(r.body.title).slice(0,100),skills=r.body.skills===undefined?u.skills:[].concat(r.body.skills).join(', ').slice(0,500);
  const t=rand(),link=PORTAL_URL+'#invite='+t;run("UPDATE users SET testing=CASE WHEN ? THEN 1 ELSE testing END,fails=CASE WHEN role='suspended' THEN 0 ELSE fails END,role='worker',title=?,skills=?,invite=?,expires=? WHERE id=?",test?1:0,title,skills,sha(t),Date.now()+1728e5,id);
  const made=test?ctx.autoTest({...u,skills},5):null;
  s.json({link,test:made,emailed:await mail(u.email,'Your Yobby portal invite',`Hi ${u.name}, set your password within 48 hours: ${link}`)})});
app.post('/api/jobs',admin,async(r,s)=>{const{project='',title,details='',start,due,pay,type='',anyone,priority='normal'}=r.body;
  const link=String(r.body.link||'').split(/\s+/).filter(Boolean),uids=[...new Set([].concat(r.body.uids??r.body.uid??[]).map(Number).filter(Boolean))],expires=r.body.expires||'';
  if(link.some(l=>!/^https?:\/\//.test(l)))return fail(s,'Links start with http:// or https://');
  if(!title||!due)return fail(s,'Title and due date required');
  if(start&&start>due)return fail(s,'The due date is before the start date');
  const workers=uids.map(id=>one("SELECT * FROM users WHERE id=? AND role='worker'",id));
  if(workers.some(u=>!u))return fail(s,'Choose active workers');
  if(workers.some(u=>u.testing))return fail(s,'Someone selected is still on their entry test');
  const today=new Date(Date.now()+108e5).toISOString().slice(0,10);
  if(project)run('INSERT OR IGNORE INTO projects(name) VALUES(?)',String(project).trim().slice(0,120));
  const slots=uids.length?1:Math.min(50,Math.max(1,Math.round(+r.body.slots)||1)),needs=[].concat(r.body.needs||[]).join(', ').slice(0,300);
  const add=uid=>{const id=Number(run('INSERT INTO jobs(uid,project,title,details,start,due,pay,assigned_at,type,link,anyone,posted,priority,expires,min_rating,opened) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      uid,String(project).trim(),title,details,start||today,due,Math.max(0,+pay||0),uid?Date.now():null,String(type),link.join('\n'),anyone&&anyone!=='0'?1:0,today,String(priority),String(expires),Math.min(100,Math.max(0,+r.body.minRating||0)),Date.now()).lastInsertRowid);
    run('UPDATE jobs SET slots=?,needs=?,grp=? WHERE id=?',slots,needs,slots>1?id:null,id);
    run('INSERT INTO job_log(job,uid,what) VALUES(?,?,?)',id,r.u.id,uid?'assigned':'posted as open');return id};
  if(!uids.length){const id=add(null),job=one('SELECT * FROM jobs WHERE id=?',id);
    s.json({ok:1,id,ids:[id]});for(const w of q("SELECT * FROM users WHERE role='worker' AND testing=0"))if(eligible(w,job))await mail(w.email,'Open job: '+title,`You can claim it at ${PORTAL_URL}`);return}
  const ids=uids.map(add);if(ids.length>1)for(const id of ids)run('UPDATE jobs SET grp=? WHERE id=?',ids[0],id);
  s.json({ok:1,id:ids[0],ids});
  for(const u of workers)await mail(u.email,'New job: '+title,`Due ${due}. Confirm receipt at ${PORTAL_URL}`)});
app.post('/api/content',admin,(r,s)=>{const{kind,item={},hidden}=r.body;
  const slug=String(item.id||item.title||item.name||'').trim(),id=item.id?slug:slug.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  if(!['project','article','job','service','member','partner','skill','stack','text'].includes(kind)||!id)return fail(s,'Give it a title or name');
  const was=one('SELECT data FROM content WHERE kind=? AND id=?',kind,id);
  run('INSERT OR REPLACE INTO content VALUES(?,?,?)',kind,id,JSON.stringify({...(was&&JSON.parse(was.data)),...item,id,hidden:!!hidden}));
  if(process.env.DEPLOY_HOOK_URL)fetch(process.env.DEPLOY_HOOK_URL,{method:'POST'}).catch(()=>console.error('Deploy hook failed'));s.json({ok:1})});
app.post('/api/me',(r,s)=>{const p=String(r.body.phone||'').replace(/\D/g,'').replace(/^0/,'254');
  if(!/^254[17]\d{8}$/.test(p))return fail(s,'Use a Safaricom number like 07XXXXXXXX');run('UPDATE users SET payinfo=? WHERE id=?',p,r.u.id);s.json({ok:1})});
app.post('/api/pay',admin,async(r,s)=>{
  const{id,uid,month,manual}=r.body;
  const rows=q("SELECT j.*,u.payinfo phone FROM jobs j JOIN users u ON u.id=j.uid WHERE j.status='approved' AND (j.id=? OR (j.uid=? AND substr(coalesce(j.submitted,j.due),1,7)=?))",id??null,uid??null,month??null);
  const j=rows.length?{...rows[0],pay:rows.reduce((n,x)=>n+x.pay,0)}:null;
  if(manual){if(!j)return fail(s,'Nothing to pay');const how=String(r.body.reference||'').trim().slice(0,100);
    for(const x of rows)run("UPDATE jobs SET status='paid',paid=1,paid_at=CURRENT_TIMESTAMP,payment=? WHERE id=?",'Paid outside the portal'+(how?': '+how:''),x.id);return s.json({ok:1})}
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
app.post('/api/events',async(r,s)=>{const{title='',start,end,url='',notes='',project=''}=r.body,weeks=Math.min(12,Math.max(1,+r.body.weeks||1)),a=r.u.role==='admin';
  const kind=a?r.body.kind:'unavailable';
  let uids=a?[...new Set([].concat(r.body.uids??r.body.uid??[]).map(Number).filter(Boolean))]:[r.u.id];
  if(!['shift','meeting','activity','deadline','unavailable'].includes(kind)||!start||!end||end<=start)return fail(s,'Check the type and times (end must be after start)');
  if((kind==='shift'||kind==='unavailable')&&!uids.length)return fail(s,'Choose who this is for');
  if(url&&!/^https:\/\//.test(url))return fail(s,'Meeting links must start with https://');
  const later=(t,i)=>new Date(Date.parse(t+':00Z')+i*6048e5).toISOString().slice(0,16);
  const dates=[...Array(weeks).keys()].map(i=>[later(start,i),later(end,i)]);
  if(kind==='shift'||kind==='unavailable'){const busy=uids.filter(uid=>dates.some(([x,y])=>one("SELECT 1 FROM events WHERE uid=? AND kind IN ('shift','unavailable') AND start<? AND end>?",uid,y,x)));
    if(busy.length)return fail(s,'Clashes with an existing shift or unavailable time for '+busy.map(id=>one('SELECT name FROM users WHERE id=?',id)?.name).join(', '))}
  const grp=uids.length>1||weeks>1?rand().slice(0,12):'';
  for(const[x,y]of dates)for(const uid of uids.length?uids:[null])run('INSERT INTO events(kind,uid,title,start,end,url,notes,project,grp) VALUES(?,?,?,?,?,?,?,?,?)',kind,uid,String(title).slice(0,120)||kind,x,y,url,String(notes).slice(0,1000),String(project).slice(0,120),grp);
  s.json({ok:1});
  const to=kind==='unavailable'?q("SELECT email FROM users WHERE role='admin'"):uids.length?uids.flatMap(id=>q('SELECT email FROM users WHERE id=?',id)):q("SELECT email FROM users WHERE role='worker'");
  for(const u of to)await mail(u.email,`${kind}: ${title||kind}`,`${start.replace('T',' ')} to ${end.replace('T',' ')} (Nairobi). ${url} ${PORTAL_URL}`)});
app.post('/api/events/delete',async(r,s)=>{const e=one('SELECT * FROM events WHERE id=?',r.body.id);
  if(!e||(r.u.role!=='admin'&&!(e.kind==='unavailable'&&e.uid===r.u.id)))return fail(s,'Not allowed',403);if(r.body.series&&e.grp&&r.u.role==='admin')run('DELETE FROM events WHERE grp=?',e.grp);else run('DELETE FROM events WHERE id=?',e.id);s.json({ok:1});
  if(e.kind!=='unavailable')for(const u of e.uid?q('SELECT email FROM users WHERE id=?',e.uid):q("SELECT email FROM users WHERE role='worker'"))await mail(u.email,'Cancelled: '+e.title,`${e.start.replace('T',' ')} is cancelled.`)});
const access=(u,p)=>u.role==='admin'||!!one('SELECT 1 FROM jobs WHERE uid=? AND project=? AND test=0',u.id,p)||!!one('SELECT 1 FROM projects x WHERE x.name=? AND (x.lead_uid=? OR EXISTS(SELECT 1 FROM project_members m WHERE m.project_id=x.id AND m.uid=?))',p,u.id,u.id);
app.post('/api/doc',admin,express.raw({type:'application/octet-stream',limit:'200mb'}),(r,s)=>{const{project,title,url='',name}=r.query;
  if(!project||!title||(url&&!/^https:\/\//.test(url)))return fail(s,'Project and title required; links must start with https://');
  let file=null;if(Buffer.isBuffer(r.body)&&name){file=Date.now()+'-'+path.basename(String(name)).replace(/[^\w.-]/g,'_');fs.writeFileSync(path.join(UPLOADS,file),r.body)}
  if(!file&&!url)return fail(s,'Add a file or a link');run('INSERT OR IGNORE INTO projects(name) VALUES(?)',project);run('INSERT INTO docs(project,title,url,file) VALUES(?,?,?,?)',project,title,url,file);s.json({ok:1})});
app.get('/api/doc/:id',(r,s)=>{const d=one('SELECT * FROM docs WHERE id=?',r.params.id);
  d?.file&&access(r.u,d.project)?s.download(path.resolve(UPLOADS,d.file)):fail(s,'Not found',404)});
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
app.post('/api/image',admin,express.raw({type:'application/octet-stream',limit:'8mb'}),(r,s)=>{const url=saveImage(r.body,r.query.name);
  if(!url)return fail(s,'Upload a PNG, JPG or WebP image');s.json({url})});
app.get('/api/push/key',(r,s)=>s.json({key:VAPID_PUBLIC||null}));
app.post('/api/push',(r,s)=>{const sub=r.body;if(!String(sub?.endpoint).startsWith('https://'))return fail(s,'Bad subscription');run('INSERT OR REPLACE INTO push VALUES(?,?,?)',sub.endpoint,r.u.id,JSON.stringify(sub));s.json({ok:1})});
app.post('/api/board',(r,s)=>{const{kind,parent=null}=r.body,body=String(r.body.body||'').trim().slice(0,2000),a=r.u.role==='admin';
  const p=parent&&one('SELECT * FROM board WHERE id=? AND parent IS NULL',parent);
  if(!body||!['chat','ticket','challenge'].includes(kind)||(parent&&(!p||p.kind!==kind||(kind==='ticket'&&!a&&p.uid!==r.u.id&&!(r.u.lead&&r.u.dept&&one('SELECT 1 FROM users WHERE id=? AND dept=?',p.uid,r.u.dept)))))||(kind==='challenge'&&!parent&&!a))return fail(s,'Not allowed');
  run('INSERT INTO board(kind,uid,parent,body) VALUES(?,?,?,?)',kind,r.u.id,parent,body);s.json({ok:1});
  if(kind==='ticket')for(const u of a?q('SELECT email FROM users WHERE id=?',p?.uid):q("SELECT email FROM users WHERE role='admin'"))mail(u.email,'Support ticket update',body)});
app.post('/api/board/update',(r,s)=>{const{id,status,points}=r.body,x=one('SELECT * FROM board WHERE id=?',id),a=r.u.role==='admin';
  if(x&&status==='closed'&&x.kind==='ticket'&&(a||x.uid===r.u.id))run("UPDATE board SET status='closed' WHERE id=?",id);
  else if(x&&a&&x.kind==='challenge'&&x.parent)run('UPDATE board SET points=? WHERE id=?',Math.min(100,Math.max(0,+points||0)),id);
  else return fail(s,'Not allowed');s.json({ok:1})});
app.post('/api/claim',(r,s)=>{const j=one('SELECT * FROM jobs WHERE id=? AND uid IS NULL',r.body.id);
  if(r.u.role!=='worker'||r.u.testing||!j||!hasRoom(r.u,j)||!eligible(r.u,j))return fail(s,'This job is no longer open to you');let id=j.id;
  if(j.slots>1||j.grp===j.id){id=Number(run(`INSERT INTO jobs(uid,assigned_at,grp,${COPY}) SELECT ?,?,id,${COPY} FROM jobs WHERE id=?`,r.u.id,Date.now(),j.id).lastInsertRowid);copyBriefs(j.id,id)}
  else run('UPDATE jobs SET uid=?,assigned_at=? WHERE id=? AND uid IS NULL',r.u.id,Date.now(),j.id);
  run('INSERT INTO job_log(job,uid,what) VALUES(?,?,?)',id,r.u.id,'claimed');s.json({ok:1,id})});
// Let more people work on a job that already exists, including one somebody has claimed.
app.post('/api/job/share',admin,async(r,s)=>{const j=one('SELECT * FROM jobs WHERE id=? AND test=0',r.body.id);if(!j)return fail(s,'No such job');
  let t=j.uid?one('SELECT * FROM jobs WHERE id=? AND uid IS NULL',j.grp):j;
  const group=t?t.id:j.grp,taken=group?one('SELECT count(*) n FROM jobs WHERE grp=? AND uid IS NOT NULL',group).n:j.uid?1:0;
  const people=Math.min(50,Math.round(+r.body.people)||0);if(people<=taken)return fail(s,`${taken} already on it. Enter a higher total`);
  const anyone=r.body.claim==='skills'?0:1,needs=[].concat(r.body.needs||[]).join(', ').slice(0,300);
  if(!t){const id=Number(run(`INSERT INTO jobs(uid,${COPY}) SELECT NULL,${COPY} FROM jobs WHERE id=?`,j.id).lastInsertRowid);copyBriefs(j.id,id);
    run('UPDATE jobs SET grp=? WHERE id=? OR id=? OR grp=?',id,id,j.id,j.grp??j.id);t={id}}
  run('UPDATE jobs SET slots=?,grp=id,anyone=?,needs=?,opened=?,expires=\'\',min_rating=0 WHERE id=?',people,anyone,needs,Date.now(),t.id);
  run('INSERT INTO job_log(job,uid,what) VALUES(?,?,?)',j.id,r.u.id,`opened to ${people} people`);s.json({ok:1,id:t.id});
  const job=one('SELECT * FROM jobs WHERE id=?',t.id);
  for(const w of q("SELECT * FROM users WHERE role='worker' AND testing=0"))if(hasRoom(w,job)&&eligible(w,job))await mail(w.email,'Open job: '+job.title,`You can claim it at ${PORTAL_URL}`)});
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
app.post('/api/dept',admin,(r,s)=>{if(r.body.lead)run('UPDATE users SET public=1 WHERE id=? AND lead=0',r.body.id);run('UPDATE users SET dept=?,lead=? WHERE id=?',String(r.body.dept||''),r.body.lead?1:0,r.body.id);s.json({ok:1})});
app.post('/api/price',admin,(r,s)=>{const pay=Math.round(+r.body.pay);if(!(pay>0))return fail(s,'Enter a price above 0');
  if(!run("UPDATE jobs SET pay=?,needs_price=0 WHERE id=? AND test=0 AND status NOT IN ('paying','paid')",pay,r.body.id).changes)return fail(s,'This job cannot be priced');s.json({ok:1})});
app.post('/api/lead/job',async(r,s)=>{const{uid,project='',title,details='',due}=r.body;
  const w=r.u.lead&&r.u.dept&&one("SELECT * FROM users WHERE id=? AND role='worker' AND testing=0 AND dept=?",+uid,r.u.dept);
  if(!w||!title||!due)return fail(s,'Choose someone in your department, a title and a due date');
  // Only admin sets pay. A lead cannot use a new project name to open that project's documents.
  if(project&&!one('SELECT 1 FROM projects p WHERE p.name=? AND (p.dept=? OR p.lead_uid=? OR EXISTS(SELECT 1 FROM jobs j JOIN users u ON u.id=j.uid WHERE j.project=p.name AND j.test=0 AND u.dept=?))',project,r.u.dept,r.u.id,r.u.dept))return fail(s,'Choose a project your department works on, or leave it empty');
  const today=new Date(Date.now()+108e5).toISOString().slice(0,10);
  const id=Number(run('INSERT INTO jobs(uid,project,title,details,start,due,pay,assigned_at,needs_price,posted,type) VALUES(?,?,?,?,?,?,0,?,1,?,?)',w.id,project,title,details,today,due,Date.now(),today,String(r.body.type||'')).lastInsertRowid);
  run('INSERT INTO job_log(job,uid,what) VALUES(?,?,?)',id,r.u.id,'assigned by team lead');s.json({ok:1,id});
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
app.post('/api/job/update',admin,(r,s)=>{const j=one('SELECT * FROM jobs WHERE id=?',r.body.id);if(!j)return fail(s,'No such job');
  const b={...j,...r.body},link=String(b.link||'').split(/\s+/).filter(Boolean);
  if(!b.title||!b.due||link.some(l=>!/^https?:\/\//.test(l)))return fail(s,'Title and due date required; links start with http');
  const locked=j.paid||j.status==='paying',pay=locked||j.test?j.pay:Math.max(0,+b.pay||0);
  if(b.project)run('INSERT OR IGNORE INTO projects(name) VALUES(?)',String(b.project));
  run('UPDATE jobs SET title=?,details=?,start=?,due=?,link=?,project=?,type=?,priority=?,expires=?,pay=?,anyone=?,min_rating=?,needs_price=CASE WHEN ?>0 THEN 0 ELSE needs_price END WHERE id=?',
    b.title,b.details||'',b.start||b.due,b.due,link.join('\n'),b.project||'',b.type||'',b.priority||'normal',b.expires||'',pay,+b.anyone?1:0,Math.min(100,Math.max(0,+(r.body.minRating??j.min_rating)||0)),pay,j.id);
  if(!j.uid){const slots=Math.min(50,Math.max(1,Math.round(+b.slots)||1));run('UPDATE jobs SET slots=?,needs=?,grp=CASE WHEN ?>1 OR grp=id THEN id END WHERE id=?',slots,[].concat(b.needs||[]).join(', ').slice(0,300),slots,j.id);
    // changes to the listing reach the people who have not submitted yet
    run("UPDATE jobs SET (title,details,start,due,pay,type,link,priority,project)=(SELECT title,details,start,due,pay,type,link,priority,project FROM jobs WHERE id=?) WHERE grp=? AND uid IS NOT NULL AND status IN ('assigned','received','started')",j.id,j.id)}
  s.json({ok:1})});
app.post('/api/job/delete',admin,(r,s)=>{const j=one('SELECT * FROM jobs WHERE id=?',r.body.id);
  if(!j||j.paid||j.status==='paying')return fail(s,'Paid jobs are kept for your records');for(const p of q('SELECT file FROM posts WHERE job=?',j.id))if(!one('SELECT 1 FROM posts WHERE file=? AND job IS NOT ?',p.file,j.id))removeUpload(p.file);
  const heir=one('SELECT min(id) id FROM jobs WHERE grp=? AND id!=?',j.id,j.id).id;if(heir)run('UPDATE jobs SET grp=? WHERE grp=? AND id!=?',heir,j.id,j.id);for(const t of ['posts','job_log','sent'])run(`DELETE FROM ${t} WHERE job=?`,j.id);run('DELETE FROM jobs WHERE id=?',j.id);s.json({ok:1})});
app.post('/api/lead/approve',async(r,s)=>{const j=one("SELECT * FROM jobs WHERE id=? AND status='submitted'",r.body.id);
  if(!j||j.uid===r.u.id||!leads(r.u,j.id))return fail(s,'You cannot review this job',403);run('UPDATE jobs SET lead_ok=1 WHERE id=?',j.id);run('INSERT INTO job_log(job,uid,what) VALUES(?,?,?)',j.id,r.u.id,'approved by team lead');s.json({ok:1});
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
  if(to==='approved'){const late=Math.max(0,(Date.parse(j.submitted)-Date.parse(j.due))/864e5);const own=r.body.score===''||r.body.score==null?NaN:+r.body.score;
    run('UPDATE jobs SET score=? WHERE id=?',a&&own>=0&&own<=100?Math.round(own):Math.max(40,100-late*10-j.revisions*5),id)}
  if(to==='changes')run('UPDATE jobs SET revisions=revisions+1,lead_ok=0 WHERE id=?',id);
  if(to==='paid')run('UPDATE jobs SET paid_at=CURRENT_TIMESTAMP WHERE id=?',id);
  run('INSERT INTO job_log(job,uid,what) VALUES(?,?,?)',id,r.u.id,{received:'confirmed receipt',started:'started work',submitted:'submitted for review',approved:'approved',changes:'asked for changes',paid:'marked paid',reset:'payment reset'}[to]);
  const note={submitted:'is ready for review',approved:'was approved',changes:'needs changes',paid:'was marked paid'}[to];
  s.json({ok:1});
  if(note)for(const u of to==='submitted'?q("SELECT email FROM users WHERE role='admin' OR (role='worker' AND lead=1 AND id!=? AND dept!='' AND dept=(SELECT dept FROM users WHERE id=?))",j.uid,j.uid):q('SELECT email FROM users WHERE id=?',j.uid))
    await mail(u.email,`Job "${j.title}" ${note}`,`Open the portal: ${PORTAL_URL}`)});
const mine=(r,job)=>!job||r.u.role==='admin'||leads(r.u,job)||!!one('SELECT 1 FROM jobs WHERE id=? AND uid=?',job,r.u.id);
const openJob=(u,id)=>{const j=u.role==='worker'&&!u.testing&&one('SELECT * FROM jobs WHERE id=? AND uid IS NULL',id);return!!j&&hasRoom(u,j)&&eligible(u,j)};
// Who may be written to on a job: its worker, their lead, admins, and anyone who has asked there.
const canReceive=(job,id)=>{const u=one('SELECT * FROM users WHERE id=?',id);return!!u&&(u.role==='admin'||!job||leads(u,job)||!!one('SELECT 1 FROM jobs WHERE id=? AND uid=?',job,u.id)||!!one('SELECT 1 FROM posts WHERE job=? AND uid=?',job,u.id))};
app.post('/api/post',express.raw({type:'application/octet-stream',limit:'200mb'}),(r,s)=>{const{job=null,kind='report',body='',name}=r.query;
  const a=r.u.role==='admin',asking=kind==='comment'&&job&&!mine(r,job)&&openJob(r.u,job);
  if(!mine(r,job)&&!asking)return fail(s,'Not your job',403);let file=null,to=kind==='comment'&&job?Number(r.query.to)||null:null;
  if(asking)to=one("SELECT id FROM users WHERE role='admin'").id; // a question before claiming stays private
  else if(to&&!canReceive(job,to))return fail(s,'That person is not on this job');
  if(Buffer.isBuffer(r.body)&&name){file=Date.now()+'-'+path.basename(String(name)).replace(/[^\w.-]/g,'_');fs.writeFileSync(path.join(UPLOADS,file),r.body)}
  const add=id=>run('INSERT INTO posts(uid,job,kind,body,file,to_uid) VALUES(?,?,?,?,?,?)',r.u.id,id,kind,body,file,to);add(job);
  const group=a&&job&&!to&&(kind==='brief'||r.query.all)?q('SELECT j.id,j.uid FROM jobs j JOIN jobs me ON me.id=? WHERE j.id!=me.id AND j.uid IS NOT NULL AND j.grp=me.grp',job):[];
  // a brief reaches copies of a listing; "everyone on this job" reaches every person in the group
  if(kind!=='brief'||one('SELECT 1 FROM jobs WHERE id=? AND uid IS NULL',job))for(const c of group)add(c.id);
  s.json({ok:1});
  if(kind==='comment'&&job){const who=to?q('SELECT email FROM users WHERE id=?',to):a?q('SELECT DISTINCT u.email FROM users u JOIN jobs j ON j.uid=u.id WHERE j.id IN ('+[Number(job),...group.map(x=>x.id)].map(Number).join(',')+')'):q("SELECT email FROM users WHERE role='admin'");
    for(const u of who)mail(u.email,'New message on job '+job,`${body}\n${PORTAL_URL}`)}});
app.get('/api/file/:id',(r,s)=>{const p=one('SELECT * FROM posts WHERE id=?',r.params.id);
  p?.file&&X.canSee(r.u,p)&&(r.u.role==='admin'||p.uid===r.u.id||(p.job&&mine(r,p.job))||(p.kind==='brief'&&r.u.role==='worker'&&!r.u.testing&&(j=>j&&hasRoom(r.u,j)&&eligible(r.u,j))(one('SELECT * FROM jobs WHERE id=? AND uid IS NULL',p.job))))?s.download(path.resolve(UPLOADS,p.file)):fail(s,'Not found',404)});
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
app.use((e,r,s,n)=>{if(s.headersSent)return n(e);const big=e.type==='entity.too.large';if(!big)console.error(e);
  fail(s,big?'That file is too large':'Something went wrong on the server',big?413:500)});
app.listen(process.env.PORT||4000,()=>console.log('Yobby API up'));
