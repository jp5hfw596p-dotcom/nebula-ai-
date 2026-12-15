import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Image, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

type Mode = 'morning' | 'evening';
type Screen = 'home' | 'parent';
type MainView = 'home' | 'routine' | 'activities' | 'chat';
const API_BASE = 'https://teo-ai-backend-production.up.railway.app';
const KEY = {
  apiToken: 'teo.v2.apiToken',
  tasks: 'teo.v2.tasks',
  voice: 'teo.v2.voice',
  bedtime: 'teo.v2.bedtime',
  wake: 'teo.v2.wake',
  history: 'teo.v2.history',
  approved: 'teo.v2.approved',
  pin: 'teo.v2.parentPin',
};
const MORNING = ['Ustlať posteľ', 'Obliecť sa', 'Umyť si tvár', 'Umyť si ruky', 'Umyť si zuby', 'Učesať sa'];
const EVENING = ['Odložiť hračky', 'Upratať po sebe', 'Pripraviť oblečenie na zajtra', 'Umyť si tvár', 'Umyť si ruky', 'Umyť si zuby', 'Obliecť si pyžamo'];
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const validTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
function isNight(now: Date, bedtime: string, wake: string) {
  if (!validTime(bedtime) || !validTime(wake) || bedtime === wake) return false;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const [bh, bm] = bedtime.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  const b = bh * 60 + bm, w = wh * 60 + wm;
  return b < w ? minutes >= b && minutes < w : minutes >= b || minutes < w;
}
export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [mainView, setMainView] = useState<MainView>('home');
  const [mode, setMode] = useState<Mode>('morning');
  const [tasks, setTasks] = useState<{ date: string; morning: string[]; evening: string[] }>({ date: today(), morning: [], evening: [] });
  const [bedtime, setBedtime] = useState('20:00');
  const [wake, setWake] = useState('07:00');
  const [voice, setVoice] = useState(true);
  const [pin, setPin] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinSetup, setPinSetup] = useState(false);
  const [parentOpen, setParentOpen] = useState(false);
  const [routineApproved, setRoutineApproved] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(new Date());
  const [holoMessage, setHoloMessage] = useState('Ťukni na mňa. Som pripravený objavovať!');
  const holoMotion = useRef(new Animated.Value(0)).current;
  const [draft, setDraft] = useState('');
  const [chat, setChat] = useState<string[]>(['Ahoj! Ja som TEO. Čo dnes spolu objavíme?']);
  const [activity, setActivity] = useState('');
  const [activityTopic, setActivityTopic] = useState('');
  const [listening, setListening] = useState(false);
  const [speechStatus, setSpeechStatus] = useState('');
  const [voiceConversation, setVoiceConversation] = useState(false);
  const lastVoiceTranscript = useRef('');
  const [apiToken, setApiToken] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [registrationEnabled, setRegistrationEnabled] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [savedTasks, b, w, v, p, h] = await Promise.all([
          AsyncStorage.getItem(KEY.tasks), AsyncStorage.getItem(KEY.bedtime), AsyncStorage.getItem(KEY.wake),
          AsyncStorage.getItem(KEY.voice), SecureStore.getItemAsync(KEY.pin), AsyncStorage.getItem(KEY.history), AsyncStorage.getItem(KEY.approved),
        ]);
        if (savedTasks) {
          const parsed = JSON.parse(savedTasks);
          if (parsed.date === today()) setTasks(parsed);
          else {
            const fresh = { date: today(), morning: [], evening: [] };
            setTasks(fresh);
            await AsyncStorage.setItem(KEY.tasks, JSON.stringify(fresh));
            await AsyncStorage.setItem(KEY.approved, 'false');
          }
        }
        setRoutineApproved(Boolean(savedTasks && JSON.parse(savedTasks).date === today() && (await AsyncStorage.getItem(KEY.approved)) === 'true'));
        if (b) setBedtime(b);
        if (w) setWake(w);
        if (v !== null) setVoice(v === 'true');
        if (p) setPin(p);
        if (h) setChat(JSON.parse(h));
      } catch { setError('Niektoré nastavenia sa nepodarilo načítať.'); }
      finally { setReady(true); }
    })();
  }, []);
  useEffect(() => {
    (async () => {
      try {
        const [savedToken, status] = await Promise.all([
          SecureStore.getItemAsync(KEY.apiToken),
          fetch(API_BASE + '/api/registration-status').then(r => r.json()),
        ]);
        setRegistrationEnabled(Boolean(status.enabled));
        if (savedToken) {
          const check = await fetch(API_BASE + '/api/me', { headers: { Authorization: 'Bearer ' + savedToken } });
          if (check.ok) setApiToken(savedToken);
          else await SecureStore.deleteItemAsync(KEY.apiToken);
        }
      } catch { setAuthMessage('Cloudové pripojenie zatiaľ nie je dostupné. Skús to znova.'); }
    })();
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    const sub = AppState.addEventListener('change', () => setNow(new Date()));
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(holoMotion, { toValue: 1, duration: 1700, useNativeDriver: true }),
      Animated.timing(holoMotion, { toValue: 0, duration: 1700, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [holoMotion]);
  const night = isNight(now, bedtime, wake);
  useSpeechRecognitionEvent('start', () => { lastVoiceTranscript.current = ''; setListening(true); setSpeechStatus('POČÚVAM…'); });
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('result', event => {
    const transcript = event.results?.[0]?.transcript?.trim();
    if (transcript && event.isFinal && transcript !== lastVoiceTranscript.current) {
      lastVoiceTranscript.current = transcript;
      ExpoSpeechRecognitionModule.stop();
      setSpeechStatus('ROZUMEL SOM. ODPOVEDÁM…');
      void sendMessage(transcript);
    } else if (transcript) {
      setSpeechStatus('POČÚVAM: ' + transcript);
    }
  });
  useSpeechRecognitionEvent('error', event => {
    setListening(false);
    setSpeechStatus(event.message || 'Hlasové rozpoznávanie nie je dostupné. Skontroluj povolenie mikrofónu a jazyk.');
  });
  async function startListening() {
    try {
      if (!apiToken) { setSpeechStatus('Najprv sa prihlás do účtu TEO.'); return; }
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) { setSpeechStatus('Povoľ mikrofón v nastaveniach telefónu.'); return; }
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) { setSpeechStatus('V telefóne nie je dostupná služba rozpoznávania reči.'); return; }
      setSpeechStatus('Spúšťam mikrofón…');
      ExpoSpeechRecognitionModule.start({ lang: 'sk-SK', interimResults: true, continuous: false, maxAlternatives: 1 });
    } catch { setSpeechStatus('Mikrofón sa nepodarilo spustiť.'); }
  }

  function interactWithTeo() {
    const messages = [
      'Ahoj! Čo dnes spolu objavíme?',
      'Som tu! Skús mi niečo povedať.',
      'Poďme sa učiť a zabávať!',
      'Klikni na Rozhovor a môžeme sa porozprávať.',
    ];
    const next = messages[Math.floor(Math.random() * messages.length)];
    setHoloMessage(next);
    if (voice) { Speech.stop(); Speech.speak(next, { language: 'sk-SK', rate: 0.9 }); }
  }
  const list = mode === 'morning' ? MORNING : EVENING;
  const completed = tasks[mode] || [];
  const allDone = completed.length === list.length;
  const progress = useMemo(() => Math.round(completed.length / list.length * 100), [completed.length, list.length]);

  async function saveTasks(next: { date: string; morning: string[]; evening: string[] }) {
    setTasks(next);
    await AsyncStorage.setItem(KEY.tasks, JSON.stringify(next));
  }
  async function toggleTask(task: string) {
    if (!ready || night || parentOpen) return;
    const current = tasks[mode] || [];
    const nextList = current.includes(task) ? current.filter(x => x !== task) : [...current, task];
    await saveTasks({ ...tasks, [mode]: nextList });
    if (routineApproved) { setRoutineApproved(false); await AsyncStorage.setItem(KEY.approved, 'false'); }
  }
  async function approveRoutine() {
    if (!parentOpen || !allDone) return;
    try { await AsyncStorage.setItem(KEY.approved, 'true'); setRoutineApproved(true); setError(''); }
    catch { setError('Nepodarilo sa uložiť potvrdenie rutiny.'); }
  }
  async function saveParentSettings() {
    if (!validTime(bedtime) || !validTime(wake) || bedtime === wake) {
      setError('Zadaj platný čas HH:MM. Čas spánku a vstávania nesmie byť rovnaký.'); return;
    }
    try {
      await Promise.all([AsyncStorage.setItem(KEY.bedtime, bedtime), AsyncStorage.setItem(KEY.wake, wake), AsyncStorage.setItem(KEY.voice, String(voice))]);
      setError(''); setScreen('home'); setParentOpen(false); setPinInput('');
    } catch { setError('Nastavenia sa nepodarilo uložiť.'); }
  }
  async function enterParent() {
    setError('');
    if (!/^\d{4,6}$/.test(pinInput)) { setError('PIN musí mať 4 až 6 číslic.'); return; }
    try {
      if (!pin) { await SecureStore.setItemAsync(KEY.pin, pinInput); setPin(pinInput); }
      else if (pinInput !== pin) { setError('Nesprávny PIN.'); setPinInput(''); return; }
      setParentOpen(true); setPinInput(''); setError('');
    } catch { setError('Bezpečné uloženie PIN-u zlyhalo.'); }
  }
  async function authenticate() {
    if (!authEmail.trim() || authPassword.length < 10) {
      setAuthMessage('Vyplň e-mail a heslo (aspoň 10 znakov).');
      return;
    }
    setAuthBusy(true); setAuthMessage('');
    try {
      const endpoint = authMode === 'register' ? '/api/register' : '/api/login';
      const body = authMode === 'register'
        ? { email: authEmail.trim(), password: authPassword }
        : { email: authEmail.trim(), password: authPassword };
      const response = await fetch(API_BASE + endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Prihlásenie sa nepodarilo.');
      await SecureStore.setItemAsync(KEY.apiToken, data.access_token);
      setApiToken(data.access_token); setAuthPassword('');
      setAuthMessage('Účet je pripojený. TEO používa zabezpečené cloudové pripojenie.');
    } catch (e) { setAuthMessage(e instanceof Error ? e.message : 'Chyba pripojenia.'); }
    finally { setAuthBusy(false); }
  }
  async function sendMessage(q: string) {
    const clean = q.trim();
    if (!clean || !apiToken || authBusy) return;
    const history = [...chat, 'TY: ' + clean].slice(-30);
    setChat(history); setAuthBusy(true); setAuthMessage(''); setSpeechStatus('TEO PREMÝŠĽA…');
    try {
      const response = await fetch(API_BASE + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiToken },
        body: JSON.stringify({ messages: history.filter(x => x.startsWith('TY: ') || x.startsWith('TEO: ')).map(x => ({
          role: x.startsWith('TY: ') ? 'user' : 'assistant', content: x.slice(x.startsWith('TY: ') ? 4 : 5),
        })).slice(-40) }),
      });
      const data = await response.json();
      if (response.status === 401) {
        await SecureStore.deleteItemAsync(KEY.apiToken); setApiToken(null);
        setVoiceConversation(false);
        throw new Error('Relácia vypršala. Prihlás sa znova.');
      }
      if (!response.ok) throw new Error(data.detail || 'TEO momentálne neodpovedá.');
      const answer = String(data.reply || 'TEO nevrátil odpoveď.');
      const next = [...history, 'TEO: ' + answer].slice(-30);
      setChat(next); await AsyncStorage.setItem(KEY.history, JSON.stringify(next));
      setSpeechStatus('TEO HOVORÍ…');
      Speech.stop();
      Speech.speak(answer, {
        language: 'sk-SK', rate: 0.9,
        onDone: () => {
          if (voiceConversation) { setSpeechStatus('TVOJ ŤAH. HOVOR…'); void startListening(); }
          else setSpeechStatus('STLAČ MIKROFÓN A HOVOR.');
        },
        onError: () => setSpeechStatus('TEO odpovedal, ale hlas sa nepodarilo prehrať.'),
      });
    } catch (e) {
      setAuthMessage(e instanceof Error ? e.message : 'Chyba spojenia s TEO.');
      setSpeechStatus('SKÚS TO ZNOVA.');
    } finally { setAuthBusy(false); }
  }
  async function logoutCloud() {
    if (apiToken) {
      try { await fetch(API_BASE + '/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + apiToken } }); } catch {}
    }
    await SecureStore.deleteItemAsync(KEY.apiToken);
    setApiToken(null); setAuthMessage('Odhlásený z cloudového účtu.');
  }
  const openParent = () => { setScreen('parent'); setParentOpen(false); setPinInput(''); setError(''); };

  return <SafeAreaView style={s.safe}>
    <StatusBar style="light" />
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.header}>
        <View style={s.logo}><Text style={s.logoText}>T</Text></View>
        <View style={s.brand}><Text style={s.title}>TEO</Text><Text style={s.subtitle}>MALÝ SVET VEĽKÝCH OBJAVOV</Text></View>
        <Pressable onPress={openParent} style={s.parentButton}><Text style={s.parentIcon}>⚙</Text></Pressable>
      </View>
      <View style={s.status}><View style={[s.dot, night ? s.red : s.green]} /><Text style={s.statusText}>{!ready ? 'NAČÍTAVAM…' : night ? 'NOČNÝ REŽIM' : 'TEO JE PRIPRAVENÝ'}</Text></View>
      {screen === 'parent' ? (
        <ScrollView contentContainerStyle={s.parentPanel}>
          <Text style={s.sectionTitle}>RODIČOVSKÉ NASTAVENIA</Text>
          {!parentOpen ? <>
            <Text style={s.note}>{pin ? 'Zadaj rodičovský PIN.' : 'Vytvor rodičovský PIN. Uložím ho do zabezpečeného úložiska telefónu.'}</Text>
            <TextInput value={pinInput} onChangeText={v => setPinInput(v.replace(/\D/g, '').slice(0, 6))} secureTextEntry keyboardType="number-pad" placeholder="4 až 6 číslic" placeholderTextColor="#7893a8" style={s.field}/>
            <Pressable style={s.primary} onPress={enterParent}><Text style={s.primaryText}>{pin ? 'ODOMKNÚŤ NASTAVENIA' : 'VYTVORIŤ PIN'}</Text></Pressable>
          </> : <>
            <Text style={s.label}>ČAS SPÁNKU (24-HODINOVÝ FORMÁT)</Text>
            <TextInput value={bedtime} onChangeText={setBedtime} placeholder="20:00" placeholderTextColor="#7893a8" style={s.field}/>
            <Text style={s.label}>ČAS VSTÁVANIA</Text>
            <TextInput value={wake} onChangeText={setWake} placeholder="07:00" placeholderTextColor="#7893a8" style={s.field}/>
            <Pressable style={s.secondary} onPress={() => setVoice(v => !v)}><Text style={s.secondaryText}>HLASOVÉ ODPOVEDE: {voice ? 'ZAPNUTÉ' : 'VYPNUTÉ'}</Text></Pressable>
            <Text style={s.note}>Nočný režim obmedzí aktivity iba v aplikácii TEO. Zatiaľ nezamyká celý telefón ani iné aplikácie.</Text>
            <Text style={s.note}>Stav rutiny: {routineApproved ? 'RODIČOM POTVRDENÁ' : 'ČAKÁ NA POTVRDENIE'}</Text>
            {allDone && !routineApproved && <Pressable style={s.primary} onPress={approveRoutine}><Text style={s.primaryText}>POTVRDIŤ RUTINU A ODOMKNÚŤ AKTIVITY</Text></Pressable>}
            <Pressable style={s.primary} onPress={saveParentSettings}><Text style={s.primaryText}>ULOŽIŤ NASTAVENIA</Text></Pressable>
            <Pressable style={s.secondary} onPress={async () => { await SecureStore.deleteItemAsync(KEY.pin); setPin(null); setParentOpen(false); setPinInput(''); }}><Text style={s.secondaryText}>RESETOVAŤ RODIČOVSKÝ PIN</Text></Pressable>
          </>}
          {!!error && <Text style={s.error}>{error}</Text>}
          <Pressable style={s.back} onPress={() => { setScreen('home'); setParentOpen(false); setError(''); }}><Text style={s.secondaryText}>SPÄŤ DO TEO</Text></Pressable>
        </ScrollView>
      ) : night ? (
        <View style={s.nightPanel}>
          <Text style={s.moon}>🌙</Text><Text style={s.nightTitle}>JE ČAS ODDYCHOVAŤ</Text>
          <Text style={s.note}>Hry a zábava sa znova sprístupnia o {wake}.</Text>
          <Text style={s.nightTime}>{now.toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' })}</Text>
          <Text style={s.note}>Ak potrebuješ pomoc, zavolaj rodiča. Núdzové volanie v telefóne zostáva dostupné.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={interactWithTeo} accessibilityRole="button" accessibilityLabel="Interagovať s hologramom TEO" style={s.holoStage}>
            <View style={s.holoTopLine}>
              <View style={s.liveBadge}><View style={s.liveDot}/><Text style={s.liveText}>TEO ONLINE</Text></View>
              <Text style={s.holoTag}>AI SPOLOČNÍK</Text>
            </View>
            <Animated.View style={{ width: '100%', transform: [{ translateY: holoMotion.interpolate({ inputRange: [0, 1], outputRange: [2, -4] }) }, { scale: holoMotion.interpolate({ inputRange: [0, 1], outputRange: [0.995, 1.005] }) }] }}>
              <Image source={require('./teo-ai-hero.jpg')} style={s.heroImage} resizeMode="contain" accessibilityLabel="TEO AI – holografický portrét Tea" />
            </Animated.View>
            <View style={s.holoMessageBox}>
              <Text style={s.holoHint}>{holoMessage}</Text>
              <View style={s.holoBottomLine}>
                <Text style={s.holoTouch}>DOTKNI SA MA</Text>
                <Text style={s.holoSpark}>✦ ✧ ✦</Text>
              </View>
            </View>
          </Pressable>
          <View style={s.mainNav}><Pressable style={[s.navTile, mainView === 'home' && s.navTileActive]} onPress={() => setMainView('home')}><Text style={s.navIcon}>🏠</Text><Text style={s.navText}>DOMOV</Text></Pressable><Pressable style={[s.navTile, mainView === 'routine' && s.navTileActive]} onPress={() => setMainView('routine')}><Text style={s.navIcon}>🪥</Text><Text style={s.navText}>RUTINY</Text></Pressable><Pressable style={[s.navTile, mainView === 'activities' && s.navTileActive]} onPress={() => setMainView('activities')}><Text style={s.navIcon}>✨</Text><Text style={s.navText}>OBJAVUJ</Text></Pressable><Pressable style={[s.navTile, mainView === 'chat' && s.navTileActive]} onPress={() => setMainView('chat')}><Text style={s.navIcon}>🎙️</Text><Text style={s.navText}>ROZHOVOR</Text></Pressable></View>
          {mainView === 'routine' && <View style={s.card}>
            <Text style={s.sectionTitle}>DENNÁ RUTINA</Text>
            <View style={s.tabs}>
              <Pressable onPress={() => setMode('morning')} style={[s.tab, mode === 'morning' && s.tabActive]}><Text style={s.tabText}>☀ RÁNO</Text></Pressable>
              <Pressable onPress={() => setMode('evening')} style={[s.tab, mode === 'evening' && s.tabActive]}><Text style={s.tabText}>☾ VEČER</Text></Pressable>
            </View>
            <View style={s.progressRow}><Text style={s.note}>SPLNENÉ {completed.length}/{list.length}</Text><Text style={s.percent}>{progress}%</Text></View>
            <View style={s.progressTrack}><View style={[s.progressFill, { width: `${progress}%` as `${number}%` }]} /></View>
            {list.map(task => {
              const done = completed.includes(task);
              return <Pressable key={task} onPress={() => toggleTask(task)} style={s.task}><View style={[s.check, done && s.checked]}><Text style={s.checkText}>{done ? '✓' : ''}</Text></View><Text style={[s.taskText, done && s.doneText]}>{task}</Text></Pressable>;
            })}
            {allDone && <Text style={s.success}>✓ Výborne! Túto časť rutiny máš hotovú.</Text>}
          </View>}
          {mainView === 'activities' && <View style={s.card}>
            <Text style={s.sectionTitle}>VYBER SI AKTIVITU</Text>
            {!routineApproved && <Text style={s.note}>Aktivity odomkne rodič po dokončení rutiny a zadaní rodičovského PIN-u.</Text>}
            <View style={s.activities}>
              {['🎮 Hry', '📖 Rozprávky', '🎨 Kreslenie', '🧠 Učenie', '🦖 Objavovanie', '🎵 Rytmus'].map(x => <Pressable key={x} disabled={!routineApproved} style={[s.activity, activity === x && s.activitySelected, !routineApproved && { opacity: 0.4 }]} onPress={() => { setActivity(x); setActivityTopic(''); }}><Text style={s.activityText}>{routineApproved ? x : '🔒 ' + x}</Text></Pressable>)}
            </View>
            {!!activity && routineApproved && <View style={s.activityPanel}>
              <Text style={s.label}>{activity.toUpperCase()} – VYBER TÉMU</Text>
              {(activity.includes('Hry') ? ['Hádanky', 'Kvíz pre deti', 'Pamäťová hra', 'Uhádni zviera'] : activity.includes('Rozprávky') ? ['Rozprávka na dobrú noc', 'Dobrodružstvo', 'Vymysli vlastný príbeh'] : activity.includes('Kreslenie') ? ['Zvieratá', 'Vesmír', 'Rozprávková postava'] : activity.includes('Učenie') ? ['Čísla a počítanie', 'Písmená a slová', 'Farby a tvary', 'Angličtina'] : activity.includes('Objavovanie') ? ['Dinosaury', 'Vesmír', 'Ľudské telo', 'Príroda'] : ['Rytmické opakovanie', 'Riekanky', 'Zvuky zvierat']).map(topic => <Pressable key={topic} style={[s.topicButton, activityTopic === topic && s.topicSelected]} onPress={() => setActivityTopic(topic)}><Text style={s.activityText}>{topic}</Text></Pressable>)}
              {!!activityTopic && <Pressable style={s.primary} onPress={() => { setDraft('TEO, spusti so mnou bezpečnú detskú aktivitu: ' + activity + ', téma ' + activityTopic + '. Vysvetli pravidlá jednoducho po slovensky a veď ma krok za krokom. Pri hre mi dávaj vždy iba jednu otázku a počkaj na moju odpoveď.'); setMainView('chat'); setActivity(''); setActivityTopic(''); }}><Text style={s.primaryText}>SPUSTIŤ S TEOM</Text></Pressable>}
              <Pressable onPress={() => { setActivity(''); setActivityTopic(''); }}><Text style={s.secondaryText}>ZAVRIEŤ</Text></Pressable>
            </View>}
          </View>}
          {(mainView === 'chat' || mainView === 'home') && <View style={s.card}>
            <Text style={s.sectionTitle}>POKECÁME SI?</Text>
            <Text style={s.note}>Môžeš sa s Teom rozprávať textom alebo hlasom. Rodičovské potvrdenie sa vyžaduje iba na detské aktivity.</Text>
            {!apiToken ? <>
              <Text style={s.note}>Pre AI rozhovor sa pripoj k zabezpečenému účtu TEO cez cloud.</Text>
              <View style={s.tabs}>
                <Pressable onPress={() => { setAuthMode('login'); setAuthMessage(''); }} style={[s.tab, authMode === 'login' && s.tabActive]}><Text style={s.tabText}>PRIHLÁSENIE</Text></Pressable>
                <Pressable onPress={() => { setAuthMode('register'); setAuthMessage(''); }} style={[s.tab, authMode === 'register' && s.tabActive]}><Text style={s.tabText}>REGISTRÁCIA</Text></Pressable>
              </View>
              <TextInput value={authEmail} onChangeText={setAuthEmail} autoCapitalize="none" keyboardType="email-address" placeholder="E-mail" placeholderTextColor="#7893a8" style={s.field}/>
              <TextInput value={authPassword} onChangeText={setAuthPassword} secureTextEntry placeholder="Heslo (min. 10 znakov)" placeholderTextColor="#7893a8" style={s.field}/>
              {authMode === 'register' && !registrationEnabled && <Text style={s.note}>Registrácia je dostupná najviac pre dva účty.</Text>}
              <Pressable disabled={authBusy || (authMode === 'register' && !registrationEnabled)} style={[s.primary, (authBusy || (authMode === 'register' && !registrationEnabled)) && { opacity: 0.5 }]} onPress={authenticate}><Text style={s.primaryText}>{authBusy ? 'ČAKAJ…' : authMode === 'register' ? 'VYTVORIŤ ÚČET' : 'PRIHLÁSIŤ SA'}</Text></Pressable>
            </> : <>
              <View style={s.progressRow}><Text style={s.note}>TEO AI • CLOUD PRIPOJENÝ</Text><Pressable onPress={logoutCloud}><Text style={s.secondaryText}>ODHLÁSIŤ</Text></Pressable></View>
              <View style={s.chatBox}>{chat.slice(-6).map((line, i) => <Text key={i} style={s.chatLine}>{line}</Text>)}</View>
              <View style={s.voiceOnlyPanel}>
                <Pressable disabled={authBusy} onPress={() => {
                  if (voiceConversation || listening) {
                    setVoiceConversation(false); setListening(false); Speech.stop();
                    try { ExpoSpeechRecognitionModule.stop(); } catch {}
                    setSpeechStatus('HLASOVÝ ROZHOVOR POZASTAVENÝ.');
                  } else {
                    setVoiceConversation(true);
                    setSpeechStatus('PRIPRAV SA. TERAZ HOVOR.');
                    void startListening();
                  }
                }} style={[s.voiceButton, (listening || voiceConversation) && s.voiceButtonActive]}>
                  <Text style={s.voiceButtonIcon}>{listening ? '🎙️' : voiceConversation ? '⏹' : '🎤'}</Text>
                  <Text style={s.voiceButtonText}>{listening ? 'POČÚVAM ŤA' : voiceConversation ? 'UKONČIŤ ROZHOVOR' : 'ROZPRÁVAŤ SA S TEOM'}</Text>
                </Pressable>
                <Text style={s.voiceHint}>Hovor prirodzene po slovensky. TEO tvoju otázku automaticky odošle, odpovie nahlas a potom bude znovu počúvať.</Text>
                {!!speechStatus && <Text style={s.note}>{speechStatus}</Text>}
              </View>
            </>}
            {!!authMessage && <Text style={s.note}>{authMessage}</Text>}
          </View>}
        </ScrollView>
      )}
      <View style={s.footer}><Text style={s.footerText}>TEO AI • PROTOTYP • RODIČOVSKÝ DOHĽAD</Text></View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#07111f'},flex:{flex:1,paddingHorizontal:16},header:{flexDirection:'row',alignItems:'center',paddingVertical:12,borderBottomWidth:1,borderColor:'#1d3c54'},logo:{width:44,height:44,borderRadius:14,backgroundColor:'#123b52',borderWidth:1,borderColor:'#52d8ed',alignItems:'center',justifyContent:'center'},logoText:{color:'#9cf4ff',fontSize:26,fontWeight:'900'},brand:{flex:1,marginLeft:12},title:{color:'#e7fbff',fontSize:20,fontWeight:'900',letterSpacing:4},subtitle:{color:'#83a5b8',fontSize:8,letterSpacing:1.4},parentButton:{padding:10},parentIcon:{color:'#8eeeff',fontSize:23},status:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:10},dot:{width:8,height:8,borderRadius:8},green:{backgroundColor:'#44d7b1'},red:{backgroundColor:'#ffb45c'},statusText:{color:'#8daabb',fontSize:9,letterSpacing:1.5},content:{paddingBottom:18,gap:12},holoStage:{width:'100%',backgroundColor:'#061a2b',borderWidth:1,borderColor:'#167da5',borderRadius:24,padding:10,alignItems:'center',overflow:'hidden',shadowColor:'#00cfff',shadowOpacity:0.22,shadowRadius:18,elevation:9},holoTopLine:{width:'100%',flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:4,paddingTop:3,paddingBottom:1},liveBadge:{flexDirection:'row',alignItems:'center',gap:6,borderWidth:1,borderColor:'#1e806f',backgroundColor:'#0b302f',borderRadius:20,paddingHorizontal:10,paddingVertical:6},liveDot:{width:6,height:6,borderRadius:6,backgroundColor:'#55efbd'},liveText:{color:'#83f2d3',fontSize:8,fontWeight:'900',letterSpacing:1.2},holoTag:{color:'#74b6cc',fontSize:8,fontWeight:'800',letterSpacing:1.5},heroImage:{width:'100%',height:260},holoMessageBox:{width:'100%',borderTopWidth:1,borderTopColor:'#16445c',backgroundColor:'#092238',borderRadius:14,paddingHorizontal:10,paddingTop:9,paddingBottom:5},holoHint:{color:'#d2faff',fontSize:12,fontWeight:'700',textAlign:'center',paddingHorizontal:8},holoBottomLine:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9,paddingTop:7,paddingBottom:2},holoTouch:{color:'#51dfff',fontSize:8,fontWeight:'900',letterSpacing:2},holoSpark:{color:'#78eaff',fontSize:10,letterSpacing:2},holoTop:{width:'100%',flexDirection:'row',justifyContent:'space-between',alignItems:'center'},holoBrand:{color:'#48dfff',fontSize:20,fontWeight:'900',letterSpacing:2,textShadowColor:'#00bfff',textShadowRadius:12},holoWave:{color:'#39d9ff',fontSize:22,fontWeight:'900'},holoOrb:{width:230,height:230,borderRadius:120,borderWidth:2,borderColor:'#16cfff',backgroundColor:'#092e4c',alignItems:'center',justifyContent:'center',shadowColor:'#00bfff',shadowOpacity:0.9,shadowRadius:24,elevation:16},holoOrbRoutine:{borderColor:'#48f1cf',backgroundColor:'#0b3946'},holoFace:{width:190,height:190,borderRadius:100,borderWidth:1,borderColor:'#76eaff',backgroundColor:'#174d70',alignItems:'center',justifyContent:'center'},holoAvatar:{fontSize:112},holoName:{color:'#a9f6ff',fontSize:17,fontWeight:'900',letterSpacing:2,textAlign:'center'},holoCaption:{color:'#5bdcff',fontSize:9,fontWeight:'800',letterSpacing:1.2,textAlign:'center'},holoPlatform:{width:'90%',height:24,borderWidth:2,borderColor:'#12cfff',borderRadius:50,backgroundColor:'#0a3655',alignItems:'center',justifyContent:'center',shadowColor:'#00cfff',shadowOpacity:0.9,shadowRadius:16,elevation:12},platformBot:{color:'#8ff6ff',fontSize:16,fontWeight:'900'},holoShortcuts:{flexDirection:'row',justifyContent:'space-between',width:'100%'},holoShortcut:{width:46,height:46,borderRadius:12,borderWidth:1,borderColor:'#14bde8',backgroundColor:'#0a2b47',alignItems:'center',justifyContent:'center'},shortcutIcon:{fontSize:22},mainNav:{flexDirection:'row',gap:6,justifyContent:'space-between'},navTile:{flex:1,minHeight:66,borderWidth:1,borderColor:'#24516c',borderRadius:12,backgroundColor:'#0b2135',alignItems:'center',justifyContent:'center',gap:4},navTileActive:{borderColor:'#49e7ff',backgroundColor:'#10445d',shadowColor:'#27dfff',shadowOpacity:0.22,shadowRadius:9,elevation:4},navIcon:{fontSize:21},navText:{color:'#9deeff',fontSize:8,fontWeight:'900',letterSpacing:0.6},hero:{alignItems:'center',paddingVertical:12},orbit:{width:90,height:90,borderRadius:50,borderWidth:1,borderColor:'#36bcd4',backgroundColor:'#102b40',alignItems:'center',justifyContent:'center'},robot:{fontSize:48},heroTitle:{color:'#7cecff',fontWeight:'900',letterSpacing:3,marginTop:10},note:{color:'#93adbd',fontSize:11,lineHeight:17},card:{backgroundColor:'#0d2031',borderWidth:1,borderColor:'#28536d',borderRadius:18,padding:15,gap:11,shadowColor:'#00101e',shadowOpacity:0.25,shadowRadius:10,elevation:3},sectionTitle:{color:'#82eafa',fontSize:12,fontWeight:'900',letterSpacing:1.7},tabs:{flexDirection:'row',gap:8},tab:{flex:1,padding:10,borderWidth:1,borderColor:'#31566c',borderRadius:9,alignItems:'center'},tabActive:{backgroundColor:'#164359',borderColor:'#64dff0'},tabText:{color:'#d2edf2',fontSize:11,fontWeight:'800'},progressRow:{flexDirection:'row',justifyContent:'space-between'},percent:{color:'#8cecf7',fontSize:11,fontWeight:'800'},progressTrack:{height:6,backgroundColor:'#1b3548',borderRadius:6,overflow:'hidden'},progressFill:{height:6,backgroundColor:'#42cdbb'},task:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:5},check:{width:23,height:23,borderWidth:1,borderColor:'#568398',borderRadius:6,alignItems:'center',justifyContent:'center'},checked:{backgroundColor:'#45cdb2',borderColor:'#45cdb2'},checkText:{color:'#07111f',fontWeight:'900'},taskText:{color:'#d8eaf0',fontSize:12},doneText:{color:'#729d96',textDecorationLine:'line-through'},success:{color:'#66e6c6',fontSize:11,fontWeight:'800'},activities:{flexDirection:'row',flexWrap:'wrap',gap:8},activity:{width:'48%',padding:12,borderWidth:1,borderColor:'#31566c',borderRadius:10,backgroundColor:'#10283b'},activitySelected:{borderColor:'#4ed9ef',backgroundColor:'#103b50'},topicButton:{padding:11,marginTop:7,borderWidth:1,borderColor:'#28536b',borderRadius:12,backgroundColor:'#0b263a'},topicSelected:{borderColor:'#4ed9ef',backgroundColor:'#103b50'},activityText:{color:'#d6f5f8',fontSize:12,fontWeight:'700'},activityPanel:{padding:10,backgroundColor:'#071a29',borderRadius:9,gap:8},chatBox:{gap:6},chatLine:{color:'#d2e5ed',fontSize:12,lineHeight:18},voiceOnlyPanel:{alignItems:'center',gap:12,paddingVertical:12},voiceButton:{width:'100%',minHeight:92,borderRadius:18,backgroundColor:'#42c9da',alignItems:'center',justifyContent:'center',gap:6,borderWidth:1,borderColor:'#8df3ff'},voiceButtonActive:{backgroundColor:'#12617a',borderColor:'#6cf1e2'},voiceButtonIcon:{fontSize:30},voiceButtonText:{color:'#06121e',fontWeight:'900',fontSize:12,letterSpacing:1},voiceHint:{color:'#93adbd',fontSize:11,lineHeight:17,textAlign:'center'},footer:{paddingVertical:12,alignItems:'center'},footerText:{color:'#66879c',fontSize:8,letterSpacing:1.2},parentPanel:{paddingTop:20,gap:13},label:{color:'#a9c5d2',fontSize:10,letterSpacing:1.2},field:{borderWidth:1,borderColor:'#31566c',backgroundColor:'#091827',borderRadius:9,padding:13,color:'#fff'},primary:{backgroundColor:'#42c9da',padding:14,borderRadius:9,alignItems:'center'},primaryText:{color:'#06121e',fontWeight:'900',fontSize:11},secondary:{borderWidth:1,borderColor:'#42c9da',padding:12,borderRadius:9,alignItems:'center'},secondaryText:{color:'#8eeeff',fontSize:10,fontWeight:'800'},error:{color:'#ff9d9d',fontSize:11},back:{marginTop:12,padding:12,alignItems:'center'},nightPanel:{flex:1,alignItems:'center',justifyContent:'center',gap:16,padding:20},moon:{fontSize:70},nightTitle:{color:'#9ceefa',fontSize:18,fontWeight:'900',letterSpacing:2},nightTime:{color:'#e9fbff',fontSize:42,fontWeight:'200'},activityPanelText:{color:'#fff'}
});
