// CVs kept in the database, private replies, and live project monitoring (traffic, uptime, app figures).
const crypto=require('crypto'),express=require('express');

function setup(db){
  db.exec(`CREATE TABLE IF NOT EXISTS app_files(id INTEGER PRIMARY KEY,uid INTEGER,name TEXT,data BLOB,at TEXT DEFAULT CURRENT_TIMESTAMP);
  CREATE TABLE IF NOT EXISTS hits(project_id INTEGER,day TEXT,visitor TEXT,path TEXT,views INTEGER DEFAULT 1,PRIMARY KEY(project_id,day,visitor,path));
  CREATE TABLE IF NOT EXISTS checks(project_id INTEGER,at INTEGER,ok INTEGER,code INTEGER,ms INTEGER);
  CREATE INDEX IF NOT EXISTS checks_p ON checks(project_id,at);
  CREATE TABLE IF NOT EXISTS metrics(project_id INTEGER,name TEXT,value REAL,at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(project_id,name));`);
  for(const c of ['posts ADD COLUMN to_uid INTEGER','project_notes ADD COLUMN to_uid INTEGER',"projects ADD COLUMN monitor_url TEXT DEFAULT ''",'projects ADD COLUMN track_key TEXT','projects ADD COLUMN track_secret TEXT'])try{db.exec('ALTER TABLE '+c)}catch{}
}
// A message addressed to one person is seen by the sender, that person and admins only.
const canSee=(u,x)=>!x.to_uid||u.role==='admin'||x.uid===u.id||x.to_uid===u.id;

const day=(back=0)=>new Date(Date.now()+108e5-back*864e5).toISOString().slice(0,10); // Nairobi
const FILE=[['%PDF','pdf'],['PK\x03\x04','docx'],['\xd0\xcf\x11\xe0','doc'],['\x89PNG','png'],['\xff\xd8\xff','jpg']];

const TRACKER=`(function(){var s=document.currentScript;if(!s)return;var k=s.getAttribute('data-key'),u=s.src.replace(/track\\.js.*$/,'track'),last;
function send(){var p=location.pathname;if(p===last)return;last=p;try{navigator.sendBeacon(u,JSON.stringify({k:k,p:p}))}catch(e){}}
var push=history.pushState;history.pushState=function(){push.apply(this,arguments);setTimeout(send)};addEventListener('popstate',send);send()})();`;

