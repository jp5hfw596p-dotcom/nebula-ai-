import './style.css';
import { invoke } from '@tauri-apps/api/core';

const form = document.querySelector('#chat-form');
const input = document.querySelector('#message-input');
const messages = document.querySelector('#messages');
const runtimeStatus = document.querySelector('#runtime-status');
const modelStatus = document.querySelector('#model-status');
let selectedModel = '';
let conversation = [];

function addMessage(role, content, persist = true) {
  const item = document.createElement('div');
  item.className = `message ${role === 'VY' ? 'user-message' : 'anna-message'}`;
  const label = document.createElement('b');
  label.textContent = role;
  const text = document.createElement('p');
  text.textContent = content;
  item.append(label, text);
  messages.append(item);
  messages.scrollTop = messages.scrollHeight;

  if (persist && (role === 'VY' || role === 'ANNA')) {
    conversation.push({ role: role === 'VY' ? 'user' : 'assistant', content });
    conversation = conversation.slice(-60);
    persistHistory();
  }
  return item;
}

async function persistHistory() {
  try {
    await invoke('save_history', { messages: conversation });
  } catch (error) {
    console.error('ANNA: uloženie histórie zlyhalo', error);
  }
}

async function restoreHistory() {
  try {
    conversation = await invoke('load_history');
    for (const message of conversation) {
      addMessage(message.role === 'user' ? 'VY' : 'ANNA', message.content, false);
    }
    if (conversation.length) addMessage('ANNA', 'Predchádzajúca konverzácia bola obnovená z tohto počítača.', false);
  } catch (error) {
    addMessage('ANNA', `Históriu sa nepodarilo načítať: ${String(error)}`, false);
  }
}

async function refreshLocalAi() {
  try {
    const status = await invoke('local_ai_status');
    runtimeStatus.replaceChildren();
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
  const waiting = addMessage('ANNA', 'Premýšľam lokálne…', false);
  try {
    const answer = await invoke('chat_local', {
      model: selectedModel,
      prompt: value,
      history: conversation.slice(0, -1).slice(-20)
    });
    waiting.querySelector('p').textContent = answer;
    conversation.push({ role: 'assistant', content: answer });
    conversation = conversation.slice(-60);
    await persistHistory();
  } catch (error) {
    waiting.querySelector('p').textContent = String(error);
  } finally {
    input.disabled = false;
    input.focus();
  }
});

document.querySelector('#settings-button').addEventListener('click', () => {
  addMessage('ANNA', 'Konverzácia sa ukladá lokálne v dátovom priečinku aplikácie. Cloudová synchronizácia nie je zapnutá.');
});

async function initializeAnna() {
  await restoreHistory();
  await refreshLocalAi();
}

initializeAnna();
