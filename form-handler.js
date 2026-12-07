(()=> {
'use strict';
const API='https://maison-noir-admin.onrender.com';
document.addEventListener('DOMContentLoaded',()=>{
  document.querySelectorAll('a[href*="t.me"],a[href^="tg://"]').forEach(a=>a.remove());
  const form=document.querySelector('#contact-form');
  const msg=document.querySelector('#form-message');
  if(!form)return;
  form.removeAttribute('action');
  form.removeAttribute('onsubmit');
  form.setAttribute('method','post');
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if(!form.reportValidity())return;
    const fd=new FormData(form);
    const payload={
      client_name:String(fd.get('name')||'').trim(),
      phone:String(fd.get('phone')||'').trim(),
      message:String(fd.get('request')||'').trim()
    };
    const btn=form.querySelector('button[type="submit"]');
    if(btn){btn.disabled=true;btn.textContent='ОТПРАВЛЯЕМ…';}
    if(msg)msg.textContent='Отправляем заявку…';
    try{
      const response=await fetch(API+'/api/requests',{
        method:'POST',mode:'cors',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload)
      });
      const result=await response.json();
      if(!response.ok||!result.ok)throw new Error(result.error||'Ошибка отправки');
      if(msg)msg.textContent='Спасибо! Заявка отправлена. Мы скоро свяжемся с вами.';
      form.reset();
    }catch(err){
      if(msg)msg.textContent='Не удалось отправить заявку. Попробуйте позже или позвоните +7 (999) 123-45-67.';
      console.error('MAISON NOIR submit:',err);
    }finally{if(btn){btn.disabled=false;btn.textContent='ОТПРАВИТЬ ЗАЯВКУ';}}
  },true);
});
})();