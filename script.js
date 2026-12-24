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
 try{const r=await fetch(API_BASE+'/api/properties');if(!r.ok)return;const items=await r.json();if(!items.length){grid.innerHTML='<p class="reviews-state">Сейчас нет опубликованных объектов. Уточните предложения у менеджера.</p>';return;}
 grid.innerHTML=items.map(p=>'<article class="property-card"><div class="property-image" role="img" aria-label="'+esc(p.title)+'" style="'+(p.image_urls?.[0]?'background-image:url(&quot;'+esc(p.image_urls[0])+'&quot;)':'')+'"></div><div class="property-info"><span class="property-type">'+esc(p.property_type||'НЕДВИЖИМОСТЬ')+'</span><h3>'+esc(p.title)+'</h3><p class="property-meta">'+esc([p.area?p.area+' м²':'',p.rooms?p.rooms+' комн.':'',p.address||''].filter(Boolean).join(' · ')||p.description||'Подробности уточняйте у менеджера')+'</p><div class="property-rule"></div><div class="price"><strong>'+(p.price?Number(p.price).toLocaleString('ru-RU')+' ₽':'По запросу')+'</strong><span>/ месяц</span></div></div></article>').join('');
 }catch(e){console.warn('Каталог временно недоступен',e);}
}
loadPublishedProperties();

// Customer reviews are persisted by the MAISON NOIR PostgreSQL API.
const reviewList=document.getElementById('reviewList');
const reviewForm=document.getElementById('reviewForm');
const reviewMessage=document.getElementById('reviewMessage');
const escapeReview=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function loadReviews(){
 if(!reviewList)return;
 try{
  const response=await fetch(API_BASE+'/api/reviews'),data=await response.json();
  if(!response.ok)throw new Error(data.error||'Ошибка загрузки');
  const items=data.reviews||[];
  reviewList.innerHTML=items.length?items.map(item=>{const rating=Math.max(0,Math.min(5,Number(item.rating)||0));return '<article class="review-card"><div class="review-card-head"><strong>'+escapeReview(item.name)+'</strong><span class="review-stars" aria-label="Оценка '+rating+' из 5">'+('★'.repeat(rating))+('☆'.repeat(5-rating))+'</span></div><p>'+escapeReview(item.text)+'</p><time>'+new Date(item.created_at).toLocaleDateString('ru-RU')+'</time></article>';}).join(''):'<p class="reviews-state">Пока отзывов нет. Будьте первым!</p>';
 }catch(error){reviewList.innerHTML='<p class="reviews-state">Не удалось загрузить отзывы. Попробуйте обновить страницу.</p>';console.error(error);}
}
reviewForm?.addEventListener('submit',async event=>{
 event.preventDefault();if(!reviewForm.reportValidity())return;
 const submit=reviewForm.querySelector('button[type="submit"]'),payload=Object.fromEntries(new FormData(reviewForm).entries());payload.rating=Number(payload.rating);
 submit.disabled=true;submit.textContent='СОХРАНЯЕМ…';reviewMessage.textContent='Сохраняем отзыв в базе данных…';
 try{
  const response=await fetch(API_BASE+'/api/reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),result=await response.json();
  if(!response.ok||!result.ok)throw new Error(result.error||'Не удалось сохранить отзыв');
  reviewForm.reset();reviewMessage.textContent='Спасибо! Ваш отзыв опубликован.';await loadReviews();
 }catch(error){reviewMessage.textContent=error.message||'Ошибка отправки. Попробуйте позже.';}
 finally{submit.disabled=false;submit.textContent='ОПУБЛИКОВАТЬ ОТЗЫВ';}
});
loadReviews();

async function loadEditableSiteContent(){
 try{
  const response=await fetch(API_BASE+'/api/site-content');if(!response.ok)return;
  const data=await response.json(),v=data.settings||{};
  const hero=document.querySelector('.hero h1'),heroText=document.querySelector('.hero-description');
  if(hero&&v.hero_title)hero.textContent=v.hero_title;
  if(heroText&&v.hero_description)heroText.textContent=v.hero_description;
  const phone=document.querySelector('.contact-details a[href^="tel:"]'),footerPhone=document.querySelector('.footer-phone');
  if(phone&&v.phone){phone.textContent=v.phone;phone.href='tel:'+v.phone.replace(/[^+0-9]/g,'');}
  if(footerPhone&&v.phone){footerPhone.textContent=v.phone;footerPhone.href='tel:'+v.phone.replace(/[^+0-9]/g,'');}
  const email=document.querySelector('.contact-details a[href^="mailto:"]');
  if(email&&v.email){email.textContent=v.email;email.href='mailto:'+v.email;}
  const details=document.querySelector('.contact-details');
  if(details&&v.address){const node=[...details.children].find(x=>x.textContent.includes('АДРЕС'));if(node)node.innerHTML='<span>АДРЕС</span>'+esc(v.address);}
  if(details&&(v.weekday_hours||v.weekend_hours)){const node=[...details.children].find(x=>x.textContent.includes('РЕЖИМ РАБОТЫ'));if(node)node.innerHTML='<span>РЕЖИМ РАБОТЫ</span>'+esc(v.weekday_hours||'')+'<br>'+esc(v.weekend_hours||'');}
  const services=(data.items||[]).filter(x=>x.section==='services');
  const grid=document.querySelector('.services-grid');
  if(grid&&services.length)grid.innerHTML=services.map((x,i)=>'<article class="service-card"><span class="number">'+String(i+1).padStart(2,'0')+'</span><h3>'+esc(x.title)+'</h3><div class="thin-rule"></div><p>'+esc(x.description)+'</p><a href="#contacts">Подробнее ↗</a></article>').join('');
 }catch(e){console.warn('Site content unavailable',e);}
}
loadEditableSiteContent();
