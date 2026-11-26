import * as Speech from 'expo-speech';
import React, { useEffect, useState } from 'react';
import { ScrollView, Share, Text, View } from 'react-native';
import { briefing } from '../lib/agenda';
import { useAgenda } from '../store';
import { Btn, s } from '../ui/kit';
import { openWhatsApp } from '../ui/People';

export default function BriefingScreen() {
  const { st, dev, unlocked } = useAgenda();
  const [text] = useState(() => briefing(st, dev, unlocked));
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => { Speech.stop(); }, []);
  const listen = () => {
    if (speaking) {
      Speech.stop();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    // La synthèse vocale du téléphone fonctionne sans connexion.
    Speech.speak(text.replace(/^- /gm, ''), { language: 'fr-FR', rate: 0.95, onDone: () => setSpeaking(false), onStopped: () => setSpeaking(false), onError: () => setSpeaking(false) });
  };
  return (
    <ScrollView contentContainerStyle={[s.pad, { paddingTop: 16, paddingBottom: 60, gap: 16 }]}>
      <Text style={[s.body, { fontSize: 17, lineHeight: 27 }]} selectable>{text}</Text>
      <View style={[s.row, { flexWrap: 'wrap' }]}>
        <Btn primary title={speaking ? 'Arrêter' : 'Écouter'} onPress={listen} />
        <Btn title="Envoyer sur WhatsApp" onPress={() => openWhatsApp(text.replace(/^- /gm, '• '))} />
        <Btn title="Partager" onPress={() => Share.share({ message: text }).catch(() => {})} />
      </View>
    </ScrollView>
  );
}
