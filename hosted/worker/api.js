const enc=new TextEncoder(), hex=a=>Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,'0')).join('')
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
const digest=async s=>hex(await crypto.subtle.digest("SHA-256",enc.encode(s)))
async function password(s,salt){
 const key=await crypto.subtle.importKey("raw",enc.encode(s),"PBKDF2",false,["deriveBits"])
 return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:100000,hash:"SHA-256"},key,256))
}
function check(ok,status=400,message='Check your input'){if(!ok)throw new Response(JSON.stringify({message}),{status,headers:{'content-type':'application/json','cache-control':'no-store'}})}
const json=(v,status=200,headers={})=>Response.json(v,{status,headers:{'cache-control':'no-store',...headers}})
const profile='id,fullName,userType,location,createdAt'
const cookie=(value,seconds)=>({'Set-Cookie':'__Host-km='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+seconds})
async function api(req,db,url){
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args)
 const one=(...a)=>stmt(...a).first(), all=async(...a)=>(await stmt(...a).all()).results, run=(...a)=>stmt(...a).run()
 const method=req.method, p=url.pathname.slice(4), route=method+' '+p, q=url.searchParams
 const now=Date.now()
 if(route==='GET /ready')return json({ready:!!await one('SELECT count(*) AS n FROM users')})
 const raw=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-km=([0-9a-f]{64})(?:;|$)/)?.[1]
 const token=raw?await digest(raw):''
 const self='id,username,fullName,userType,location,phone,email,createdAt'
 const me=token?await one('SELECT '+self+' FROM users WHERE id=(SELECT userId FROM sessions WHERE token=? AND expires>?)',token,now):null
 if(route==='GET /user')return json(me)
 let b={}
 if(method!=='GET'){
  check(req.headers.get('origin')===url.origin,403)
  const content=await req.text()
  check(content.length<=16000,413)
  if(content){try{b=JSON.parse(content)}catch{check(false)}}
  check(b&&typeof b==='object')
  const auth=['/register','/login'].includes(p)
  const bucket=await digest((req.headers.get('cf-connecting-ip')||'local')+':'+(me?.id||0)+':'+(auth?'auth':'writes')+':'+Math.floor(now/600000))
  const counter=await one('INSERT INTO limits VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,now+600000)
  check(counter.hits<=(auth?20:150),429,'Too many attempts. Try again in ten minutes.')
  if(now%20===0)await db.batch([stmt('DELETE FROM limits WHERE expires<?',now),stmt('DELETE FROM sessions WHERE expires<?',now)])
 }
 function field(k,min=1,max=120){const v=b[k];check(typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max);return v.trim()}
 if(route==='POST /logout'){if(token)await run('DELETE FROM sessions WHERE token=?',token);return json(null,200,cookie('',0))}
 if(route==='POST /register'||route==='POST /login'){
  const name=field('username',3,32).toLowerCase()
  check(/^[a-z0-9_]+$/.test(name)&&typeof b.password==='string'&&b.password.length<=128)
  let id
  if(p==='/register'){
   check(b.password.length>=12&&['worker','employer'].includes(b.userType))
   const email=field('email',5,254).toLowerCase(),phone=field('phone',8,16),salt=random()
   check(/^\S+@\S+\.\S+$/.test(email)&&/^\+?[1-9]\d{7,14}$/.test(phone))
   const u=await one('INSERT INTO users(username,fullName,email,phone,location,userType,primarySkill,salt,hash) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING id',name,field('fullName',2,100),email,phone,field('location',2),b.userType,b.userType==='worker'?field('primarySkill',2,80):null,salt,await password(b.password,salt))
   check(u,409,'Username or email is already in use');id=u.id
  }else{
   const u=await one('SELECT id,salt,hash FROM users WHERE username=?',name)
   const value=await password(b.password,u?.salt||random())
   check(u&&u.hash===value,401,'Incorrect username or password');id=u.id
  }
  const sid=random()
  await run('INSERT INTO sessions VALUES(?,?,?)',await digest(sid),id,now+604800000)
  return json(await one('SELECT '+self+' FROM users WHERE id=?',id),p==='/register'?201:200,cookie(sid,604800))
 }
 const role=r=>check(me?.userType===r,403,'Account type required: '+r)
 const notify=(id,msg,type='application')=>stmt('INSERT INTO notifications(userId,message,type) VALUES(?,?,?)',id,msg,type)
 if(route==='GET /discover'){
  const mode=q.get('mode'),term=q.get('q')||'',city=q.get('city')||'',page=Number(q.get('page')||0)
  check(['jobs','workers'].includes(mode)&&term.length<=80&&city.length<=80&&Number.isInteger(page)&&page>=0&&page<10001)
  const base=mode==='jobs'?"SELECT id,title,category,location,wage AS detail,duration FROM jobs WHERE isActive=1 AND instr(lower(category||' '||title),lower(?))":"SELECT id,fullName AS title,primarySkill AS category,location FROM users WHERE userType='worker' AND isAvailable=1 AND instr(lower(primarySkill||' '||fullName),lower(?))"
  const items=await all(base+' AND instr(lower(location),lower(?)) ORDER BY id DESC LIMIT 13 OFFSET ?',term,city,page*12)
  return json({items:items.slice(0,12),more:items.length>12})
 }
 if(route==='GET /jobs')return json(await all('SELECT * FROM jobs WHERE isActive=1 ORDER BY id DESC LIMIT 100'))
 const [,kind,number,action]=p.split('/'),id=Number(number)
 const apps=async (test,...args)=>(await all('SELECT a.*,u.fullName,u.location FROM applications a JOIN users u ON u.id=a.workerId JOIN jobs j ON j.id=a.jobId WHERE '+test+' ORDER BY a.id DESC',...args)).map(a=>({...a,worker:{id:a.workerId,fullName:a.fullName,location:a.location}}))
 const workerData=async uid=>{
  const u=await one("SELECT "+profile+",primarySkill,isAvailable FROM users WHERE id=? AND userType='worker'",uid)
  check(u,404,'Worker unavailable')
  const ratings=await all('SELECT * FROM ratings WHERE workerId=? ORDER BY id DESC',uid)
  const totalRatings=ratings.length
  return {user:u,ratings,profile:{userId:uid,primarySkill:u.primarySkill,isAvailable:!!u.isAvailable,totalRatings,averageRating:totalRatings?ratings.reduce((a,v)=>a+v.rating,0)/totalRatings:0}}
 }
 if(method==='GET'&&kind==='workers'&&id){
  const w=await workerData(id)
  if(me?.userType==='employer'){
   const link=await one("SELECT jobId,status FROM applications JOIN jobs ON jobs.id=jobId WHERE employerId=? AND workerId=? AND status IN ('accepted','completed') ORDER BY status DESC LIMIT 1",me.id,id)
   if(link)w.user.phone=(await one('SELECT phone FROM users WHERE id=?',id)).phone
   if(link?.status==='completed')w.eligibleJobId=link.jobId
  }
  return json(w)
 }
 if(method==='GET'&&kind==='jobs'&&id){
  const job=await one('SELECT * FROM jobs WHERE id=?',id)
  check(job,404,'Job unavailable')
  const applications=me?await apps('j.id=? AND (j.employerId=? OR a.workerId=?)',id,me.id,me.id):[]
  const contact=applications.some(a=>['accepted','completed'].includes(a.status))
  job.employer=await one('SELECT '+profile+(contact?',phone':'')+' FROM users WHERE id=?',job.employerId)
  return json({job,applications})
 }
 check(me,401,'Please log in')
 if(route==='GET /workers/dashboard'){
  role('worker')
  const data=await workerData(me.id)
  data.applications=(await all('SELECT a.id AS aid,a.appliedAt,a.status,j.* FROM applications a JOIN jobs j ON a.jobId=j.id WHERE a.workerId=? ORDER BY a.id DESC',me.id)).map(({aid,appliedAt,status,...job})=>({id:aid,appliedAt,status,job}))
  return json(data)
 }
 if(route==='PATCH /workers/profile/availability'){
  role('worker');check(typeof b.isAvailable==='boolean')
  await run('UPDATE users SET isAvailable=? WHERE id=?',+b.isAvailable,me.id);return json({isAvailable:b.isAvailable})
 }
 if(route==='GET /employers/dashboard'){
  role('employer')
  const jobs=await all('SELECT * FROM jobs WHERE employerId=? ORDER BY id DESC',me.id)
  const list=await apps('j.employerId=?',me.id)
  return json({jobs:jobs.map(j=>({...j,isActive:!!j.isActive,applications:list.filter(a=>a.jobId===j.id)}))})
 }
 if(route==='POST /jobs'){
  role('employer')
  return json(await one('INSERT INTO jobs(employerId,title,description,location,category,wage,duration) VALUES(?,?,?,?,?,?,?) RETURNING *',me.id,field('title',5),field('description',20,5000),field('location',3),field('category',2,80),field('wage',1,80),b.duration?field('duration'):''),201)
 }
 if(method==='PATCH'&&kind==='jobs'&&id){
  role('employer');check(typeof b.isActive==='boolean')
  const job=await one('UPDATE jobs SET isActive=? WHERE id=? AND employerId=? RETURNING *',+b.isActive,id,me.id);check(job,403);return json(job)
 }
 if(method==='POST'&&kind==='jobs'&&id&&action==='apply'){
  role('worker')
  const job=await one('SELECT * FROM jobs WHERE id=? AND isActive=1',id);check(job,409,'Listing is closed')
  const app=await one('INSERT INTO applications(jobId,workerId) SELECT id,? FROM jobs WHERE id=? AND isActive=1 ON CONFLICT DO NOTHING RETURNING *',me.id,id)
  check(app,409,'Already applied or closed')
  await notify(job.employerId,me.fullName+' applied for '+job.title).run()
  return json(app,201)
 }
 if(method==='PATCH'&&kind==='applications'&&id){
  role('employer');check(['pending','accepted','rejected','completed'].includes(b.status))
  const a=await one('UPDATE applications SET status=? WHERE id=? AND jobId IN (SELECT id FROM jobs WHERE employerId=?) RETURNING *',b.status,id,me.id)
  check(a,403);await notify(a.workerId,'Application #'+id+' is now '+b.status).run();return json(a)
 }
 if(route==='POST /ratings'){
  role('employer');check(Number.isInteger(b.rating)&&b.rating>=1&&b.rating<=5)
  const r=await one("INSERT INTO ratings(jobId,workerId,employerId,rating,comment) SELECT jobId,workerId,employerId,?,? FROM applications JOIN jobs ON jobs.id=jobId WHERE workerId=? AND employerId=? AND status='completed' LIMIT 1 ON CONFLICT DO NOTHING RETURNING *",b.rating,b.comment?field('comment',1,1000):'',Number(b.workerId),me.id)
  check(r,409,'A completed job is required. Only one review per worker.');return json(r,201)
 }
 if(route==='GET /notifications'){
  const items=await all('SELECT * FROM notifications WHERE userId=? ORDER BY id DESC LIMIT 40',me.id)
  return json({items,unread:items.filter(v=>!v.readAt).length})
 }
 if(method==='PATCH'&&kind==='notifications'&&id){
  await run('UPDATE notifications SET readAt=CURRENT_TIMESTAMP WHERE userId=? AND id=?',me.id,id);return json({ok:true})
 }
 if(route==='GET /search/users'){
  const term=q.get('query')||'',type=q.get('userType')
  check(term.trim().length>=2&&term.length<=80)
  return json(await all('SELECT '+profile+' FROM users WHERE id<>? AND instr(lower(fullName),lower(?)) AND (? IS NULL OR userType=?) LIMIT 20',me.id,term,type,type))
 }
 if(route==='POST /conversations'){
  const other=Number(b.participantId)
  check(Number.isInteger(other)&&other!==me.id&&await one('SELECT id FROM users WHERE id=?',other))
  const pair=[me.id,other].sort((a,b)=>a-b)
  if(b.jobId)check(await one('SELECT id FROM jobs WHERE id=? AND employerId IN (?,?)',Number(b.jobId),...pair))
  await run('INSERT OR IGNORE INTO conversations(participant1Id,participant2Id,jobId) VALUES(?,?,?)',...pair,b.jobId?Number(b.jobId):null)
  return json(await one('SELECT * FROM conversations WHERE participant1Id=? AND participant2Id=?',...pair),201)
 }
 if(route==='GET /conversations'){
  const rows=await all('SELECT c.*,u.id AS uid,u.fullName,u.location,u.userType,m.content,m.senderId,m.sentAt,(SELECT count(*) FROM messages WHERE conversationId=c.id AND senderId<>? AND readAt IS NULL) AS unreadCount FROM conversations c JOIN users u ON u.id=CASE WHEN c.participant1Id=? THEN c.participant2Id ELSE c.participant1Id END LEFT JOIN messages m ON m.id=(SELECT max(id) FROM messages WHERE conversationId=c.id) WHERE ? IN(c.participant1Id,c.participant2Id) ORDER BY c.lastMessageAt DESC LIMIT 100',me.id,me.id,me.id)
  return json(rows.map(({uid,fullName,location,userType,content,senderId,sentAt,...r})=>({...r,otherParticipant:{id:uid,fullName,location,userType},lastMessage:content?{content,senderId,sentAt}:null})))
 }
 if(kind==='conversations'&&id){
  const conversation=await one('SELECT * FROM conversations WHERE id=? AND ? IN(participant1Id,participant2Id)',id,me.id)
  check(conversation,403)
  const other=conversation.participant1Id===me.id?conversation.participant2Id:conversation.participant1Id
  if(method==='POST'&&action==='messages'){
   const result=await db.batch([stmt('INSERT INTO messages(conversationId,senderId,content) VALUES(?,?,?) RETURNING *',id,me.id,field('content',1,2000)),stmt('UPDATE conversations SET lastMessageAt=CURRENT_TIMESTAMP WHERE id=?',id),notify(other,'New message from '+me.fullName,'message')])
   return json(result[0].results[0],201)
  }
  if(method==='GET'||method==='PATCH'){
   await run('UPDATE messages SET readAt=CURRENT_TIMESTAMP WHERE conversationId=? AND senderId<>? AND readAt IS NULL',id,me.id)
   if(method==='PATCH')return json({ok:true})
   const messages=await all('SELECT * FROM messages WHERE conversationId=? ORDER BY id DESC LIMIT 250',id)
   return json({conversation,otherParticipant:await one('SELECT '+profile+' FROM users WHERE id=?',other),messages:messages.reverse()})
  }
 }
 if(method==='PATCH'&&kind==='messages'&&id){
  await run('UPDATE messages SET readAt=CURRENT_TIMESTAMP WHERE id=? AND senderId<>? AND conversationId IN (SELECT id FROM conversations WHERE ? IN(participant1Id,participant2Id))',id,me.id,me.id)
  return json({ok:true})
 }
 check(false,404,'Unknown endpoint')
}
export default {async fetch(request,env){
 const url=new URL(request.url)
 if(url.pathname.startsWith('/api/')){
  try{return await api(request,env.DB,url)}
  catch(e){if(e instanceof Response)return e;console.error('Request failed',e.name);return json({message:'Service temporarily unavailable'},503)}
 }
 const [type,content]=assets[url.pathname]||assets['/']
 const binary=type==='image/webp'
 return new Response(binary?Uint8Array.from(atob(content),s=>s.charCodeAt(0)):content,{headers:{'Content-Type':type,'Cache-Control':type.startsWith('text/html')?'no-cache':'public,max-age=3600','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}})
}}
