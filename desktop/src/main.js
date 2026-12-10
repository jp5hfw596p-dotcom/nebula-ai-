import './style.css';

const form = document.querySelector('#chat-form');
const input = document.querySelector('#message-input');
const messages = document.querySelector('#messages');

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = input.value.trim();
  if (!value) return;

  const item = document.createElement('div');
  item.className = 'message user-message';
  const label = document.createElement('b');
  label.textContent = 'VY';
  const text = document.createElement('p');
  text.textContent = value;
  item.append(label, text);
  messages.append(item);
  input.value = '';
  messages.scrollTop = messages.scrollHeight;

  const reply = document.createElement('div');
  reply.className = 'message anna-message';
  const anna = document.createElement('b');
  anna.textContent = 'ANNA';
  const body = document.createElement('p');
  body.textContent = 'Základné rozhranie funguje. AI jadro ešte nie je pripojené; najprv pripravujeme bezpečnú lokálnu architektúru.';
  reply.append(anna, body);
  messages.append(reply);
  messages.scrollTop = messages.scrollHeight;
});

document.querySelector('#settings-button').addEventListener('click', () => {
  const reply = document.createElement('div');
  reply.className = 'message anna-message';
  reply.textContent = 'Nastavenia budú dostupné po dokončení základného jadra.';
  messages.append(reply);
});
