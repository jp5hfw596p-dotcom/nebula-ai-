import './style.css';
import { invoke } from '@tauri-apps/api/core';

const form = document.querySelector('#chat-form');
const input = document.querySelector('#message-input');
const messages = document.querySelector('#messages');
const runtimeStatus = document.querySelector('#runtime-status');
const modelStatus = document.querySelector('#model-status');
let selectedModel = '';

function addMessage(role, content) {
  const item = document.createElement('div');
  item.className = `message ${role === 'VY' ? 'user-message' : 'anna-message'}`;
  const label = document.createElement('b');
  label.textContent = role;
  const text = document.createElement('p');
  text.textContent = content;
  item.append(label, text);
  messages.append(item);
  messages.scrollTop = messages.scrollHeight;
  return item;
}

async function refreshLocalAi() {
  try {
    const status = await invoke('local_ai_status');
    runtimeStatus.innerHTML = '';
    const dot = document.createElement('i');
    runtimeStatus.append(dot, document.createTextNode(status.available ? ' LOKÁLNE AI PRIPOJENÉ' : ' LOKÁLNE AI OFFLINE'));
    modelStatus.textContent = status.models.length
      ? `MODELY: ${status.models.join(', ')}`
      : 'MODEL NIE JE NAINŠTALOVANÝ';
    selectedModel = status.models[0] || '';
    input.placeholder = selectedModel
      ? 'Napíšte správu pre ANNA...'
      : 'Najprv spustite Ollama a nainštalujte model...';
    if (!status.available) addMessage('ANNA', status.message);
    else if (!selectedModel) addMessage('ANNA', 'Ollama beží, ale nemáte stiahnutý model. V termináli spustite napríklad: ollama pull qwen2.5:3b');
  } catch {
    runtimeStatus.textContent = 'DESKTOP REŽIM NIE JE AKTÍVNY';
    modelStatus.textContent = 'SPUSTITE NATÍVNU APLIKÁCIU';
    addMessage('ANNA', 'Lokálne AI spojenie je dostupné iba v natívnej aplikácii ANNA Desktop.');
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const value = input.value.trim();
  if (!value) return;
  if (!selectedModel) {
    addMessage('ANNA', 'Najprv pripojte lokálny model. ANNA neposiela vaše správy do cloudu.');
    return;
  }

  addMessage('VY', value);
  input.value = '';
  input.disabled = true;
  const waiting = addMessage('ANNA', 'Premýšľam lokálne…');
  try {
    const answer = await invoke('chat_local', { model: selectedModel, prompt: value });
    waiting.querySelector('p').textContent = answer;
  } catch (error) {
    waiting.querySelector('p').textContent = String(error);
  } finally {
    input.disabled = false;
    input.focus();
  }
});

document.querySelector('#settings-button').addEventListener('click', () => {
  addMessage('ANNA', 'V tejto verzii sa používa prvý dostupný lokálny model. Výber modelu a podrobné nastavenia doplníme neskôr.');
});

refreshLocalAi();
