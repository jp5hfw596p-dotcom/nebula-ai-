import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import * as Speech from 'expo-speech';
import * as SecureStore from 'expo-secure-store';

type Message = { role: 'user' | 'assistant'; content: string };
const HISTORY_KEY = 'teo.ai.history';
const SERVER_KEY = 'teo.ai.ollamaUrl';
const MODEL_KEY = 'teo.ai.model';
const PARENT_PIN_KEY = 'teo.ai.parentPin';
const VOICE_KEY = 'teo.ai.voiceEnabled';

function speechLanguage(text: string): 'sk-SK' | 'en-IE' {
  const lower = text.toLowerCase();
  const slovakMarks = /[áäčďéíĺľňóôŕšťúýž]/i.test(text);
  const slovakWords = /\b(ahoj|ďakujem|prosím|ako|čo|prečo|zvierat|rozprávk|dobrý|dobré|som|mám|chcem|neviem|áno|nie)\b/i.test(lower);
  return slovakMarks || slovakWords ? 'sk-SK' : 'en-IE';
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [url, setUrl] = useState('http://192.168.1.10:11434');
  const [model, setModel] = useState('qwen2.5:3b');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState(false);
  const [status, setStatus] = useState('LOKÁLNA AI NEPRIPOJENÁ');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [parentPin, setParentPin] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [parentUnlocked, setParentUnlocked] = useState(false);
  const [pinError, setPinError] = useState('');
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [h, u, m, v, p] = await Promise.all([
          AsyncStorage.getItem(HISTORY_KEY), AsyncStorage.getItem(SERVER_KEY), AsyncStorage.getItem(MODEL_KEY), AsyncStorage.getItem(VOICE_KEY), SecureStore.getItemAsync(PARENT_PIN_KEY)
        ]);
        if (h) setMessages(JSON.parse(h));
        if (u) setUrl(u);
        if (m) setModel(m);
        if (v !== null) setVoiceEnabled(v === 'true');
        if (p) setParentPin(p);
      } catch { setStatus('HISTÓRIU SA NEPODARILO NAČÍTAŤ'); }
    })();
  }, []);

  async function save(next: Message[]) {
    setMessages(next);
    try { await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(-60))); } catch {}
  }

  function startIdea(text: string) { setDraft(text); }

  function speak(text: string) {
    Speech.stop();
    Speech.speak(text, { language: speechLanguage(text), rate: 0.88, pitch: 1.04 });
  }

  async function send() {
    const prompt = draft.trim();
    if (!prompt || busy) return;
    const prior = messages.slice(-12);
    const next = [...messages, { role: 'user' as const, content: prompt }];
    setDraft('');
    await save(next);
    setBusy(true);
    setStatus('SPOJENIE S LOKÁLNOU AI…');
    try {
      const base = url.trim().replace(/\/$/, '');
      const response = await fetch(base + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: model.trim(),
          stream: false,
          messages: [
            { role: 'system', content: 'Si TEO, bezpečný a priateľský hlasový/textový kamarát pre štvorročné dieťa. Rozumieš slovenčine aj angličtine. Automaticky odpovedaj v jazyku, ktorým dieťa práve hovorí; ak mieša jazyky, prirodzene mu odpovedz v oboch. Používaj krátke, jednoduché vety, láskavý tón a veku primerané vysvetlenia. Pomáhaj s rozprávkami, farbami, číslami, zvieratami a tvorivými hrami. Nikdy nežiadaj meno, adresu, školu, telefón, fotografie ani iné osobné údaje. Nežiadaj, aby dieťa niečo tajilo pred rodičmi. Pri otázkach o nebezpečenstve, zdraví, strachu alebo ubližovaní povedz dieťaťu, aby hneď zavolalo rodiča alebo dôveryhodného dospelého. Neuvádzaj nevhodný obsah. Nemáš oprávnenie ovládať telefón ani robiť nákupy. Ak nevieš, povedz to a navrhni opýtať sa rodiča.' },
            ...prior,
            { role: 'user', content: prompt }
          ]
        })
      });
      if (!response.ok) throw new Error('Ollama odpovedala HTTP ' + response.status);
      const data = await response.json();
      const answer = data?.message?.content;
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('Model nevrátil odpoveď.');
      await save([...next, { role: 'assistant', content: answer.trim() }]);
      if (voiceEnabled) speak(answer.trim());
      setStatus('LOKÁLNA AI PRIPOJENÁ');
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      await save([...next, { role: 'assistant', content: 'Nepodarilo sa pripojiť k lokálnej AI. Skontroluj adresu Ollama, rovnakú Wi-Fi sieť a nastavenie prístupu v počítači. Detail: ' + reason }]);
      setStatus('LOKÁLNA AI OFFLINE');
    } finally { setBusy(false); }
  }

  function unlockParent() {
    if (!/^\d{4,6}$/.test(pinInput)) { setPinError('Zadaj 4 až 6 číslic.'); return; }
    if (parentPin && pinInput !== parentPin) { setPinError('Nesprávny PIN.'); setPinInput(''); return; }
    if (!parentPin) { setParentPin(pinInput); SecureStore.setItemAsync(PARENT_PIN_KEY, pinInput).catch(() => setPinError('PIN sa nepodarilo bezpečne uložiť.')); }
    setParentUnlocked(true); setPinInput(''); setPinError('');
  }

  function validLocalEndpoint(value: string) {
    try {
      const parsed = new URL(value.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      return host === 'localhost' || host === '127.0.0.1' || /^192\.168\./.test(host) ||
        /^10\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host.endsWith('.local');
    } catch { return false; }
  }

  async function testConnection() {
    if (!validLocalEndpoint(url)) { setPinError('Zadaj lokálnu IP adresu, napr. http://192.168.1.10:11434'); return; }
    setChecking(true); setPinError(''); setStatus('OVERUJEM SPOJENIE…');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url.trim().replace(/\/$/, '') + '/api/tags', { signal: controller.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      const names = Array.isArray(data?.models) ? data.models.map((x: any) => x.name).filter(Boolean) : [];
      setStatus(names.length ? 'AI PRIPOJENÁ • ' + names.slice(0, 2).join(', ') : 'OLLAMA BEŽÍ, NAINŠTALUJ MODEL');
    } catch (e) {
      setStatus(e instanceof Error && e.name === 'AbortError' ? 'ČASOVÝ LIMIT – SKONTROLUJ WI-FI' : 'AI NEDOSTUPNÁ – SKONTROLUJ OLLAMA');
    } finally { clearTimeout(timeout); setChecking(false); }
  }

  async function saveSettings() {
    if (!validLocalEndpoint(url)) { setPinError('Použi lokálnu IP adresu počítača.'); return; }
    if (!model.trim()) { setPinError('Zadaj názov AI modelu.'); return; }
    try {
      await Promise.all([
        AsyncStorage.setItem(SERVER_KEY, url.trim().replace(/\/$/, '')),
        AsyncStorage.setItem(MODEL_KEY, model.trim()),
        AsyncStorage.setItem(VOICE_KEY, String(voiceEnabled))
      ]);
      setSettings(false); setStatus('NASTAVENIA ULOŽENÉ');
    } catch { setPinError('Nastavenia sa nepodarilo uložiť.'); }
  }

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.header}>
          <View style={s.brand}><Text style={s.brandA}>🤖</Text></View>
          <View style={s.headText}><Text style={s.title}>TEO</Text><Text style={s.sub}>TVOJ KAMARÁT NA HRY A ROZPRÁVKY</Text></View>
          <Pressable onPress={() => { setSettings(!settings); setParentUnlocked(false); setPinInput(''); setPinError(''); }} style={s.settings}><Text style={s.settingsText}>⚙</Text></Pressable>
        </View>
        <View style={s.status}><View style={[s.dot, status.includes('PRIPOJENÁ') ? s.online : s.offline]} /><Text style={s.statusText}>{status}</Text></View>
        {settings && !parentUnlocked ? (
          <View style={s.settingsPanel}>
            <Text style={s.panelTitle}>RODIČOVSKÁ ZÓNA 🔒</Text>
            <Text style={s.hint}>{parentPin ? 'Zadaj rodičovský PIN.' : 'Vytvor rodičovský PIN (4 až 6 číslic).'}</Text>
            <TextInput value={pinInput} onChangeText={v => { setPinInput(v.replace(/\D/g, '').slice(0, 6)); setPinError(''); }} keyboardType="number-pad" secureTextEntry style={s.field} placeholder="Rodičovský PIN" placeholderTextColor="#668397" />
            {!!pinError && <Text style={s.error}>{pinError}</Text>}
            <Pressable style={s.saveButton} onPress={unlockParent}><Text style={s.sendText}>{parentPin ? 'ODOMKNÚŤ' : 'NASTAVIŤ PIN'}</Text></Pressable>
            <Text style={s.hint}>Základná ochrana nastavení; nenahrádza rodičovské obmedzenia telefónu.</Text>
          </View>
        ) : settings ? (
          <View style={s.settingsPanel}>
            <Text style={s.panelTitle}>RODIČOVSKÉ NASTAVENIA</Text>
            <Text style={s.hint}>Prístup rodiča je odomknutý.</Text>
            <Pressable style={s.saveButton} onPress={async () => { await AsyncStorage.removeItem(HISTORY_KEY); await save([]); }}><Text style={s.sendText}>VYMAZAŤ HISTÓRIU ROZHOVOROV</Text></Pressable>
            <Text style={s.panelTitle}>LOKÁLNA AI – OLLAMA</Text>
            <Pressable style={s.voiceToggle} onPress={() => { const next = !voiceEnabled; setVoiceEnabled(next); AsyncStorage.setItem(VOICE_KEY, String(next)).catch(() => {}); if (!next) Speech.stop(); }}><Text style={s.hint}>HLASOVÉ ODPOVEDE: {voiceEnabled ? 'ZAPNUTÉ 🔊' : 'VYPNUTÉ'}</Text></Pressable>
            <Text style={s.hint}>Zadaj IP adresu počítača v rovnakej Wi-Fi sieti, napr. http://192.168.1.10:11434</Text>
            <TextInput value={url} onChangeText={setUrl} autoCapitalize="none" style={s.field} placeholder="http://192.168.1.10:11434" placeholderTextColor="#668397" />
            <TextInput value={model} onChangeText={setModel} autoCapitalize="none" style={s.field} placeholder="Názov modelu" placeholderTextColor="#668397" />
            <Pressable style={s.saveButton} onPress={saveSettings}><Text style={s.sendText}>ULOŽIŤ</Text></Pressable>
            <Pressable style={s.testButton} onPress={testConnection} disabled={checking}><Text style={s.testText}>{checking ? 'OVERUJEM…' : 'TESTOVAŤ PRIPOJENIE'}</Text></Pressable>
            {!!pinError && <Text style={s.error}>{pinError}</Text>}
            <Text style={s.hint}>TEO zatiaľ používa AI na počítači v rovnakej Wi‑Fi sieti. Pri štvorročnom dieťati používaj aplikáciu iba pod dohľadom rodiča. Hlas používa systémový slovenský alebo anglický hlas zariadenia. Presná kópia hlasu dieťaťa sa nevytvára. Mikrofonický vstup a offline AI ešte nie sú integrované.</Text>
          </View>
        ) : (
          <>
            <View style={s.hero}>
              <View style={s.orbit}><View style={s.core}><Text style={s.coreA}>🤖</Text></View></View>
              <Text style={s.heroTitle}>AHOJ, SOM TEO!</Text>
              <Text style={s.heroSub}>PRIPRAVENÝ NA DOBRODRUŽSTVO</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.ideas} contentContainerStyle={s.ideaRow}>
              {[['📖','Rozprávka','Tell me a short story'],['🦖','Dinosaury','Tell me about dinosaurs'],['🐾','Zvieratá','Povedz mi niečo o zvieratách'],['🚀','Vesmír','Tell me about space'],['🎲','Hra','Zahrajme sa hádanky']].map(([emoji,label,prompt]) => <Pressable key={label} onPress={() => startIdea(prompt)} style={s.idea}><Text style={s.ideaEmoji}>{emoji}</Text><Text style={s.ideaText}>{label}</Text></Pressable>)}
            </ScrollView>
            <ScrollView style={s.chat} contentContainerStyle={s.chatContent}>
              {messages.length === 0 && <View style={s.bubble}><Text style={s.role}>TEO</Text><Text style={s.message}>Ahoj Teo! 👋 I can chat in English or Slovak. Čo si dnes zahráme?</Text></View>}
              {messages.map((m, i) => <View key={i} style={[s.bubble, m.role === 'user' ? s.userBubble : null]}><Text style={s.role}>{m.role === 'user' ? 'VY' : 'TEO'}</Text><Text style={s.message}>{m.content}</Text>{m.role === 'assistant' && <Pressable onPress={() => speak(m.content)} style={s.replay}><Text style={s.replayText}>🔊 VYPOČUŤ ZNOVA</Text></Pressable>}</View>)}
              {busy && <ActivityIndicator color="#66eaff" />}
            </ScrollView>
            <View style={s.composer}>
              <TextInput value={draft} onChangeText={setDraft} placeholder="Napíš Teovi…" placeholderTextColor="#69869a" style={s.input} multiline />
              <Pressable onPress={send} disabled={busy || !draft.trim()} style={[s.send, (busy || !draft.trim()) && s.disabled]}><Text style={s.sendText}>↑</Text></Pressable>
            </View>
          </>
        )}
        <View style={s.footerRow}><Pressable onPress={() => Speech.stop()}><Text style={s.footerAction}>■ ZASTAVIŤ HLAS</Text></Pressable><Text style={s.footer}>HISTÓRIA V ZARIADENÍ • BEZ GOOGLE</Text></View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#050b14' }, flex: { flex: 1, paddingHorizontal: 18 },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 12, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: '#18364b' },
  brand: { width: 44, height: 44, borderRadius: 13, borderWidth: 1, borderColor: '#47dff1', alignItems: 'center', justifyContent: 'center', shadowColor: '#2bdcf7', shadowOpacity: .4, shadowRadius: 12 },
  brandA: { color: '#b7f8ff', fontSize: 25 }, headText: { marginLeft: 12, flex: 1 }, title: { color: '#eafaff', fontSize: 19, letterSpacing: 4, fontWeight: '700' }, sub: { color: '#7193a8', fontSize: 9, letterSpacing: 2 },
  settings: { padding: 10 }, settingsText: { color: '#79e9f5', fontSize: 23 }, status: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 8 }, online: { backgroundColor: '#48e4c2' }, offline: { backgroundColor: '#d59b57' }, statusText: { color: '#8aa8bb', fontSize: 9, letterSpacing: 1.4 },
  hero: { alignItems: 'center', paddingVertical: 22 }, orbit: { width: 116, height: 116, borderRadius: 70, borderWidth: 1, borderColor: '#2d9eb8', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b2030', shadowColor: '#27d8f4', shadowOpacity: .3, shadowRadius: 25 }, core: { width: 88, height: 88, borderRadius: 50, borderWidth: 1, borderColor: '#66eaff', alignItems: 'center', justifyContent: 'center' }, coreA: { color: '#b9f8ff', fontSize: 54, textShadowColor: '#30d8f2', textShadowRadius: 16 },
  heroTitle: { color: '#6ce8f7', fontSize: 10, letterSpacing: 4, marginTop: 14 }, heroSub: { color: '#6d8799', fontSize: 9, letterSpacing: 2, marginTop: 5 },
  ideas: { maxHeight: 66, flexGrow: 0, marginTop: 3, marginBottom: 8 }, ideaRow: { gap: 8, alignItems: 'center' }, idea: { minWidth: 76, backgroundColor: '#0a1c2b', borderWidth: 1, borderColor: '#24536a', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center' }, ideaEmoji: { fontSize: 19 }, ideaText: { color: '#b8e9f0', fontSize: 10, marginTop: 3 },
  chat: { flex: 1, marginTop: 8 }, chatContent: { gap: 12, paddingBottom: 18 }, bubble: { backgroundColor: '#0a1c2b', borderLeftWidth: 2, borderLeftColor: '#2caec0', borderRadius: 8, padding: 12 }, userBubble: { borderLeftWidth: 0, borderRightWidth: 2, borderRightColor: '#54c9ad' }, role: { color: '#70e4f2', fontSize: 9, letterSpacing: 1.5, marginBottom: 5 }, message: { color: '#d2e3ed', fontSize: 13, lineHeight: 20 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, borderTopColor: '#18364b', paddingTop: 12 }, input: { flex: 1, minHeight: 46, maxHeight: 110, backgroundColor: '#091a29', borderColor: '#1b3d53', borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#eafaff', fontSize: 13 }, send: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#38c9dc', alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: .4 }, sendText: { color: '#03111b', fontSize: 20, fontWeight: '700' },
  settingsPanel: { backgroundColor: '#091a29', borderWidth: 1, borderColor: '#1b3d53', borderRadius: 14, padding: 16, gap: 12, marginTop: 20 }, panelTitle: { color: '#73e8f5', letterSpacing: 2, fontSize: 12 }, hint: { color: '#8ba6b7', fontSize: 11, lineHeight: 17 }, field: { borderWidth: 1, borderColor: '#1b3d53', backgroundColor: '#050f1a', borderRadius: 9, padding: 12, color: '#eafaff', fontSize: 13 }, saveButton: { backgroundColor: '#38c9dc', borderRadius: 9, padding: 13, alignItems: 'center' }, testButton: { borderWidth: 1, borderColor: '#38c9dc', borderRadius: 9, padding: 13, alignItems: 'center' }, testText: { color: '#8deefa', fontSize: 12, fontWeight: '700' },
  error: { color: '#ff9c9c', fontSize: 11 }, footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 }, footer: { color: '#58778d', fontSize: 8, letterSpacing: 1, textAlign: 'center' }, footerAction: { color: '#79e9f5', fontSize: 9, letterSpacing: 1 }, replay: { alignSelf: 'flex-start', marginTop: 10, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 7, backgroundColor: '#123246' }, replayText: { color: '#8deefa', fontSize: 10, letterSpacing: 1 }, voiceToggle: { paddingVertical: 4 }
});
