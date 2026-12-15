'use client'
import {useState,useEffect,useRef} from 'react'
import {Globe2,Gamepad2,Music2,Palette,Shuffle,Plus,Search,Menu,Paperclip,Smile,Send,LockKeyhole,Link2,X,Hash,MessageCircle,Download,Check,LogOut,MessagesSquare} from 'lucide-react'
const base=['General','Gaming','Music','Art & Design','Random'].map((name,i)=>({name,id:name,dm:false,Icon:[Globe2,Gamepad2,Music2,Palette,Shuffle][i]}))
const prompts=['Say hello','What’s playing?','How’s it going?']
const reactions=['👋','😀','😂','😍','🥹','🙌','🔥','❤️','👍','💯','🎉','✨','😎','😅','🤔','🐸','😭','🤣','🙏','👏','💀','👀','😴','🥳']
function bytes(n:number){let i=0;while(n>=1024){i++;n/=1024}return +n.toFixed(1)+' '+['B','KB','MB','GB','TB'][i]}
async function api(room:string,op='',data?:any,extra:any={}){
 const r=await fetch('/api/chat?'+new URLSearchParams({room,op,...extra}),data===undefined?{cache:'no-store'}:{method:'POST',headers:{'x-ripple':'1'},body:data instanceof Blob?data:JSON.stringify(data)})
 const out:any=await r.json().catch(()=>null)
 if(!r.ok||!out)throw Error(out?.error||'Could not connect. Please retry.')
 return out
}
export default function Page(){
 const [room,setRoom]=useState('General'),[all,setAll]=useState<any[]>(base),[items,setItems]=useState<any[]>([]),[me,setMe]=useState(''),[signed,setSigned]=useState(false),[ready,setReady]=useState(false)
 const [modal,show]=useState(''),[mobile,menu]=useState(false),[query,search]=useState(''),[text,write]=useState(''),[file,attach]=useState<File|null>(null),[gif,pick]=useState(0),[busy,status]=useState(''),[error,warn]=useState(''),[more,setMore]=useState(false),[copied,copy]=useState(false)
 const box=useRef<HTMLDivElement>(null),input=useRef<HTMLTextAreaElement>(null),upload=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDialogElement>(null),current=useRef(room),seq=useRef(0)
 const active=all.find(x=>x.id===room)||{name:room.startsWith('dm-')?'Private chat':room,Icon:Hash,dm:room.startsWith('dm-')}
 const Icon=active.Icon||Hash
 const [target,setTarget]=useState(''),[invite,setInvite]=useState('')
 const pending=useRef('')
 async function join(name=''){
  await api('General','init',{})
  const result=await api('General','join',{handle:name})
  setMe(result.handle);await refresh()
  return result.handle
 }
 async function direct(name=''){
  try{
   warn('')
   const handle=me||await join()
   setTarget(name);setInvite(location.origin+'/#@'+handle)
   show('New message')
  }catch(e:any){warn(e.message)}
 }
 async function refresh(first=false,force=false){
  const id=current.current,n=++seq.current
  try{
   const d=await api(id)
   if(n!==seq.current||current.current!==id)return
   setSigned(d.signed);setMe(d.self||'');setAll([...base,...d.rooms]);setReady(true)
   const el=box.current,scroll=first||force||!el||el.scrollHeight-el.clientHeight-el.scrollTop<90
   setItems(old=>first?d.items:[...old.filter(m=>m.id<d.items[0]?.id),...d.items])
   if(first)setMore(d.items.length===50)
   if(scroll)requestAnimationFrame(()=>{if(el)el.scrollTop=el.scrollHeight})
   warn(v=>v.startsWith('Could not connect')?'':v)
  }catch(e:any){if(n===seq.current){warn(e.message);if(id!=='General'&&first&&e.message.startsWith('Room unavailable'))go('General')}}
 }
 function go(id:string){
  if(busy)return
  menu(false);show('');search('');warn('')
  if(current.current!==id){write('');pick(0);attach(null);setItems([]);setMore(false);current.current=id;setRoom(id);setReady(false)}
  location.hash=encodeURIComponent(id);refresh(true)
 }
 useEffect(()=>{
  const nav=()=>{
   const hash=decodeURIComponent(location.hash.slice(1)||'General')
   if(/^@[a-z0-9_]{3,24}$/i.test(hash)){
    setTarget(hash.slice(1));refresh(true);show('Chat invitation')
   }else go(hash)
  }
  nav();window.addEventListener('hashchange',nav)
  const t=setInterval(()=>{if(!document.hidden)refresh()},4000)
  return()=>{clearInterval(t);window.removeEventListener('hashchange',nav)}
 },[])
 useEffect(()=>{if(modal)dialog.current?.showModal();else dialog.current?.close()},[modal])
 function allow(next=''){if(!me){pending.current=next;show('Choose a username');return false}return true}
 async function send(){
  if(busy||(!text.trim()&&!gif&&!file))return
  status('Sending…');warn('')
  let extra:any={},parts:any[]=[]
  try{
   if(!me)await join()
   if(file){
    extra=await api(room,'start',{})
    const step=Math.max(8*1024*1024,Math.ceil(file.size/9999))
    for(let p=0;p<file.size||p===0;p+=step){
     status('Uploading '+Math.floor(100*p/Math.max(file.size,1))+'%')
     for(let retry=0;;retry++){
      try{parts.push(await api(room,'part',file.slice(p,p+step),{...extra,part:parts.length+1}));break}
      catch(e){if(retry>=2)throw e}
     }
    }
   }
   await api(room,'send',{text,gif,filename:file?.name,parts,upload:extra.upload},extra.key?{key:extra.key}:{})
   write('');attach(null);pick(0);await refresh(false,true)
  }catch(e:any){warn(e.message);if(extra.key)api(room,'abort',{},extra).catch(()=>{})}
  finally{status('')}
 }
 async function submit(e:any){
  e.preventDefault()
  const name=e.target.elements.entry.value
  try{
   if(modal==='Change username'){
    const d=await api(room,'rename',{handle:name})
    setMe(d.handle);setInvite(location.origin+'/#@'+d.handle);await refresh();show(pending.current);pending.current=''
   }else if(modal==='Choose a username'){await join(name);show(pending.current)}
   else {if(!me)await join();const d=await api(room,'new',{name,dm:modal!=='New room'});go(d.id)}
   warn('')
  }catch(e:any){warn(e.message)}
 }
 const shared=items.filter(m=>m.file&&/\.gif$/i.test(m.filename)&&m.size<20000000)
 const gifURL=(key:string)=>'/api/chat?'+new URLSearchParams({room,file:key,show:'1'})
 const visible=all.filter(x=>x.name.toLowerCase().includes(query.trim().toLowerCase()))
 function list(dm:boolean){return visible.filter(x=>!!x.dm===dm).map(r=>{
  const Mark=r.Icon||Hash
  return <button className={'room '+(r.id===room?'selected':'')} key={r.id} onClick={()=>go(r.id)}>{dm?<span className="avatar">{r.name[0]}</span>:<Mark size={20}/>}<span>{r.name}</span></button>
 })}
 return <main>
 {mobile&&<button className="shade" aria-label="Close navigation" onClick={()=>menu(false)}/>}
 <aside className={mobile?'open':''}>
 <div className="brand"><MessagesSquare color="#245ef1" size={32}/>Ripple<button className="mobile" aria-label="Close" onClick={()=>menu(false)}><X/></button></div>
 <label className="find"><Search size={19}/><input placeholder="Search chats" value={query} onChange={e=>search(e.target.value)}/></label>
 <nav>{[false,true].map(dm=><section key={String(dm)}><h3>{dm?'Direct messages':'Public rooms'}<button aria-label={dm?'New message':'New room'} onClick={()=>dm?direct():show('New room')}><Plus size={19}/></button></h3>
 {list(dm)}{!list(dm).length&&(query?<small>No matching chats</small>:<button className="start" onClick={()=>direct()}><MessageCircle size={19}/>Start a conversation</button>)}</section>)}</nav>
 <footer><span className="avatar">{me?me[0]:'G'}</span><div><b>{me||'Guest'}</b><small>{me?'@'+me:'Browsing publicly'}</small></div><button onClick={()=>{pending.current='';warn('');show(me?'Change username':'Choose a username')}}>{me?'Edit name':'Set name'}</button>{signed&&me&&<a href="/signout-with-chatgpt?return_to=/" aria-label="Sign out"><LogOut size={18}/></a>}</footer>
 </aside>
 <article>
 <header><button aria-label="Chats" className="mobile" onClick={()=>menu(true)}><Menu/></button><span className="badge">{active.dm?<LockKeyhole/>:<Icon/>}</span><div><strong>{active.name}</strong><small>{active.dm?'Direct message':'Public room'}</small></div>
 {!active.dm&&<button className="share" aria-label="Copy room link" onClick={async()=>{try{await navigator.clipboard.writeText(location.href);copy(true);setTimeout(()=>copy(false),1800)}catch{show('Room link')}}}>{copied?<Check size={18}/>:<Link2 size={18}/>}<span>{copied?'Copied':'Share room'}</span></button>}</header>
 <div ref={box} className="feed">
 {!items.length&&<div className="welcome">
 <span className="intro">{active.dm?<LockKeyhole size={34}/>:<Icon size={36}/>}</span>
 <h1>{active.dm?'Chat with @':'Welcome to '}{active.name}{active.dm?'':'!'}</h1>
 <p>{active.dm?'Only you two can see this conversation.':'Anyone can read this room. Be the first to say hello!'}</p>
 <div className="prompts">{prompts.map((p,i)=><button key={p} onClick={()=>{write(['Hello everyone!','What’s everyone listening to?','How’s it going?'][i]);input.current?.focus()}}>{p}</button>)}</div>
 </div>}
 {more&&<button className="older" onClick={async()=>{try{const d=await api(room,'',undefined,{before:items[0].id});if(current.current!==room)return;const el=box.current!,h=el.scrollHeight;setItems(old=>[...d.items,...old]);setMore(d.items.length===50);requestAnimationFrame(()=>el.scrollTop+=el.scrollHeight-h)}catch(e:any){warn(e.message)}}}>Earlier messages</button>}
 {items.map(m=>{
 const url='/api/chat?'+new URLSearchParams({room,file:m.file})
 return <div className="msg" key={m.id}><span className="avatar">{m.handle[0]}</span><div><b>{m.handle}</b> <time>{new Date(m.stamp).toLocaleString([],{dateStyle:'short',timeStyle:'short'})}</time>
 {m.body&&<p>{m.body}</p>}{m.gif&&<img alt="Reaction GIF" src={gifURL(m.reaction)}/>}
 {m.file&&<>{/\.(gif|png|jpe?g|webp)$/i.test(m.filename)&&m.size<20000000&&<img loading="lazy" src={url+'&show=1'} alt={m.filename}/>}<a className="file" href={url} download={m.filename}><Download size={18}/>{m.filename} · {bytes(m.size)}</a></>}</div></div>
 })}
 </div>
 <div className="bottom">
 {error&&!modal&&<button role="alert" onClick={()=>warn('')}>{error} ×</button>}
 <div className="composer">
 {(file||gif>0)&&<button disabled={!!busy} className="file" onClick={()=>{pick(0);attach(null)}}>{file?file.name+' · '+bytes(file.size):<img width="80" src={gifURL(shared.find(m=>m.id===gif)?.file)} alt="Selected GIF"/>}<X size={16}/></button>}
 <div className="bar">
 <input hidden type="file" ref={upload} onChange={e=>{attach(e.target.files?.[0]||null);pick(0);e.target.value=''}}/>
 <button disabled={!!busy} aria-label="Attach file" onClick={()=>{upload.current!.accept='';upload.current!.click()}}><Paperclip size={22}/></button>
 <textarea disabled={!!busy} ref={input} maxLength={4000} rows={1} placeholder={'Message '+(active.dm?'@':'#')+active.name} value={text} onChange={e=>write(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&matchMedia('(pointer:fine)').matches){e.preventDefault();send()}}}/>
 <button disabled={!!busy} aria-label="Choose GIF" onClick={()=>show('GIFs')}><b className="gif">GIF</b></button>
 <button disabled={!!busy} aria-label="Emoji" onClick={()=>show('Emoji')}><Smile size={22}/></button>
 <button className="send" aria-label="Send" disabled={!!busy||!ready} onClick={send}><Send size={20}/></button></div></div>
 <small>{busy||(active.dm?'Private to you and @'+active.name+(signed?'':' · Saved in this browser'):me?'Posting publicly as @'+me:<>Chat as a guest or <button onClick={()=>allow()}>choose a username</button></>)}</small>
 </div>
 </article>
 <dialog ref={dialog} onCancel={()=>show('')}><h2>{modal}<button aria-label="Close" onClick={()=>show('')}><X/></button></h2>
 {modal==='Room link'?<input readOnly value={location.href} onFocus={e=>e.target.select()}/>:modal==='GIFs'?<><p>Share a GIF from your device or reuse one from this conversation.</p><button className="primary" onClick={()=>{show('');upload.current!.accept='image/gif';upload.current!.click()}}>Choose a GIF</button><div className="gifs">{shared.map(m=><button key={m.id} onClick={()=>{pick(m.id);attach(null);show('')}}><img alt={m.filename} src={gifURL(m.file)}/></button>)}</div></>:modal==='Emoji'?<div className="emojis">{reactions.map(x=><button key={x} onClick={()=>{write(text+x);show('');input.current?.focus()}}>{x}</button>)}</div>:<form key={modal} onSubmit={submit}>
 {modal==='New message'&&<><p>Share this link so someone can message you directly. Anyone with the link can start their own chat with you.</p>
 <button className="change" type="button" onClick={()=>{pending.current='New message';warn('');show('Change username')}}>Change username</button>
 <input aria-label="Your chat link"  readOnly onFocus={e=>e.target.select()} value={invite}/>
 <button className="primary" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(invite);copy(true);setTimeout(()=>copy(false),1800)}catch{warn('Select and copy the link above.')}}}>{copied?'Copied':'Copy chat link'}</button>
 <hr/></>}
 <p>{modal==='New room'?'Everyone can read this room and its files.':modal==='New message'?'Or enter someone’s Ripple username.':modal==='Chat invitation'?'Start a private conversation with @'+target+'?':modal==='Change username'?'Use 3–24 letters, numbers or underscores. Your chats stay here. Share your new link after changing names. Your old name can be claimed by someone else.':'Pick a name using 3–24 letters, numbers or underscores.'}</p>
 {modal!=='Chat invitation'&&<input required name="entry" defaultValue={modal==='Change username'?me:''} placeholder={modal==='New room'?'Room name':'Username'}/>}
 {modal==='Chat invitation'&&<input name="entry" type="hidden" value={target}/>}
 <button className={modal==='New message'?'secondary':'primary'}>{modal==='New message'||modal==='Chat invitation'?'Start chat':modal==='Change username'?'Save name':'Continue'}</button>
 {!signed&&<small className="notice">Guest chats stay linked to this browser. Clearing cookies removes your access.</small>}
 </form>}
 {error&&<p role="alert">{error}</p>}</dialog>
 </main>
}
