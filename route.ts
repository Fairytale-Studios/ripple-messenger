import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
const defaults=['General','Gaming','Music','Art & Design','Random']
const reply=(data:any,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private,no-store'}})
const fail=(error='Unavailable')=>reply({error},400)
export async function GET(req:Request){
 const db=env.DB!,bucket=env.BUCKET!,user=await getChatGPTUser(),token=req.headers.get('cookie')?.match(/(?:^|; *)__Host-ripple=([a-f0-9]{64})(?:;|$)/)?.[1]
 const uid=user?.userId||(token?'guest:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(x=>x.toString(16).padStart(2,'0')).join(''):'')
 const q=new URL(req.url).searchParams,room=q.get('room')||'General'
 const sql=(s:string,...values:any[])=>db.prepare(s).bind(...values)
 const post=req.method==='POST',op=q.get('op')
 if(post&&op==='init'&&req.headers.get('x-ripple')==='1'){
  await req.text()
  const res=reply({ok:true})
  if(!uid){
   const key=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,'0')).join('')
   res.headers.append('Set-Cookie','__Host-ripple='+key+'; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=31536000')
  }
  return res
 }
 if(post&&(!uid||req.headers.get('x-ripple')!=='1')){if(Number(req.headers.get('content-length'))<8192)await req.text();return fail('Allow cookies for this site to chat as a guest.')}
 const self=uid?await sql('select handle from people where id=?',uid).first<string>('handle'):null
 if(post&&op==='rename'&&self){
  const handle=String((await req.json() as any).handle||'').trim().toLowerCase()
  if(!/^[a-z0-9_]{3,24}$/.test(handle))return fail('Use 3–24 letters, digits or underscores.')
  const result=await sql('update or ignore people set handle=? where id=?',handle,uid).run()
  return result.meta.changes?reply({handle}):fail('That name is taken.')
 }
 if(post&&op==='join'){
  const requested=String((await req.json() as any).handle||'').trim().toLowerCase()
  if(self)return reply({handle:self})
  const handle=requested||'guest_'+crypto.randomUUID().slice(0,8)
  if(!/^[a-z0-9_]{3,24}$/.test(handle))return fail('Use 3–24 letters, digits or underscores.')
  await sql('insert or ignore into people values(?,?)',uid,handle).run()
  return (await sql('select id from people where handle=?',handle).first('id'))===uid?reply({handle}):fail('That name is taken.')
 }
 if(post&&!self)return fail('Choose your username first.')
 if(post&&op==='new'){
  let {name,dm}=await req.json() as any
  name=String(name).trim()
  if(dm){
   const other=await sql('select id from people where handle=?',name.toLowerCase().replace(/^@/,'')).first<string>('id')
   if(!other||other===uid)return fail('Enter another Ripple user’s exact username.')
   const [a,b]=[uid,other].sort()
   const id='dm-'+[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([a,b]))))].map(x=>x.toString(16).padStart(2,'0')).join('')
   await sql("insert or ignore into rooms values(?,'',?,?)",id,a,b).run()
   return reply({id})
  }
  if(!/^[\p{L}\p{N} _-]{1,32}$/u.test(name)||defaults.some(n=>n.toLowerCase()===name.toLowerCase()))return fail('Pick a unique room name up to 32 letters or numbers.')
  const id='room-'+name.toLowerCase()
  if(!(await sql('insert or ignore into rooms values(?,?,null,null)',id,name).run()).meta.changes)return fail('Room already exists.')
  return reply({id})
 }
 if(!defaults.includes(room)&&!await sql('select id from rooms where id=? and (a is null or a=? or b=?)',room,uid,uid).first())return fail('Room unavailable in this browser.')
 if(!post){
  const file=q.get('file')
  if(file){
   const entry=await sql('select filename from messages where room=? and file=?',room,file).first<any>()
   if(!entry)return fail()
   const obj=await bucket.get(file,{range:req.headers})
   if(!obj)return fail('Missing file')
   const type:any={gif:'image/gif',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'}
   const mime=type[entry.filename.split('.').pop().toLowerCase()]
   const inline=q.has('show')&&typeof mime==='string'
   const h=new Headers({'Cache-Control':'private,no-store','Content-Security-Policy':"default-src 'none'; sandbox",'X-Content-Type-Options':'nosniff','Content-Type':inline?mime:'application/octet-stream','Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(entry.filename).replace(/'/g,'%27'),'Accept-Ranges':'bytes'})
   const range:any=obj.range
   if(range?.offset!=null&&req.headers.has('range')){
    h.set('Content-Range',`bytes ${range.offset}-${range.offset+range.length-1}/${obj.size}`)
    return new Response(obj.body,{status:206,headers:h})
   }
   return new Response(obj.body,{headers:h})
  }
  const before=Number(q.get('before'))||Number.MAX_SAFE_INTEGER
  const items=(await sql('select m.id,body,stamp,filename,file,size,gif,handle,(select r.file from messages r where r.id=m.gif and r.room=m.room) reaction from messages m join people p on p.id=m.author where room=? and m.id<? order by m.id desc limit 50',room,before).all()).results.reverse()
  const rooms=(await sql('select r.id,coalesce(p.handle,r.name) name,r.a is not null dm from rooms r left join people p on p.id=case when r.a=? then r.b else r.a end where r.a is null or r.a=? or r.b=? order by name',uid,uid,uid).all()).results
  return reply({signed:!!user,self,rooms,items})
 }
 const prefix=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid)))).join('-')+'/'+encodeURIComponent(room)+'/'
 const file=q.get('key')||''
 if(file&&!file.startsWith(prefix))return fail()
 if(op==='start'){
  await req.text()
  const key=prefix+crypto.randomUUID()
  const up=await bucket.createMultipartUpload(key)
  return reply({key,upload:up.uploadId})
 }
 if(op==='part'||op==='abort'){
  const up=bucket.resumeMultipartUpload(file,q.get('upload')!)
  if(op==='abort'){await req.text();await up.abort();return reply({})}
  return reply(await up.uploadPart(Number(q.get('part')),req.body!))
 }
 const {text,gif,filename,parts,upload}=await req.json() as any
 const body=String(text||'').trim()
 if(body.length>4000||(!body&&!file&&!gif))return fail('Enter a message up to 4,000 characters.')
 if(gif&&(!Number.isInteger(gif)||gif<1||!await sql("select id from messages where id=? and room=? and lower(filename) like '%.gif'",gif,room).first()))return fail()
 if(Number(await sql('select count(*) n from messages where author=? and stamp>?',uid,Date.now()-60000).first('n'))>=45)return fail('Slow down and try again in a minute.')
 let size=null
 if(file){
  if(typeof filename!=='string'||!filename||filename.length>512)return fail('Invalid filename')
  size=(await bucket.resumeMultipartUpload(file,upload).complete(parts)).size
 }
 await sql('insert into messages(room,author,body,stamp,file,size,filename,gif) values(?,?,?,?,?,?,?,?)',room,uid,body,Date.now(),file||null,size,file?filename:null,gif||null).run()
 return reply({ok:true})
}
export const POST=GET
