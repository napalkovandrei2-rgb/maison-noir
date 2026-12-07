const API_BASE='https://maison-noir-admin.onrender.com';
const menuButton=document.querySelector('.menu-toggle');
const nav=document.querySelector('.nav');
menuButton?.addEventListener('click',()=>{const open=menuButton.getAttribute('aria-expanded')==='true';menuButton.setAttribute('aria-expanded',String(!open));nav.classList.toggle('open',!open);});
nav?.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{nav.classList.remove('open');menuButton?.setAttribute('aria-expanded','false');}));
const form=document.querySelector('#contact-form');
const message=document.querySelector('#form-message');
form?.addEventListener('submit',async event=>{
 event.preventDefault();
 event.stopImmediatePropagation();
 if(!form.reportValidity())return;
 const data=new FormData(form);
 const payload={client_name:String(data.get('name')||'').trim(),phone:String(data.get('phone')||'').trim(),message:String(data.get('request')||'').trim()};
 const submit=form.querySelector('button[type="submit"]');
 submit.disabled=true;submit.textContent='ОТПРАВЛЯЕМ…';message.textContent='Отправляем вашу заявку…';
 try{
  const response=await fetch(API_BASE+'/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const result=await response.json().catch(()=>({error:'Сервер вернул некорректный ответ'}));
  if(!response.ok||!result.ok)throw new Error(result.error||'Не удалось отправить заявку');
  message.textContent='Спасибо! Ваша заявка отправлена. Мы скоро свяжемся с вами.';
  form.reset();
 }catch(error){message.textContent='Заявка не отправлена: '+error.message+'. Позвоните нам: +7 (999) 123-45-67.';console.error('MAISON NOIR request error:',error);}
 finally{submit.disabled=false;submit.textContent='ОТПРАВИТЬ ЗАЯВКУ';}
});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function loadPublishedProperties(){
 const grid=document.querySelector('.property-grid');if(!grid)return;
 try{const r=await fetch(API_BASE+'/api/properties');if(!r.ok)return;const items=await r.json();if(!items.length)return;
 grid.innerHTML=items.map(p=>'<article class="property-card"><div class="property-image" role="img" aria-label="'+esc(p.title)+'" style="'+(p.image_urls?.[0]?'background-image:url(&quot;'+esc(p.image_urls[0])+'&quot;)':'')+'"></div><div class="property-info"><span class="property-type">'+esc(p.property_type||'НЕДВИЖИМОСТЬ')+'</span><h3>'+esc(p.title)+'</h3><p class="property-meta">'+esc([p.area?p.area+' м²':'',p.rooms?p.rooms+' комн.':'',p.address||''].filter(Boolean).join(' · ')||p.description||'Подробности уточняйте у менеджера')+'</p><div class="property-rule"></div><div class="price"><strong>'+(p.price?Number(p.price).toLocaleString('ru-RU')+' ₽':'По запросу')+'</strong><span>/ месяц</span></div></div></article>').join('');
 }catch(e){console.warn('Каталог временно недоступен',e);}
}
loadPublishedProperties();