// Everything here is open to the public, so it comes before sign-in.
function publicRoutes(app,{q,run,one,fail,limit,sha,rand}){
  const keys=new Map(); // one-time permission to attach a CV to the application just sent
  const uploadKey=uid=>{const k=rand();for(const[x,v]of keys)if(v.until<Date.now())keys.delete(x);keys.set(k,{uid,until:Date.now()+9e5});return k};
  app.post('/api/apply/file',limit,express.raw({type:'application/octet-stream',limit:'8mb'}),(r,s)=>{const t=keys.get(String(r.query.key));keys.delete(String(r.query.key));
    if(!t||t.until<Date.now())return fail(s,'Send the application again');
    const b=r.body,head=Buffer.isBuffer(b)?b.subarray(0,4).toString('latin1'):'',ext=FILE.find(([m])=>head.startsWith(m))?.[1];
    if(!ext)return fail(s,'Attach a PDF, Word document or picture');
    const name=(String(r.query.name||'cv').replace(/\.\w+$/,'').replace(/[^\w -]/g,'_').slice(0,60)||'cv')+'.'+ext;
    if(t.uid){run('INSERT INTO app_files(uid,name,data) VALUES(?,?,?)',t.uid,name,b);
      run('DELETE FROM app_files WHERE uid=? AND id NOT IN (SELECT id FROM app_files WHERE uid=? ORDER BY id DESC LIMIT 5)',t.uid,t.uid)}
    s.json({ok:1})});

  app.get('/api/track.js',(r,s)=>s.set({'Content-Type':'text/javascript','Cache-Control':'public,max-age=3600','Cross-Origin-Resource-Policy':'cross-origin'}).send(TRACKER));
  const seen=new Map();
  app.post('/api/track',express.text({type:'*/*',limit:'2kb'}),(r,s)=>{s.sendStatus(204);
    const now=Date.now(),recent=(seen.get(r.ip)||[]).filter(t=>t>now-6e4);if(recent.length>=60)return;if(seen.size>5000)seen.clear();seen.set(r.ip,[...recent,now]);
    let b;try{b=typeof r.body==='string'?JSON.parse(r.body):r.body}catch{return}
    const p=b?.k&&one('SELECT id FROM projects WHERE track_key=?',String(b.k));if(!p)return;
    const visitor=sha(one("SELECT value FROM settings WHERE name='salt'").value+day()+r.ip+(r.headers['user-agent']||'')).slice(0,16);
    let path=String(b.p||'/').split('?')[0].slice(0,120);
    if(one('SELECT count(*) n FROM hits WHERE project_id=? AND day=? AND visitor=?',p.id,day(),visitor).n>=30)path='(other)';
    run('INSERT INTO hits(project_id,day,visitor,path) VALUES(?,?,?,?) ON CONFLICT DO UPDATE SET views=views+1',p.id,day(),visitor,path)});
  // For a project's own server: {"secret":"…","metrics":{"users":120,"orders":8}}
  app.post('/api/metrics',(r,s)=>{const p=r.body?.secret&&one('SELECT id FROM projects WHERE track_secret=?',String(r.body.secret));if(!p)return fail(s,'Unknown secret',403);
    let n=0;for(const[k,v]of Object.entries(r.body.metrics||{}).slice(0,20)){const value=Number(v);if(!Number.isFinite(value))continue;n++;
      run('INSERT INTO metrics(project_id,name,value) VALUES(?,?,?) ON CONFLICT DO UPDATE SET value=excluded.value,at=CURRENT_TIMESTAMP',p.id,String(k).slice(0,40),value)}
    run('DELETE FROM metrics WHERE project_id=? AND name NOT IN (SELECT name FROM metrics WHERE project_id=? ORDER BY at DESC LIMIT 30)',p.id,p.id);
    s.json({ok:1,saved:n})});
  return uploadKey;
}

