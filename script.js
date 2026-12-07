const menuButton = document.querySelector('.menu-toggle');
const nav = document.querySelector('.main-nav');
menuButton?.addEventListener('click', () => {
  const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.setAttribute('aria-expanded', String(!isOpen));
  nav.classList.toggle('open', !isOpen);
});
nav?.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
  nav.classList.remove('open');
  menuButton?.setAttribute('aria-expanded', 'false');
}));
const form = document.querySelector('#contact-form');
const message = document.querySelector('#form-message');
form?.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  const phone = String(data.get('phone') || '').trim();
  const request = String(data.get('request') || '').trim();
  const text = 'Здравствуйте! Меня зовут ' + name + '. Телефон: ' + phone + '. Интересует: ' + request + '.';
  message.textContent = 'Заявка подготовлена. Откроется Telegram — отправьте туда сообщение, чтобы связаться с нами.';
  window.open('https://t.me/maison_noir?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
});