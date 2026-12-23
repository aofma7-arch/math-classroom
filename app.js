const el=id=>document.getElementById(id);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const message=text=>el('admin-status').textContent=text;
const entryMessage=text=>(el('entry-status')||el('admin-status')).textContent=text;
const MAX_FILE_BYTES=20*1024*1024;
const CHUNK_BYTES=600*1024;
let entries=[], editing=null, backend=null, admin=false, saving=false;
const labels={notices:'공지',schedule:'일정',files:'자료'};
function itemView(item){
 const box=node('article',undefined,'item');box.append(node('h3',item.title),node('p',item.date+(item.place?' · '+item.place:''),'meta'));
 if(item.text)box.append(node('p',item.text,'bodytext'));
 if(item.kind==='files'&&item.filename&&(item.data||item.fileId)){
  const ext=item.filename.includes('.')?item.filename.split('.').pop().toUpperCase():'파일';
  const title=item.filename+' · '+ext+' 받기';
  if(item.fileId){
   const button=node('button',title,'download');button.type='button';
   const status=node('p','','meta');status.setAttribute('role','status');
   button.onclick=async()=>{
    button.disabled=true;status.textContent='다운로드 준비 중…';
    try{
     const blob=await backend.download(item,(done,total)=>{status.textContent='파일 불러오는 중 '+done+'/'+total});
     const url=URL.createObjectURL(blob);
     const link=document.createElement('a');link.href=url;link.download=item.filename;
     document.body.append(link);link.click();link.remove();
     setTimeout(()=>URL.revokeObjectURL(url),60000);
     status.textContent='파일 다운로드를 시작했습니다.';
    }catch(e){status.textContent='다운로드 실패 · '+e.message}
    finally{button.disabled=false}
   };
   box.append(button,status);
  }else{
   const link=node('a',title,'download');
   link.href='data:application/octet-stream;base64,'+item.data;link.download=item.filename;box.append(link);
  }
 }
 return box
}
function fill(id,items,empty){
 const target=el(id);target.replaceChildren();
 if(!items.length)target.append(node('p',empty,'empty'));
 else items.forEach(item=>target.append(itemView(item)));
}
function render(){
 const sorted=[...entries].sort((a,b)=>b.date.localeCompare(a.date));
 fill('today-list',sorted.filter(x=>x.kind==='files'&&x.date===today()),'자료 준비 중');
 fill('file-list',sorted.filter(x=>x.kind==='files'),'자료 준비 중');
 fill('notice-list',sorted.filter(x=>x.kind==='notices'),'등록된 공지가 없습니다.');
 fill('schedule-list',sorted.filter(x=>x.kind==='schedule').reverse(),'공개된 일정이 없습니다.');
 const counts={
  materials:entries.filter(item=>item.kind==='files'&&item.date===today()).length,
  downloads:entries.filter(item=>item.kind==='files').length,
  notices:entries.filter(item=>item.kind==='notices').length,
  schedule:entries.filter(item=>item.kind==='schedule').length
 };
 document.querySelectorAll('[data-folder-count]').forEach(badge=>{
  const count=counts[badge.dataset.folderCount]||0;
  badge.hidden=count===0;
  badge.textContent=count+'개';
 });
 if(admin)renderEditor();
}
const initial=window.CLASSROOM_CONTENT||{notices:[],schedule:[],files:[]};
for(const kind of Object.keys(labels))for(const item of initial[kind]||[])entries.push({...item,kind});
el('settings-toggle').onclick=()=>{const open=el('settings').hidden;el('settings').hidden=!open;el('settings-toggle').setAttribute('aria-expanded',String(open));if(open)el('settings').scrollIntoView({block:'nearest'})};
el('close-settings').onclick=()=>{el('settings').hidden=true;el('settings-toggle').setAttribute('aria-expanded','false');el('settings-toggle').focus()};
el('search').onsubmit=e=>{
 e.preventDefault();const q=el('query').value.trim().toLowerCase(),out=el('results');out.replaceChildren();if(!q)return;
 const matches=entries.filter(x=>[x.title,x.text,x.date,x.place,x.filename].join(' ').toLowerCase().includes(q));
 if(!matches.length)out.append(node('p','일치하는 항목이 없습니다.','status'));else matches.forEach(x=>out.append(itemView(x)));
};
function fields(){
 const k=el('kind').value;el('place-field').hidden=k!=='schedule';el('place').required=k==='schedule';
 el('file-field').hidden=k!=='files';el('text-field').hidden=k==='files';
}
function reset(){
 editing=null;el('entry-form').reset();el('kind').disabled=false;el('entry-date').value=today();
 el('form-title').textContent='새 항목 등록';el('cancel').hidden=true;fields();
}
el('kind').onchange=fields;el('cancel').onclick=()=>{if(!saving){reset();entryMessage('')}};
el('file').addEventListener('change',()=>{
 const file=el('file').files[0];
 if(!file){entryMessage('');return}
 const size=(file.size/1024/1024).toFixed(2)+'MB';
 entryMessage(file.size>MAX_FILE_BYTES?'파일이 너무 큽니다. 최대 20MB입니다.':file.name+' ('+size+') 선택됨');
});
function renderEditor(){
 const list=el('edit-list');list.replaceChildren();
 if(!entries.length)list.append(node('p','등록된 항목이 없습니다.','help'));
 entries.forEach(item=>{
  const row=node('div',undefined,'editrow'),actions=node('div',undefined,'toolbar');
  const edit=node('button','수정'),del=node('button','삭제');edit.type=del.type='button';
  edit.onclick=()=>{
   if(saving)return;
   editing=item;el('kind').value=item.kind;el('kind').disabled=true;el('entry-name').value=item.title;
   el('entry-date').value=item.date;el('place').value=item.place||'';el('entry-text').value=item.text||'';
   el('file').value='';el('cancel').hidden=false;el('form-title').textContent='항목 수정';fields();el('entry-name').focus();
  };
  del.onclick=async()=>{
   if(saving)return;
   if(!confirm('공개된 항목을 삭제할까요?'))return;
   saving=true;del.disabled=true;
   try{await backend.remove(item);reset();entryMessage('삭제했습니다.')}catch(e){entryMessage('삭제 실패 · '+e.message)}
   finally{saving=false;del.disabled=false}
  };
  actions.append(edit,del);row.append(node('span',labels[item.kind]+' · '+item.title),actions);list.append(row);
 });
}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)}
function fromBase64(data){return Uint8Array.from(atob(data),char=>char.charCodeAt(0))}
el('entry-form').onsubmit=async e=>{
 e.preventDefault();if(!admin||!backend||saving)return;
 const kind=el('kind').value,item={kind,title:el('entry-name').value.trim(),date:el('entry-date').value,
  text:kind==='files'?'':el('entry-text').value.trim(),place:kind==='schedule'?el('place').value.trim():'',
  filename:'',data:''};
 if(!item.title||(kind==='schedule'&&!item.place))return;
 const old=editing,submit=e.submitter||el('entry-form').querySelector('[type=submit]');
 const file=kind==='files'?el('file').files[0]:null;
 saving=true;submit.disabled=true;entryMessage('저장 준비 중…');
 try{
  if(kind==='files'){
   if(file){
    if(file.size===0)throw Error('빈 파일은 등록할 수 없습니다.');
    if(file.size>MAX_FILE_BYTES)throw Error('파일은 20MB 이하로 선택해 주세요.');
    if(file.name.length>255)throw Error('파일 이름을 255자 이내로 줄여 주세요.');
    item.filename=file.name;
   }else if(old){
    item.filename=old.filename;item.data=old.data||'';
    if(old.fileId)Object.assign(item,{fileId:old.fileId,chunkCount:old.chunkCount,fileSize:old.fileSize});
   }
   else throw Error('첨부 파일을 선택해 주세요.');
  }
  await backend.save(old,item,file,(done,total)=>entryMessage('파일 업로드 중 '+done+'/'+total+' ('+Math.round(done/total*100)+'%)'));
  reset();entryMessage('공개 저장했습니다.');
 }catch(e){entryMessage('저장 실패 · '+e.message)}finally{saving=false;submit.disabled=false}
};
async function initialize(){
 if(!window.CLASSROOM_FIREBASE_CONFIG){
  el('login').disabled=true;message('Google 로그인은 Firebase 설정 후 사용할 수 있습니다.');return;
 }
 try{
  const base='https://www.gstatic.com/firebasejs/13.5.1/';
  const [appSdk,authSdk,dbSdk]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
  const app=appSdk.initializeApp(window.CLASSROOM_FIREBASE_CONFIG),auth=authSdk.getAuth(app),db=dbSdk.getFirestore(app);
  const collection=dbSdk.collection(db,document.body.dataset.collection||'entries');
  const entryRef=id=>dbSdk.doc(collection,id);
  const chunkRef=(ref,fileId,index)=>dbSdk.doc(dbSdk.collection(ref,'chunks'),fileId+'_'+index);
  async function cleanChunks(ref,attachment){
   if(!attachment?.fileId)return;
   try{
    const batch=dbSdk.writeBatch(db);
    for(let i=0;i<attachment.chunkCount;i++)batch.delete(chunkRef(ref,attachment.fileId,i));
    await batch.commit();
   }catch(error){console.warn('첨부 파일 정리 실패',error.message)}
  }
  backend={
   save:async(old,item,file,progress)=>{
    const ref=old?entryRef(old.id):dbSdk.doc(collection);
    let staged=null;
    try{
     if(file&&file.size<=CHUNK_BYTES){
      item.data=base64(new Uint8Array(await file.arrayBuffer()));
      progress(1,1);
     }else if(file){
      staged={fileId:dbSdk.doc(collection).id,chunkCount:Math.ceil(file.size/CHUNK_BYTES),fileSize:file.size};
      Object.assign(item,staged);
      for(let offset=0;offset<staged.chunkCount;offset+=4){
       const end=Math.min(offset+4,staged.chunkCount);
       const batch=dbSdk.writeBatch(db);
       for(let i=offset;i<end;i++){
        const bytes=new Uint8Array(await file.slice(i*CHUNK_BYTES,(i+1)*CHUNK_BYTES).arrayBuffer());
        batch.set(chunkRef(ref,staged.fileId,i),{fileId:staged.fileId,index:i,data:base64(bytes)});
       }
       await batch.commit();progress(end,staged.chunkCount);
      }
     }
     await dbSdk.setDoc(ref,item);
    }catch(error){
     if(staged){
      try{
       const current=await dbSdk.getDocFromServer(ref);
       if(!current.exists()||current.data().fileId!==staged.fileId)await cleanChunks(ref,staged);
       else return;
      }catch(checkError){console.warn('업로드 상태 확인 실패',checkError.message)}
     }
     throw error;
    }
    if(old?.fileId&&old.fileId!==item.fileId)await cleanChunks(ref,old);
   },
   remove:async(item)=>{
    const ref=entryRef(item.id);
    await dbSdk.deleteDoc(ref);
    await cleanChunks(ref,item);
   },
   download:async(item,progress)=>{
    const ref=entryRef(item.id), parts=[];
    for(let offset=0;offset<item.chunkCount;offset+=4){
     const end=Math.min(offset+4,item.chunkCount);
     const snapshots=await Promise.all(Array.from({length:end-offset},(_,i)=>dbSdk.getDoc(chunkRef(ref,item.fileId,offset+i))));
     for(let i=0;i<snapshots.length;i++){
      const snapshot=snapshots[i];
      if(!snapshot.exists())throw Error('파일의 일부를 찾을 수 없습니다.');
      const chunk=snapshot.data();
      if(chunk.fileId!==item.fileId||chunk.index!==offset+i)throw Error('파일 정보를 확인할 수 없습니다.');
      parts.push(fromBase64(chunk.data));
     }
     progress(end,item.chunkCount);
    }
    const blob=new Blob(parts,{type:'application/octet-stream'});
    if(blob.size!==item.fileSize)throw Error('파일 크기가 일치하지 않습니다.');
    return blob;
   }
  };
  dbSdk.onSnapshot(collection,snapshot=>{
   entries=snapshot.docs.map(d=>({...d.data(),id:d.id}));render();
  },e=>message('공개 자료 불러오기 실패 · '+e.message));
  el('login').onclick=async()=>{
   try{const provider=new authSdk.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await authSdk.signInWithPopup(auth,provider)}
   catch(e){message('로그인 실패 · '+e.message)}
  };
  el('logout').onclick=()=>authSdk.signOut(auth);
  authSdk.onAuthStateChanged(auth,async user=>{
   admin=false;el('editor').hidden=true;el('login').hidden=!!user;el('logout').hidden=!user;
   if(!user){message('');reset();return}
   try{
    const permit=await dbSdk.getDoc(dbSdk.doc(db,'settings','admin'));
    if(auth.currentUser!==user)return;
    if(!permit.exists()||permit.data().email!==user.email)throw Error('관리자로 등록된 계정이 아닙니다.');
    admin=true;el('editor').hidden=false;reset();renderEditor();message('관리자로 로그인했습니다.');
   }catch(e){await authSdk.signOut(auth);message('관리 권한 없음 · '+e.message)}
  });
 }catch(e){el('login').disabled=true;message('Firebase 연결 실패 · '+e.message)}
}
reset();render();initialize();