function monitor({q,run,one}){
  async function check(p){if(!/^https?:\/\//.test(p.monitor_url||''))return;const start=Date.now();let code=0;
    try{const res=await fetch(p.monitor_url,{signal:AbortSignal.timeout(10000),headers:{'User-Agent':'YobbyMonitor/1'}});code=res.status;await res.body?.cancel()}catch{}
    run('INSERT INTO checks VALUES(?,?,?,?,?)',p.id,start,code>0&&code<400?1:0,code,Date.now()-start)}
  const all=async()=>{await Promise.all(q("SELECT * FROM projects WHERE monitor_url!='' AND status!='archived'").map(check));
    run('DELETE FROM checks WHERE at<?',Date.now()-30*864e5);run('DELETE FROM hits WHERE day<?',day(400))};
  setTimeout(all,10000).unref();setInterval(all,3e5).unref();
  return check;
}

function routes(app,{q,run,one,fail,admin,rand,REAL,progress}){
  const check=monitor({q,run,one});
  app.get('/api/application/file/:id',(r,s)=>{if(!(r.u.role==='admin'||r.u.hr))return fail(s,'Not allowed',403);
    const f=one('SELECT * FROM app_files WHERE id=?',r.params.id);if(!f)return fail(s,'Not found',404);
    s.set({'Content-Type':f.name.endsWith('.pdf')?'application/pdf':'application/octet-stream','X-Content-Type-Options':'nosniff','Content-Disposition':`attachment; filename="${f.name}"`}).send(Buffer.from(f.data))});

  // The command centre: real figures only.
  app.get('/api/command',(r,s)=>{if(!['admin','worker'].includes(r.u.role))return fail(s,'Not allowed',403);const a=r.u.role==='admin',today=day();
    const mine=p=>a||p.lead_uid===r.u.id||!!one('SELECT 1 FROM project_members WHERE project_id=? AND uid=?',p.id,r.u.id)||!!one('SELECT 1 FROM jobs WHERE uid=? AND project=? AND test=0',r.u.id,p.name)||!!(r.u.lead&&r.u.dept&&r.u.dept===p.dept);
    if(a)for(const p of q('SELECT id FROM projects WHERE track_key IS NULL OR track_secret IS NULL'))run('UPDATE projects SET track_key=?,track_secret=? WHERE id=?',rand().slice(0,20),rand(),p.id);
    const sum=(id,from)=>one('SELECT coalesce(sum(views),0) views,count(DISTINCT day||visitor) visitors FROM hits WHERE project_id=? AND day>=?',id,from);
    const up=(id,since)=>one('SELECT round(avg(ok)*100,1) p FROM checks WHERE project_id=? AND at>?',id,since).p;
    const projects=q("SELECT * FROM projects WHERE status!='archived' ORDER BY name").filter(mine).map(p=>{
      const series=Array.from({length:14},(_,i)=>{const d=day(13-i),x=one('SELECT coalesce(sum(views),0) views,count(DISTINCT visitor) visitors FROM hits WHERE project_id=? AND day=?',p.id,d);return{day:d,...x}});
      const react=one('SELECT coalesce(sum(liked),0) likes,round(avg(nullif(stars,0)),1) rating,count(nullif(stars,0)) votes FROM reactions WHERE project=?',p.content_id||'');
      return{id:p.id,name:p.name,status:p.status,monitor_url:p.monitor_url,links:p.links,...progress(p.name),
        openJobs:one("SELECT count(*) n FROM jobs WHERE project=? AND test=0 AND status NOT IN ('approved','paying','paid') AND "+REAL,p.name).n,
        overdue:one("SELECT count(*) n FROM jobs WHERE project=? AND test=0 AND uid IS NOT NULL AND due<? AND status IN ('assigned','received','started')",p.name,today).n,
        people:one('SELECT count(*) n FROM (SELECT uid FROM project_members WHERE project_id=? UNION SELECT uid FROM jobs WHERE project=? AND uid IS NOT NULL)',p.id,p.name).n,
        ...react,week:sum(p.id,day(6)),month:sum(p.id,day(29)),series,
        pages:q('SELECT path,sum(views) views FROM hits WHERE project_id=? AND day>=? GROUP BY path ORDER BY views DESC LIMIT 8',p.id,day(29)),
        last:one('SELECT at,ok,code,ms FROM checks WHERE project_id=? ORDER BY at DESC LIMIT 1',p.id)||null,day1:up(p.id,Date.now()-864e5),day30:up(p.id,Date.now()-30*864e5),
        metrics:q('SELECT name,value,at FROM metrics WHERE project_id=? ORDER BY name',p.id),
        ...(a?{key:p.track_key,secret:p.track_secret}:{})}});
    s.json({projects})});
  app.post('/api/command/setup',admin,async(r,s)=>{const url=String(r.body.url||'').trim().slice(0,300),p=one('SELECT * FROM projects WHERE id=?',r.body.id);
    if(!p)return fail(s,'No such project');if(url&&!/^https?:\/\/\S+$/.test(url))return fail(s,'The address starts with http:// or https://');
    run('UPDATE projects SET monitor_url=? WHERE id=?',url,p.id);if(url!==p.monitor_url)run('DELETE FROM checks WHERE project_id=?',p.id);
    await check({...p,monitor_url:url});s.json({ok:1})});
  app.post('/api/command/check',admin,async(r,s)=>{const p=one('SELECT * FROM projects WHERE id=?',r.body.id);if(!p?.monitor_url)return fail(s,'Add the live address first');await check(p);s.json({ok:1})});
}
module.exports={setup,canSee,publicRoutes,routes};
