const $=i=>document.getElementById(i),C=['Colombo','Kandy','Galle','Jaffna','Ella','Matara','Trincomalee','Batticaloa','Anuradhapura','Nuwara Eliya'];
const D={}; // km from Colombo per city, loaded from /api/cities (used by the map preview)
fetch('/api/cities').then(r=>r.json()).then(l=>l.forEach(c=>D[c.name]=[c.km])).catch(()=>{});
const api=async(url,opt)=>{const r=await fetch(url,opt&&{method:opt.method||'POST',headers:{'content-type':'application/json'},body:JSON.stringify(opt.body)});const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'Something went wrong.'),{data:j});return j};
let trip,trips=[],detail,sel=[],mine=null;
const st={v:'v1'},go=v=>{st.v=v;['v1','v2','v3','v4'].forEach(x=>$(x).hidden=x!=v);scrollTo(0,0);window.cam&&cam(v=='v3'?'top':v=='v4'?'seat':'out')};
for(const id of['from','to'])$(id).innerHTML=C.map(c=>`<option>${c}</option>`).join('');$('to').value='Kandy';
const n=new Date();$('date').min=$('date').value=[n.getFullYear(),String(n.getMonth()+1).padStart(2,'0'),String(n.getDate()).padStart(2,'0')].join('-');
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
$('form').onsubmit=async e=>{e.preventDefault();const f=$('from').value,t=$('to').value;if(f==t){$('err').textContent='Please choose two different cities.';return}$('err').textContent='';
 try{trips=await api(`/api/trips?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}&date=${$('date').value}`)}catch(x){$('err').textContent=x.message;return}
 trip={f,t,d:$('date').value};$('rt').innerHTML=`${f} <em>to</em> ${t}`;
 $('list').innerHTML=trips.length?trips.map((b,i)=>`<div class="card trip"><div><b>${b.bus}</b><div class="mut">${b.description}</div></div><div>Departs ${b.departs}<div class="mut">about ${b.hours.toFixed(1)} h · ${b.seatsLeft} seats left</div></div><button class="btn" data-b="${i}" ${b.seatsLeft?'':'disabled'}>${b.seatsLeft?'LKR '+b.fare.toLocaleString()+' →':'Sold out'}</button></div>`).join(''):'<div class="card mut">No buses on this route yet. Try Colombo to another city.</div>';
 document.querySelectorAll('[data-b]').forEach(x=>x.onclick=()=>open_(+x.dataset.b));go('v2')};
