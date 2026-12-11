import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import * as Speech from 'expo-speech';
import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system';
import { initLlama, type LlamaContext } from 'llama.rn';

type Message = { role: 'user' | 'assistant'; content: string };
const HISTORY_KEY = 'teo.ai.history';
const MODEL_FILE = 'teo-qwen3-0.6b-q4_k_m.gguf';
const MODEL_URL = 'https://huggingface.co/tensorblock/Qwen_Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf';
const PARENT_PIN_KEY = 'teo.ai.parentPin';
const VOICE_KEY = 'teo.ai.voiceEnabled';
const ROUTINE_DATE_KEY = 'teo.ai.routineDate';
const ROUTINE_TASKS_KEY = 'teo.ai.routineTasks';
const ROUTINE_UNLOCKED_KEY = 'teo.ai.routineUnlocked';

const MORNING_TASKS = ['Ustlať posteľ', 'Obliecť sa', 'Umyť si tvár', 'Umyť si ruky', 'Umyť si zuby', 'Učesať sa'];
const EVENING_TASKS = ['Odložiť hračky', 'Upratať po sebe', 'Pripraviť oblečenie na zajtra', 'Umyť si tvár', 'Umyť si ruky', 'Umyť si zuby', 'Obliecť si pyžamo'];
function localDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function speechLanguage(text: string): 'sk-SK' | 'en-IE' {
  const lower = text.toLowerCase();
  const slovakMarks = /[áäčďéíĺľňóôŕšťúýž]/i.test(text);
  const slovakWords = /\b(ahoj|ďakujem|prosím|ako|čo|prečo|zvierat|rozprávk|dobrý|dobré|som|mám|chcem|neviem|áno|nie)\b/i.test(lower);
  return slovakMarks || slovakWords ? 'sk-SK' : 'en-IE';
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [modelReady, setModelReady] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [modelLoading, setModelLoading] = useState(false);
  const contextRef = useRef<LlamaContext | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState(false);
  const [status, setStatus] = useState('LOKÁLNA AI • MODEL TREBA STIAHNUŤ');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [parentPin, setParentPin] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [parentUnlocked, setParentUnlocked] = useState(false);
  const [pinError, setPinError] = useState('');
  const [checking, setChecking] = useState(false);
  const [routineReady, setRoutineReady] = useState(false);
  const [routineMode, setRoutineMode] = useState<'morning' | 'evening'>('morning');
  const [routineTasks, setRoutineTasks] = useState<string[]>([]);
  const [activitiesUnlocked, setActivitiesUnlocked] = useState(false);
  const [parentCheckOpen, setParentCheckOpen] = useState(false);
  const [parentQuestion, setParentQuestion] = useState<[number, number]>([6, 4]);
  const [parentAnswer, setParentAnswer] = useState('');
  const [routineError, setRoutineError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [h, v, p, savedDate, savedTasks, savedUnlocked] = await Promise.all([
          AsyncStorage.getItem(HISTORY_KEY), AsyncStorage.getItem(VOICE_KEY), SecureStore.getItemAsync(PARENT_PIN_KEY),
          AsyncStorage.getItem(ROUTINE_DATE_KEY), AsyncStorage.getItem(ROUTINE_TASKS_KEY), AsyncStorage.getItem(ROUTINE_UNLOCKED_KEY)
        ]);
        if (h) setMessages(JSON.parse(h));
        const info = await FileSystem.getInfoAsync((FileSystem.documentDirectory || '') + MODEL_FILE);
        setModelReady(info.exists && (info as any).size > 100000000);
        if (v !== null) setVoiceEnabled(v === 'true');
        if (p) setParentPin(p);
        if (savedDate === localDateKey()) {
          if (savedTasks) setRoutineTasks(JSON.parse(savedTasks));
          setActivitiesUnlocked(savedUnlocked === 'true');
        } else {
          await AsyncStorage.multiSet([[ROUTINE_DATE_KEY, localDateKey()], [ROUTINE_TASKS_KEY, JSON.stringify([])], [ROUTINE_UNLOCKED_KEY, 'false']]);
          setRoutineTasks([]);
          setActivitiesUnlocked(false);
        }
        setRoutineReady(true);
      } catch { setStatus('HISTÓRIU SA NEPODARILO NAČÍTAŤ'); setRoutineReady(true); }
    })();
  }, []);

  async function save(next: Message[]) {
    setMessages(next);
    try { await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(-60))); } catch {}
  }

  function startIdea(text: string) { if (!activitiesUnlocked) return; setDraft(text); }

  async function toggleRoutineTask(task: string) {
    if (activitiesUnlocked || !routineReady) return;
    const taskKey = `${routineMode}:${task}`;
    const next = routineTasks.includes(taskKey) ? routineTasks.filter(item => item !== taskKey) : [...routineTasks, taskKey];
    setRoutineTasks(next);
    setRoutineError('');
    try { await AsyncStorage.setItem(ROUTINE_TASKS_KEY, JSON.stringify(next)); } catch { setRoutineError('Pokrok sa nepodarilo uložiť.'); }
  }

  function beginParentCheck() {
    const a = Math.floor(Math.random() * 8) + 2;
    const b = Math.floor(Math.random() * 8) + 2;
    setParentQuestion([a, b]);
    setParentAnswer('');
    setRoutineError('');
    setParentCheckOpen(true);
  }

  async function confirmParentCheck() {
    const expected = parentQuestion[0] * parentQuestion[1];
    if (parentAnswer.trim() !== String(expected)) {
      const a = Math.floor(Math.random() * 8) + 2;
      const b = Math.floor(Math.random() * 8) + 2;
      setParentQuestion([a, b]);
      setParentAnswer('');
      setRoutineError('Nesprávna odpoveď. Rodič, skús ďalší príklad.');
      return;
    }
    setActivitiesUnlocked(true);
    setParentCheckOpen(false);
    setRoutineError('');
    try { await AsyncStorage.setItem(ROUTINE_UNLOCKED_KEY, 'true'); } catch { setRoutineError('Odomknutie sa nepodarilo uložiť. Skús znova.'); setActivitiesUnlocked(false); }
  }

  function speak(text: string) {
    Speech.stop();
    Speech.speak(text, { language: speechLanguage(text), rate: 0.88, pitch: 1.04 });
  }

  async function ensureModel() {
    if (contextRef.current) return contextRef.current;
    const path = (FileSystem.documentDirectory || '') + MODEL_FILE;
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) throw new Error('Model ešte nie je stiahnutý. Otvor rodičovské nastavenia a stiahni AI model.');
    setModelLoading(true);
    setStatus('NAČÍTAVAM AI DO PAMÄTE…');
    try {
      const ctx = await initLlama({ model: 'file://' + path, n_ctx: 512, n_batch: 64, n_threads: 2, n_gpu_layers: 0, use_mlock: false });
      contextRef.current = ctx;
      setStatus('TEO AI PRIPRAVENÝ • OFFLINE');
      return ctx;
    } finally { setModelLoading(false); }
  }

  async function downloadModel() {
    if (downloading) return;
    setDownloading(true); setDownloadProgress(0); setPinError('');
    setStatus('SŤAHUJEM AI MODEL…');
    const path = (FileSystem.documentDirectory || '') + MODEL_FILE;
    try {
      const existing = await FileSystem.getInfoAsync(path);
      if (existing.exists) await FileSystem.deleteAsync(path, { idempotent: true });
      const result = await FileSystem.downloadAsync(MODEL_URL, path);
      if (result.status !== 200) throw new Error('Stiahnutie zlyhalo: HTTP ' + result.status);
      const info = await FileSystem.getInfoAsync(path);
      if (!info.exists || (info as any).size < 100000000) throw new Error('Model je neúplný. Skús stiahnutie znova.');
      setModelReady(true); setStatus('AI MODEL ULOŽENÝ V TELEFÓNE');
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      setStatus('STIAHNUTIE SA NEPODARILO');
      setPinError(reason);
    } finally { setDownloading(false); }
  }

  async function send() {
    const prompt = draft.trim();
    if (!prompt || busy || !activitiesUnlocked) return;
    const prior = messages.slice(-8);
    const next = [...messages, { role: 'user' as const, content: prompt }];
    setDraft('');
    await save(next);
    setBusy(true);
    try {
      const ctx = await ensureModel();
      const result = await ctx.completion({
        messages: [
          { role: 'system', content: 'Si TEO, bezpečný a priateľský kamarát pre štvorročné dieťa. Rozumieš slovenčine aj angličtine a odpovedáš v jazyku dieťaťa; pri miešaní jazykov môžeš prirodzene použiť oba. Používaj krátke, jednoduché vety. Rozprávaj sa o rozprávkach, farbách, číslach, zvieratách a hrách. Nikdy nežiadaj osobné údaje, adresu, školu, fotografie ani tajomstvá. Pri nebezpečenstve, zdraví, strachu alebo ubližovaní povedz dieťaťu, aby hneď zavolalo rodiča alebo dôveryhodného dospelého. Nežiadaj nákupy ani ovládanie telefónu. Ak nevieš, povedz, že nevieš, a odporuč opýtať sa rodiča. Odpovedaj stručne a bez dlhých vysvetlení.' },
          ...prior.map(m => ({ role: m.role, content: m.content })),
          { role: 'user', content: prompt }
        ],
        n_predict: 120,
        temperature: 0.7,
        stop: ['<|im_end|>', '<|endoftext|>', '<|end|>']
      });
      const answer = result.text?.trim();
      if (!answer) throw new Error('Model nevrátil odpoveď.');
      await save([...next, { role: 'assistant', content: answer }]);
      if (voiceEnabled) speak(answer);
      setStatus('TEO AI PRIPRAVENÝ • OFFLINE');
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      await save([...next, { role: 'assistant', content: 'TEO sa teraz nevie spustiť. ' + reason + ' Skús to s rodičom.' }]);
      setStatus('AI NIE JE PRIPRAVENÁ');
    } finally { setBusy(false); }
  }

  function unlockParent() {
    if (!/^\d{4,6}$/.test(pinInput)) { setPinError('Zadaj 4 až 6 číslic.'); return; }
    if (parentPin && pinInput !== parentPin) { setPinError('Nesprávny PIN.'); setPinInput(''); return; }
    if (!parentPin) { setParentPin(pinInput); SecureStore.setItemAsync(PARENT_PIN_KEY, pinInput).catch(() => setPinError('PIN sa nepodarilo bezpečne uložiť.')); }
    setParentUnlocked(true); setPinInput(''); setPinError('');
  }

  async function saveSettings() {
    await AsyncStorage.setItem(VOICE_KEY, String(voiceEnabled));
    setSettings(false); setStatus(modelReady ? 'AI MODEL ULOŽENÝ V TELEFÓNE' : 'NAJPRV STIAHNI AI MODEL');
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
        <View style={s.status}><View style={[s.dot, (modelReady && !status.includes('NIE JE')) ? s.online : s.offline]} /><Text style={s.statusText}>{status}</Text></View>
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
            <Text style={s.panelTitle}>RODIČOVSKÁ ZÓNA 🔒</Text>
            <Text style={s.hint}>TEO používa AI model uložený priamo v telefóne. Prvé stiahnutie potrebuje internet a približne 500 MB voľného miesta.</Text>
            <Text style={s.hint}>STAV MODELU: {modelReady ? 'STIAHNUTÝ V TELEFÓNE ✓' : 'EŠTE NIE JE STIAHNUTÝ'}</Text>
            <Pressable style={s.saveButton} onPress={downloadModel} disabled={downloading}>
              <Text style={s.sendText}>{downloading ? 'SŤAHUJEM…' : modelReady ? 'STIAHNUŤ MODEL ZNOVA' : 'STIAHNUŤ AI MODEL (≈ 484 MB)'}</Text>
            </Pressable>
            {!!pinError && <Text style={s.error}>{pinError}</Text>}
            <Pressable style={s.voiceToggle} onPress={() => { const next = !voiceEnabled; setVoiceEnabled(next); AsyncStorage.setItem(VOICE_KEY, String(next)).catch(() => {}); if (!next) Speech.stop(); }}>
              <Text style={s.hint}>HLASOVÉ ODPOVEDE: {voiceEnabled ? 'ZAPNUTÉ 🔊' : 'VYPNUTÉ'}</Text>
            </Pressable>
            <Pressable style={s.testButton} onPress={async () => { await AsyncStorage.removeItem(HISTORY_KEY); await save([]); }}>
              <Text style={s.testText}>VYMAZAŤ HISTÓRIU ROZHOVOROV</Text>
            </Pressable>
            <Text style={s.hint}>Po stiahnutí model funguje bez internetu. Odpovede vytvára priamo procesor telefónu. Na Redmi A5 s 3 GB RAM môže byť generovanie pomalšie; veľké aplikácie zatvorte. Používajte iba pod dohľadom rodiča.</Text>
          </View>
        ) : (
          <>
            <View style={s.hero}>
              <View style={s.orbit}><View style={s.core}><Text style={s.coreA}>🤖</Text></View></View>
              <Text style={s.heroTitle}>AHOJ, SOM TEO!</Text>
              <Text style={s.heroSub}>PRIPRAVENÝ NA DOBRODRUŽSTVO</Text>
            </View>
            {!routineReady ? (
              <View style={s.routinePanel}><ActivityIndicator color="#66eaff" /><Text style={s.hint}>NAČÍTAVAM DENNÚ RUTINU…</Text></View>
            ) : !activitiesUnlocked ? (
              <View style={s.routinePanel}>
                <Text style={s.routineTitle}>🔐 NAJPRV DENNÁ RUTINA</Text>
                <Text style={s.hint}>Dokonči úlohy. Potom rodič potvrdí splnenie príkladom z násobilky a odomknú sa hry a ostatné aktivity.</Text>
                <View style={s.routineModes}>
                  <Pressable onPress={() => { setRoutineMode('morning'); setRoutineError(''); }} style={[s.routineMode, routineMode === 'morning' && s.routineModeActive]}><Text style={s.routineModeText}>🌞 RÁNO</Text></Pressable>
                  <Pressable onPress={() => { setRoutineMode('evening'); setRoutineError(''); }} style={[s.routineMode, routineMode === 'evening' && s.routineModeActive]}><Text style={s.routineModeText}>🌙 VEČER</Text></Pressable>
                </View>
                <Text style={s.routineProgress}>SPLNENÉ: {routineTasks.filter(t => t.startsWith(`${routineMode}:`)).length}/{(routineMode === 'morning' ? MORNING_TASKS : EVENING_TASKS).length}</Text>
                {(routineMode === 'morning' ? MORNING_TASKS : EVENING_TASKS).map(task => {
                  const checked = routineTasks.includes(`${routineMode}:${task}`);
                  return <Pressable key={task} onPress={() => toggleRoutineTask(task)} style={s.routineTask}><View style={[s.routineCheck, checked && s.routineCheckDone]}><Text style={s.routineCheckText}>{checked ? '✓' : ''}</Text></View><Text style={[s.routineTaskText, checked && s.routineTaskDone]}>{task}</Text></Pressable>;
                })}
                {routineTasks.filter(t => (routineMode === 'morning' ? MORNING_TASKS : EVENING_TASKS).includes(t)).length === (routineMode === 'morning' ? MORNING_TASKS : EVENING_TASKS).length && !parentCheckOpen && (
                  <Pressable style={s.saveButton} onPress={beginParentCheck}><Text style={s.sendText}>POZVAŤ RODIČA NA KONTROLU</Text></Pressable>
                )}
                {parentCheckOpen && (
                  <View style={s.parentCheckPanel}>
                    <Text style={s.panelTitle}>👨‍👩‍👧 RODIČOVSKÁ KONTROLA</Text>
                    <Text style={s.hint}>Podaj telefón rodičovi. Rodič, vyrieš príklad:</Text>
                    <Text style={s.mathQuestion}>{parentQuestion[0]} × {parentQuestion[1]} = ?</Text>
                    <TextInput value={parentAnswer} onChangeText={v => setParentAnswer(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" style={s.field} placeholder="Odpoveď rodiča" placeholderTextColor="#668397" />
                    <Pressable style={s.saveButton} onPress={confirmParentCheck} disabled={!parentAnswer.trim()}><Text style={s.sendText}>POTVRDIŤ A ODOMKNÚŤ</Text></Pressable>
                  </View>
                )}
                {!!routineError && <Text style={s.error}>{routineError}</Text>}
              </View>
            ) : (
              <View style={s.unlockedBanner}><Text style={s.unlockedText}>✓ RUTINA SPLNENÁ • AKTIVITY ODOMKNUTÉ</Text></View>
            )}
            <View style={s.activityHeading}>
              <Text style={s.activityTitle}>OBJAVUJ S TEO AI</Text>
              <Text style={s.activityHint}>Vyber si, čo chceš robiť</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.ideas} contentContainerStyle={s.ideaRow}>
              {[
                ['🎮','AI hry','Zahrajme sa spolu detskú hru. Daj mi jednu jednoduchú hádanku a počkaj na moju odpoveď. Potom mi povedz, či som uhádol.'],
                ['📖','Rozprávky','Vymysli krátku veselú interaktívnu rozprávku pre malé dieťa. Pýtaj sa ma, čo sa má stať ďalej.'],
                ['🎨','Kreslenie','Navrhni mi jednoduchý obrázok, ktorý môžem nakresliť. Vysvetli mi postup po malých krokoch a povzbudzuj ma.'],
                ['🧠','Učenie','Precvičuj so mnou farby, čísla, tvary a písmená formou krátkej hry. Dávaj vždy iba jednu otázku.'],
                ['🎯','Sústredenie','Zahrajme sa krátku hru na pozornosť pre malé dieťa. Priprav aktivitu na 1 až 3 minúty, vždy vysvetli iba jeden jednoduchý krok a počkaj na moju odpoveď. Používaj pokojný jazyk, minimum rušivých podnetov, bez časového tlaku, súťaženia alebo trestania za chyby. Striedaj hľadanie rozdielov, zapamätanie 2 až 3 obrázkov alebo slov, triedenie farieb a tvarov a jednoduché pohybové pokyny. Po každom kroku ma povzbuď; ak sa pomýlim, pokojne mi daj ďalší pokus. Ponúkni krátku prestávku alebo zmenu hry, ak som unavený. Prispôsob náročnosť môjmu veku. Toto je hravé precvičovanie, nie liečba ADHD ani diagnostika.'],
                ['🪥','Denné rutiny','Buď môj pokojný sprievodca rannou alebo večernou rutinou. Najprv sa ma opýtaj, či robíme rannú alebo večernú rutinu. Potom ma veď iba jedným malým krokom naraz: ustlať posteľ, obliecť sa, umyť si tvár, umyť si ruky, umyť si zuby, učesať sa, odložiť hračky a upratať po sebe. Každý krok rozdeľ na jednoduché pokyny vhodné pre malé dieťa. Počkaj, kým poviem alebo napíšem HOTOVO; potom ma pochváľ a prejdi na ďalší krok. Ak poviem, že potrebujem pomoc, vysvetli krok ešte jednoduchšie. Na konci stručne zhrň, čo sme zvládli. Pred označením celej rutiny ako SKONTROLOVANÁ požiadaj o rodičovské potvrdenie: zavolaj rodiča a povedz mu, že má vyriešiť jednu náhodnú úlohu z násobilky, napríklad 6 × 4. Počkaj na odpoveď rodiča. Ak odpovie správne, označ rutinu ako rodičom potvrdenú; ak nie, ponúkni ďalší príklad a nechaj rodiča skúsiť znova. Kým rodič rutinu nepotvrdí, nepristupuj k hrám, rozprávkam, kresleniu, učeniu ani ostatným zábavným funkciám; pokojne vysvetli, že sa odomknú po dokončení rutiny a rodičovskej kontrole. Po správnom potvrdení oznám, že aktivity sú odomknuté. Nikdy nežiadaj dieťa, aby samo odpovedalo za rodiča. Toto je jednoduchá kontrolná brzda, nie bezpečné overenie identity rodiča. Nikdy odo mňa nežiadaj fotografiu tela, tváre, zubov, kúpeľne ani osobných vecí. Fotografia nie je podmienkou splnenia úlohy. Ak chcem ukázať upratanú izbu, požiadaj ma, aby som sa najprv opýtal rodiča a fotku poslal iba cez rodičom schválenú funkciu.'],
                ['🦖','Objavovanie','Poďme objavovať zvieratá, dinosaury, prírodu a vesmír. Vysvetľuj jednoducho a zaujímavo.'],
                ['🎵','Hudba','Vymysli rytmickú hru so slovami, tlieskaním a zvukmi. Nedávaj odkazy na prehrávanie hudby.']
              ].map(([emoji,label,prompt]) => <Pressable key={label} disabled={!activitiesUnlocked} onPress={() => startIdea(prompt)} style={[s.idea, !activitiesUnlocked && s.ideaLocked]}><Text style={s.ideaEmoji}>{activitiesUnlocked ? emoji : '🔒'}</Text><Text style={s.ideaText}>{label}</Text></Pressable>)}
            </ScrollView>
            <ScrollView style={s.chat} contentContainerStyle={s.chatContent}>
              {!activitiesUnlocked && <View style={s.bubble}><Text style={s.role}>TEO</Text><Text style={s.message}>Najprv dokončíme dennú rutinu a rodič ju potvrdí. Potom sa spolu zahráme! 🔐</Text></View>}
              {messages.length === 0 && <View style={s.bubble}><Text style={s.role}>TEO</Text><Text style={s.message}>Ahoj Teo! 👋 I can chat in English or Slovak. Čo si dnes zahráme?</Text></View>}
              {messages.map((m, i) => <View key={i} style={[s.bubble, m.role === 'user' ? s.userBubble : null]}><Text style={s.role}>{m.role === 'user' ? 'VY' : 'TEO'}</Text><Text style={s.message}>{m.content}</Text>{m.role === 'assistant' && <Pressable onPress={() => speak(m.content)} style={s.replay}><Text style={s.replayText}>🔊 VYPOČUŤ ZNOVA</Text></Pressable>}</View>)}
              {busy && <ActivityIndicator color="#66eaff" />}
            </ScrollView>
            <View style={s.composer}>
              <TextInput value={draft} onChangeText={setDraft} editable={activitiesUnlocked} placeholder={activitiesUnlocked ? 'Napíš Teovi…' : 'Najprv dokonči rutinu 🔒'} placeholderTextColor="#69869a" style={s.input} multiline />
              <Pressable onPress={send} disabled={!activitiesUnlocked || busy || modelLoading || !draft.trim() || !modelReady} style={[s.send, (busy || !draft.trim()) && s.disabled]}><Text style={s.sendText}>↑</Text></Pressable>
            </View>
          </>
        )}
        <View style={s.footerRow}><Pressable onPress={() => Speech.stop()}><Text style={s.footerAction}>■ ZASTAVIŤ HLAS</Text></Pressable><Text style={s.footer}>LOKÁLNA AI • BEZ GOOGLE</Text></View>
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
  activityHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2, marginBottom: 6 }, activityTitle: { color: '#78eafa', fontSize: 10, letterSpacing: 2, fontWeight: '700' }, activityHint: { color: '#6d8799', fontSize: 9 },
  routinePanel: { backgroundColor: '#091a29', borderWidth: 1, borderColor: '#24536a', borderRadius: 14, padding: 14, gap: 10, marginBottom: 10 }, routineTitle: { color: '#73e8f5', letterSpacing: 1.5, fontSize: 12, fontWeight: '700' }, routineModes: { flexDirection: 'row', gap: 8 }, routineMode: { flex: 1, padding: 10, borderRadius: 9, borderWidth: 1, borderColor: '#24536a', alignItems: 'center' }, routineModeActive: { backgroundColor: '#123b4b', borderColor: '#52d9e8' }, routineModeText: { color: '#c4edf2', fontSize: 11, fontWeight: '700' }, routineProgress: { color: '#79e9f5', fontSize: 10, letterSpacing: 1.2, fontWeight: '700' }, routineTask: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 }, routineCheck: { width: 23, height: 23, borderRadius: 6, borderWidth: 1, borderColor: '#4b8498', alignItems: 'center', justifyContent: 'center' }, routineCheckDone: { backgroundColor: '#2ab99b', borderColor: '#2ab99b' }, routineCheckText: { color: '#03111b', fontWeight: '900' }, routineTaskText: { color: '#d2e3ed', fontSize: 12 }, routineTaskDone: { color: '#78a99d', textDecorationLine: 'line-through' }, parentCheckPanel: { backgroundColor: '#061321', borderRadius: 10, padding: 12, gap: 9, borderWidth: 1, borderColor: '#32718a' }, mathQuestion: { color: '#8deefa', fontSize: 30, fontWeight: '800', textAlign: 'center', paddingVertical: 8 }, unlockedBanner: { backgroundColor: '#0c302c', borderWidth: 1, borderColor: '#238c77', borderRadius: 10, padding: 10, marginBottom: 8 }, unlockedText: { color: '#72e5c7', fontSize: 10, letterSpacing: 1, fontWeight: '700', textAlign: 'center' },
  ideas: { maxHeight: 70, flexGrow: 0, marginTop: 2, marginBottom: 8 }, ideaRow: { gap: 8, alignItems: 'center' }, idea: { minWidth: 76, backgroundColor: '#0a1c2b', borderWidth: 1, borderColor: '#24536a', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, alignItems: 'center' }, ideaEmoji: { fontSize: 19 }, ideaText: { color: '#b8e9f0', fontSize: 10, marginTop: 3 }, ideaLocked: { opacity: 0.45 },
  chat: { flex: 1, marginTop: 8 }, chatContent: { gap: 12, paddingBottom: 18 }, bubble: { backgroundColor: '#0a1c2b', borderLeftWidth: 2, borderLeftColor: '#2caec0', borderRadius: 8, padding: 12 }, userBubble: { borderLeftWidth: 0, borderRightWidth: 2, borderRightColor: '#54c9ad' }, role: { color: '#70e4f2', fontSize: 9, letterSpacing: 1.5, marginBottom: 5 }, message: { color: '#d2e3ed', fontSize: 13, lineHeight: 20 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, borderTopColor: '#18364b', paddingTop: 12 }, input: { flex: 1, minHeight: 46, maxHeight: 110, backgroundColor: '#091a29', borderColor: '#1b3d53', borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#eafaff', fontSize: 13 }, send: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#38c9dc', alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: .4 }, sendText: { color: '#03111b', fontSize: 20, fontWeight: '700' },
  settingsPanel: { backgroundColor: '#091a29', borderWidth: 1, borderColor: '#1b3d53', borderRadius: 14, padding: 16, gap: 12, marginTop: 20 }, panelTitle: { color: '#73e8f5', letterSpacing: 2, fontSize: 12 }, hint: { color: '#8ba6b7', fontSize: 11, lineHeight: 17 }, field: { borderWidth: 1, borderColor: '#1b3d53', backgroundColor: '#050f1a', borderRadius: 9, padding: 12, color: '#eafaff', fontSize: 13 }, saveButton: { backgroundColor: '#38c9dc', borderRadius: 9, padding: 13, alignItems: 'center' }, testButton: { borderWidth: 1, borderColor: '#38c9dc', borderRadius: 9, padding: 13, alignItems: 'center' }, testText: { color: '#8deefa', fontSize: 12, fontWeight: '700' },
  error: { color: '#ff9c9c', fontSize: 11 }, footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 }, footer: { color: '#58778d', fontSize: 8, letterSpacing: 1, textAlign: 'center' }, footerAction: { color: '#79e9f5', fontSize: 9, letterSpacing: 1 }, replay: { alignSelf: 'flex-start', marginTop: 10, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 7, backgroundColor: '#123246' }, replayText: { color: '#8deefa', fontSize: 10, letterSpacing: 1 }, voiceToggle: { paddingVertical: 4 }
});
