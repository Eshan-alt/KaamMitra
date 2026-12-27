import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import app from '../worker/index.js'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_market.sql','utf8'))
const DB={prepare(sql){return {bind(...args){const s=db.prepare(sql);return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>s.run(...args)}}}},batch:xs=>xs.map(x=>x.all())}
const origin='https://market.example'
const cookies={}
async function call(user,path,body,method=body?'POST':'GET',status=200){
 const r=await app.fetch(new Request(origin+'/api/'+path,{method,body:JSON.stringify(body),headers:{origin,cookie:cookies[user]||''}}),{DB})
 const v=await r.json()
 assert.equal(r.status,status,path+' '+r.status+' '+(v?.message||''))
 if(r.headers.has('set-cookie'))cookies[user]=r.headers.get('set-cookie').split(';')[0]
 return v
}
const password=crypto.randomUUID()
for(const userType of ['worker','employer']){
 await call(userType,'register',{username:userType,userType,password,email:userType+'@example.org',fullName:'Test '+userType,location:'Delhi',phone:'919999999999',primarySkill:'electrical'},'POST',201)
 await call(userType,'logout',{})
 await call(userType,'login',{username:userType,password})
}
const w='worker',e='employer'
const job=await call(e,'jobs',{title:'Install electrical fittings',description:'Install fittings for four rooms',category:'electrical',wage:'500',location:'Delhi'},'POST',201)
for(const mode of ['workers','jobs'])assert.equal((await call('','discover?mode='+mode+'&q=electrical&city=delhi')).items.length,1)
await call(w,'jobs/1/apply',{},'POST',201)
assert.equal((await call('','jobs/1')).applications.length,0)
assert.equal((await call(e,'employers/dashboard')).jobs[0].applications.length,1)
assert.equal((await call(w,'workers/dashboard')).applications.length,1)
await call(w,'applications/1',{status:'accepted'},'PATCH',403)
await call(e,'applications/1',{status:'accepted'},'PATCH')
assert.ok((await call(w,'jobs/1')).job.employer.phone)
assert.ok(!(await call('','workers/1')).user.phone)
assert.ok((await call(e,'workers/1')).user.phone)
await call(e,'applications/1',{status:'completed'},'PATCH')
await call(e,'ratings',{workerId:1,rating:5},'POST',201)
await call(w,'conversations',{participantId:2},'POST',201)
await call(w,'conversations/1/messages',{content:'Hello'},'POST',201)
assert.equal((await call(e,'conversations'))[0].unreadCount,1)
assert.equal((await call(e,'conversations/1')).messages[0].content,'Hello')
assert.ok((await call(e,'notifications')).unread)
await call(e,'jobs/1',{isActive:false},'PATCH')
assert.equal((await call('','discover?mode=jobs')).items.length,0)
console.log('Marketplace integration checks passed')