async function open_(i){try{detail=await api('/api/trips/'+trips[i].tripId)}catch(x){$('err').textContent=x.message;return}sel=[];$('bt').innerHTML=`${detail.bus} <em>· choose your seat</em>`;seatsFor();up();go('v3')}
function pick(s,ok){if(!ok&&!sel.includes(s)&&window.ladies&&ladies(s))return;if(sel.includes(s))sel=sel.filter(x=>x!=s);else if(sel.length<5){sel.push(s);up();window.fly&&fly(s);return}up()}
function up(){$('sel').textContent=sel.join(', ')||'None yet';$('tot').textContent=sel.length?`Total LKR ${(sel.length*detail.fare).toLocaleString()}`:'Tap a seat on the bus';$('pay').disabled=!sel.length;window.paint&&paint()}
{const H={out:'',top:'Tap a seat to choose it. Tap again to remove it. Front of the bus is first.',in:'Walking down the aisle.',seat:'The view from a window seat.'};
let seats=[];
window.seatsFor=()=>{seats=[];const g=$('map');g.innerHTML='<div class="dl">Front · Driver</div>';const by=Object.fromEntries(detail.seats.map(x=>[x.id,x]));
 for(let c=1;c<=13;c++)for(let r=0;r<5;r++){const bench=c==13,id=c+(bench?'ABCDE'[r]:r==2?'':'ABCD'[r>2?r-1:r]),d=by[id];
  if(!d){g.append(document.createElement('span'));continue}
  const e=document.createElement('button');e.type='button';e.textContent=id;e.disabled=d.booked;e.className='s'+(d.ladies?' l':'');e.onclick=()=>pick(id);seats.push(e);g.append(e)}
 window.seatCount=seats.length;paint()};
window.paint=()=>seats.forEach(e=>e.classList.toggle('on',sel.includes(e.textContent)));
window.viewFor=id=>{const r=parseInt(id),l=id.slice(-1);return r==13?['back','50%','View from the back row.']:r==1?['front','50%','View from the front row.']:l=='A'?['left','25%','View from a left window seat.']:l=='D'?['seat','62%','View from a right window seat.']:['aisle','55%','View from an aisle seat.']};
window.showView=id=>{const v=viewFor(id||'2D');for(const e of[document.querySelector('.ph[data-m=seat]'),$('fx2')]){e.src='img/'+v[0]+'.jpg';e.style.objectPosition=v[1]}H.seat=v[2]};
window.cam=m=>{if(m=='seat')showView(sel[sel.length-1]);document.body.dataset.cam=m;$('hint').textContent=H[m];document.querySelectorAll('.ph').forEach(p=>p.classList.toggle('show',p.dataset.m==m));document.querySelectorAll('[data-cam]').forEach(b=>b.classList.toggle('a',b.dataset.cam==m))};
document.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>cam(b.dataset.cam));
cam('out')}
{let an=[];
const run=(id,k,o)=>{const a=$(id).animate(k,Object.assign({fill:'both',easing:'ease-in-out'},o));an.push(a);return a};
const end=m=>{an.forEach(a=>a.cancel());an=[];$('fx').classList.remove('on');$('fxp').classList.remove('on');cam(m)};
window.fly=id=>{showView(id);an.forEach(a=>a.cancel());an=[];
 $('fxs').textContent=$('fxn').textContent=id;$('fxr').textContent=trip.f+' → '+trip.t+' · '+detail.bus;$('fxf').textContent=$('tot').textContent;
 $('fx').classList.add('on');$('fxp').classList.remove('on');$('fxk').hidden=false;
 run('fx1',[{opacity:0,transform:'scale(1)'},{opacity:1,transform:'scale(1.25)',offset:.15},{opacity:1,transform:'scale(2.3)',offset:.8},{opacity:0,transform:'scale(3.2)'}],{duration:4200}).commitStyles;
 an[0].effect.target.style.transformOrigin='50% 42%';
 run('fxt',[{opacity:0,transform:'scale(.92)'},{opacity:1,transform:'scale(1)',offset:.25},{opacity:1,transform:'scale(1.05)',offset:.75},{opacity:0,transform:'scale(1.15)'}],{duration:2600,delay:500});
 run('fx2',[{opacity:0,transform:'scale(1.7)',filter:'blur(10px)'},{opacity:1,transform:'scale(1)',filter:'blur(0)'}],{duration:2600,delay:3200}).onfinish=()=>{$('fxp').classList.add('on');$('fxk').hidden=true}};
$('fxk').onclick=()=>an.forEach(a=>a.finish());
$('fxgo').onclick=()=>end('seat');$('fxmore').onclick=()=>end('top');}
{const XY={"Colombo": [49.2, 362.4], "Kandy": [142.8, 319.2], "Galle": [92.4, 468], "Jaffna": [67.2, 34.8], "Ella": [192, 369.6], "Matara": [130.8, 480], "Trincomalee": [211.2, 164.4], "Batticaloa": [270, 268.8], "Anuradhapura": [114, 196.8], "Nuwara Eliya": [159.6, 360]},NS='http://www.w3.org/2000/svg',LEFT=['Nuwara Eliya','Colombo','Galle','Kandy','Anuradhapura'];let a=null,b=null,raf;
const el=(t,at,p)=>{const e=document.createElementNS(NS,t);for(const k in at)e.setAttribute(k,at[k]);p.append(e);return e};
for(const n in XY){const[x,y]=XY[n],g=el('g',{class:'city',tabindex:0,role:'button','aria-label':n,'data-c':n},$('lkc'));
 el('circle',{class:'hit',cx:x,cy:y,r:17},g);el('circle',{class:'dot',cx:x,cy:y,r:5.5},g);
 const l=LEFT.includes(n),t=el('text',{x:x+(l?-10:10),y:y+3.5,'text-anchor':l?'end':'start'},g);t.textContent=n;
 g.onclick=()=>tap(n);g.onkeydown=e=>{if(e.key=='Enter'||e.key==' '){e.preventDefault();tap(n)}}}
function tap(n){if(!a||b){a=n;b=null}else if(n==a)a=null;else b=n;draw()}
function draw(){cancelAnimationFrame(raf);document.querySelectorAll('#lk .city').forEach(g=>g.classList.toggle('on',g.dataset.c==a||g.dataset.c==b));
 $('lkgo').disabled=!(a&&b);const bs=$('lkbus'),r=$('lkrt');
 if(!(a&&b)){r.setAttribute('d','');bs.setAttribute('visibility','hidden');$('lkt').textContent=a?a+' → ?':'Where are you going?';$('lkd').textContent=a?'Now tap your destination':'Tap the city you are leaving from';return}
 const[x1,y1]=XY[a],[x2,y2]=XY[b];r.setAttribute('d',`M${x1} ${y1}Q${(x1+x2)/2-(y2-y1)*.18} ${(y1+y2)/2+(x2-x1)*.18} ${x2} ${y2}`);
 const km=a=='Colombo'||b=='Colombo'?D[a][0]+D[b][0]:Math.round((D[a][0]+D[b][0])*.7);
 $('lkt').textContent=a+' → '+b;$('lkd').textContent=`about ${km} km · about ${Math.max(2,km/38).toFixed(1)} h · from LKR ${(Math.round(km*5.5/50)*50).toLocaleString()}`;
 bs.setAttribute('visibility','visible');const L=r.getTotalLength(),t0=performance.now(),f=now=>{let k=((now-t0)/3200)%1.25;k=Math.min(k,1);k=k*k*(3-2*k);const q=r.getPointAtLength(L*k);bs.setAttribute('x',q.x);bs.setAttribute('y',q.y-13);raf=requestAnimationFrame(f)};f(t0)}
let tk;const close=()=>{$('lk').hidden=true;cancelAnimationFrame(raf);clearInterval(tk);document.querySelector('#lk .info .r').style.display=''};
window.track=(f,t)=>{a=f;b=t;$('lk').hidden=false;draw();cancelAnimationFrame(raf);document.querySelector('#lk .info .r').style.display='none';const r=$('lkrt'),L=r.getTotalLength(),bs=$('lkbus');let k=0;const step=()=>{const q=r.getPointAtLength(L*k/100);bs.setAttribute('x',q.x);bs.setAttribute('y',q.y-13);$('lkd').textContent=k<100?`Demo tracking · ${k}% of the way · not live GPS`:'Arrived in '+t;if(k<100)k++};step();clearInterval(tk);tk=setInterval(step,250)};
$('mapopen').onclick=()=>{a=b=null;$('lk').hidden=false;draw()};$('lkx').onclick=close;$('lkclear').onclick=()=>{a=b=null;draw()};
$('lkgo').onclick=()=>{$('from').value=a;$('to').value=b;close();$('form').requestSubmit()};}
{const ask=(t,m,y,n,fn)=>{$('askt').textContent=t;$('askm').textContent=m;$('asky').textContent=y;$('askn').textContent=n;$('ask').hidden=false;$('asky').onclick=()=>{$('ask').hidden=true;fn()};$('askn').onclick=()=>$('ask').hidden=true};
window.ladies=id=>{const e=[...document.querySelectorAll('#map .s')].find(x=>x.textContent==id);if(!e||!e.classList.contains('l'))return false;
 ask('Ladies-only seat',`Seat ${id} is reserved for women. Is this seat for a female passenger?`,'Yes, for a woman','Choose another',()=>pick(id,1));return true};
const mk=(t,id)=>{const l=document.createElement('label');l.className='xf';l.textContent=t;const s=document.createElement('select');s.id=id;l.append(s);$('pay').parentElement.before(l)};
mk('Boarding point','board');mk('Drop point','drop');
const fill=(id,l)=>$(id).replaceChildren(...l.map(x=>new Option(x)));
const tip=document.createElement('div');tip.id='tip';$('hint').after(tip);
const o0=open_;open_=async i=>{await o0(i);if(!detail)return;fill('board',detail.boardingPoints);fill('drop',detail.dropPoints);
 const S=['Galle','Matara'],n=detail.departs>='18:00';document.body.classList.toggle('night',n);
 tip.textContent=n?'🌙 Night bus: seat views are shown after dark.':trip.f=='Colombo'&&S.includes(trip.t)?'🌊 Tip: on the coastal road south, the sea is on your right.':trip.t=='Colombo'&&S.includes(trip.f)?'🌊 Tip: on the coastal road north, the sea is on your left.':''};
document.querySelectorAll('[data-go=v1],[data-go=v2]').forEach(b=>b.addEventListener('click',()=>document.body.classList.remove('night')));
const pass=document.querySelector('#v4 .pass'),slot=document.createElement('div');slot.className='slot';pass.before(slot);slot.append(pass);
const qr=document.createElement('div');qr.id='qr';pass.append(qr);
const acts=document.querySelector('#v4 p');acts.className='acts';
const btn=(t,fn)=>{const b=document.createElement('button');b.type='button';b.className='btn ghost';b.textContent=t;b.onclick=fn;acts.append(b)};
btn('📍 Track my bus',()=>track(trip.f,trip.t));
btn('Cancel booking',()=>ask('Cancel this booking?','Seats '+mine.seats.join(', ')+' will be released.','Yes, cancel','Keep it',async()=>{try{await api(`/api/bookings/${mine.ref}/cancel`,{body:{phone:mine.phone}});sel=[];mine=null;document.body.classList.remove('night');go('v1')}catch(x){ask('Could not cancel',x.message,'OK','Close',()=>{})}}));
const perr=document.createElement('div');perr.className='mut';perr.setAttribute('role','alert');perr.style.color='#ff9d86';$('pay').parentElement.before(perr);
async function showTicket(j,phone){mine={...j,phone};$('pf').textContent=j.from;$('pt').textContent=j.to;
 const rows=[['Passenger',j.name],['Seats',j.seats.join(', ')],['Bus',j.bus],['Date',j.date],['Departs',j.departs],['Total','LKR '+j.total.toLocaleString()],['Boarding point',j.boarding],['Drop point',j.drop],['Payment',j.paymentStatus=='paid'?'Paid':'Pay on boarding']];
 $('info').replaceChildren(...rows.map(([k,v])=>{const d=document.createElement('div'),m=document.createElement('small');m.textContent=k;d.append(m,v);return d}));
 const q=qrcode(0,'M');q.addData(`LANKALINE ${j.ref} | ${j.from}-${j.to} | ${j.date} ${j.departs} | Seats ${j.seats.join(',')}`);q.make();
 qr.innerHTML=`<img alt="Ticket QR code" src="${q.createDataURL(4,0)}"><div><div class="mut">BOOKING REFERENCE</div><div class="serif" style="font-size:30px">${j.ref}</div><div class="mut">Show this to the conductor</div></div>`;
 pass.style.animation='none';pass.offsetWidth;pass.style.animation='';go('v4')}
$('pax').onsubmit=async e=>{e.preventDefault();if(!sel.length)return;perr.textContent='';const b=$('pay'),phone=$('tel').value;b.disabled=true;b.textContent='Reserving…';
 try{const j=await api('/api/bookings',{body:{tripId:detail.tripId,seats:sel,name:$('name').value,phone,boarding:$('board').value,drop:$('drop').value,ladiesConfirmed:true}});$('pax').reset();await showTicket(j,phone)}
 catch(x){perr.textContent=x.message;if(x.data&&x.data.taken){detail=await api('/api/trips/'+detail.tripId);sel=sel.filter(v=>!x.data.taken.includes(v));seatsFor();}}
 finally{b.textContent='Reserve seats';up()}};}
