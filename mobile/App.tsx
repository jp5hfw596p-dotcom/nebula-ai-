import React from 'react';
import { SafeAreaView, StatusBar, StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#050b14" />
      <View style={styles.container}>
        <Text style={styles.robot}>🤖</Text>
        <Text style={styles.title}>TEO AI</Text>
        <Text style={styles.subtitle}>DIAGNOSTICKÁ VERZIA</Text>
        <Text style={styles.message}>Ahoj Teo! Aplikácia sa úspešne spustila.</Text>
        <Text style={styles.note}>Teraz overujeme stabilitu na tomto telefóne. Lokálna AI bude pridaná po potvrdení, že základná aplikácia funguje.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#050b14' },
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  robot: { fontSize: 64, marginBottom: 18 },
  title: { color: '#eafaff', fontSize: 32, fontWeight: '800', letterSpacing: 5 },
  subtitle: { color: '#66eaff', fontSize: 12, letterSpacing: 3, marginTop: 10 },
  message: { color: '#d2e3ed', fontSize: 18, textAlign: 'center', marginTop: 36 },
  note: { color: '#8ba6b7', fontSize: 13, textAlign: 'center', lineHeight: 21, marginTop: 18 }
});
