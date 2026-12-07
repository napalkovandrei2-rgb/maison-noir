const menuButton=document.querySelector('.menu-toggle');
const nav=document.querySelector('.nav');
menuButton?.addEventListener('click',()=>{const open=menuButton.getAttribute('aria-expanded')==='true';menuButton.setAttribute('aria-expanded',String(!open));nav.classList.toggle('open',!open);});
nav?.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{nav.classList.remove('open');menuButton?.setAttribute('aria-expanded','false');}));
const form=document.querySelector('#contact-form');
const message=document.querySelector('#form-message');
form?.addEventListener('submit',event=>{event.preventDefault();if(!form.reportValidity())return;const data=new FormData(form);const name=String(data.get('name')||'').trim();const phone=String(data.get('phone')||'').trim();const request=String(data.get('request')||'').trim();const text='Здравствуйте! Меня зовут '+name+'. Телефон: '+phone+'. Интересует: '+request+'.';message.textContent='Откроется Telegram с подготовленным сообщением. Нажмите «Отправить», чтобы передать заявку.';window.open('https://t.me/maison_noir?text='+encodeURIComponent(text),'_blank','noopener,noreferrer');});