const el=id=>document.getElementById(id);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const message=text=>el('admin-status').textContent=text;
let entries=[], editing=null, backend=null, admin=false;
const labels={notices:'공지',schedule:'일정',files:'자료'};
function itemView(item){
 const box=node('article',undefined,'item');box.append(node('h3',item.title),node('p',item.date+(item.place?' · '+item.place:''),'meta'));
 if(item.text)box.append(node('p',item.text,'bodytext'));
 if(item.kind==='files'&&item.data&&item.filename){
  const ext=item.filename.includes('.')?item.filename.split('.').pop().toUpperCase():'파일';
  const link=node('a',item.filename+' · '+ext+' 받기','download');
  link.href='data:application/octet-stream;base64,'+item.data;link.download=item.filename;box.append(link);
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
el('kind').onchange=fields;el('cancel').onclick=reset;
function renderEditor(){
 const list=el('edit-list');list.replaceChildren();
 if(!entries.length)list.append(node('p','등록된 항목이 없습니다.','help'));
 entries.forEach(item=>{
  const row=node('div',undefined,'editrow'),actions=node('div',undefined,'toolbar');
  const edit=node('button','수정'),del=node('button','삭제');edit.type=del.type='button';
  edit.onclick=()=>{
   editing=item;el('kind').value=item.kind;el('kind').disabled=true;el('entry-name').value=item.title;
   el('entry-date').value=item.date;el('place').value=item.place||'';el('entry-text').value=item.text||'';
   el('file').value='';el('cancel').hidden=false;el('form-title').textContent='항목 수정';fields();el('entry-name').focus();
  };
  del.onclick=async()=>{
   if(!confirm('공개된 항목을 삭제할까요?'))return;
   try{await backend.remove(item.id);reset();message('삭제했습니다.')}catch(e){message('삭제 실패 · '+e.message)}
  };
  actions.append(edit,del);row.append(node('span',labels[item.kind]+' · '+item.title),actions);list.append(row);
 });
}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)}
el('entry-form').onsubmit=async e=>{
 e.preventDefault();if(!admin||!backend)return;
 const kind=el('kind').value,item={kind,title:el('entry-name').value.trim(),date:el('entry-date').value,
  text:kind==='files'?'':el('entry-text').value.trim(),place:kind==='schedule'?el('place').value.trim():'',
  filename:'',data:''};
 if(!item.title||(kind==='schedule'&&!item.place))return;
 const submit=e.submitter||el('entry-form').querySelector('[type=submit]');submit.disabled=true;
 try{
  if(kind==='files'){
   const file=el('file').files[0];
   if(file){if(file.size>700*1024)throw Error('파일은 700KB 이하로 선택해 주세요.');item.filename=file.name;item.data=base64(new Uint8Array(await file.arrayBuffer()))}
   else if(editing){item.filename=editing.filename;item.data=editing.data}
   else throw Error('첨부 파일을 선택해 주세요.');
  }
  await backend.save(editing?editing.id:null,item);reset();message('공개 저장했습니다.');
 }catch(e){message('저장 실패 · '+e.message)}finally{submit.disabled=false}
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
  backend={
   save:(id,item)=>id?dbSdk.setDoc(dbSdk.doc(collection,id),item):dbSdk.addDoc(collection,item),
   remove:id=>dbSdk.deleteDoc(dbSdk.doc(collection,id))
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
