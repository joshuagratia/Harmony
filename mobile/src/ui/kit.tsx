import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { haptic, native, reduceMotion, useBounce, useSmooth } from './motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CAT_TONE, addDays, cap, dayShort, fmtMonth, holidayOf, iso, isTime, m2t, parseISO, startOfWeek, t2m, todayISO } from '../lib/dates';
import type { Item } from '../lib/agenda';
import { useAgenda } from '../store';

export const C = {
  bg: '#FFFFFF',
  ink: '#111111',
  mute: '#5f6368',
  line: '#E5E5E5',
  soft: '#F6F6F6',
  danger: '#000000',
};

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { paddingHorizontal: 16 },
  h1: { fontSize: 30, fontWeight: '700', color: C.ink, letterSpacing: -0.5 },
  h2: { fontSize: 18, fontWeight: '700', color: C.ink },
  body: { fontSize: 16, color: C.ink },
  small: { fontSize: 13, color: C.mute },
  label: { fontSize: 14, fontWeight: '600', color: C.ink, marginBottom: 6 },
  input: { minHeight: 46, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, fontSize: 16, color: C.ink, backgroundColor: C.soft },
  rule: { height: 1, backgroundColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  empty: { fontSize: 15, color: C.mute, paddingVertical: 14 },
});

export function Btn({ title, onPress, primary, small, disabled, style, accessibilityLabel }: { title: string; onPress: () => void; primary?: boolean; small?: boolean; disabled?: boolean; style?: ViewStyle; accessibilityLabel?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        { minHeight: small ? 36 : 46, paddingHorizontal: small ? 12 : 16, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
        primary ? { backgroundColor: C.ink, borderColor: C.ink } : { backgroundColor: C.bg, borderColor: C.line },
        pressed && { opacity: 0.6 },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text style={{ color: primary ? '#fff' : C.ink, fontSize: small ? 14 : 16, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={() => { haptic.tap(); onPress(); }}
      style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1, borderColor: on ? C.ink : C.line, backgroundColor: on ? C.ink : C.bg, justifyContent: 'center' }}
    >
      <Text style={{ color: on ? '#fff' : C.ink, fontSize: 14, fontWeight: '500' }}>{label}</Text>
    </Pressable>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const idx = Math.max(0, options.findIndex(([v]) => v === value));
  const pos = useSmooth(idx, 240);
  const [w, setW] = useState(0);
  const seg = options.length ? w / options.length : 0;
  const label = (l: string, color: string) => <Text style={{ color, fontWeight: '600', fontSize: 14 }} numberOfLines={1}>{l}</Text>;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width - 2)} style={{ flexDirection: 'row', borderWidth: 1, borderColor: C.line, borderRadius: 10, overflow: 'hidden' }}>
      {options.map(([v, l]) => (
        <Pressable key={v} accessibilityRole="button" accessibilityState={{ selected: v === value }} onPress={() => { haptic.tap(); onChange(v); }} style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: seg > 0 ? 'transparent' : v === value ? C.ink : C.bg }}>
          {label(l, seg > 0 || v !== value ? C.ink : '#fff')}
        </Pressable>
      ))}
      {seg > 0 && (
        // Pastille noire qui glisse ; elle porte sa propre copie des libellés en blanc, décalée en sens inverse.
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: seg, overflow: 'hidden', backgroundColor: C.ink, transform: [{ translateX: Animated.multiply(pos, seg) }] }}>
          <Animated.View style={{ flexDirection: 'row', width: w, height: '100%', transform: [{ translateX: Animated.multiply(pos, -seg) }] }}>
            {options.map(([v, l]) => (
              <View key={v} style={{ width: seg, alignItems: 'center', justifyContent: 'center' }}>{label(l, '#fff')}</View>
            ))}
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

export function Field({ label, style, ...p }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#8a8a8a" style={[s.input, p.multiline && { minHeight: 96, paddingTop: 10, textAlignVertical: 'top' }, style]} {...p} />
    </View>
  );
}

/** Saisie d'heure HH:MM avec boutons ±15 min. */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [txt, setTxt] = useState(value);
  useEffect(() => setTxt(value), [value]);
  const step = (n: number) => onChange(m2t(Math.max(0, Math.min(1425, t2m(isTime(value) ? value : '09:00') + n))));
  return (
    <View>
      <Text style={s.label}>{label}</Text>
      <View style={s.row}>
        <Btn small title="−" accessibilityLabel={`${label} moins 15 minutes`} onPress={() => step(-15)} />
        <TextInput
          value={txt}
          onChangeText={(t) => {
            const c = t.replace(/[^\d:h]/g, '').replace('h', ':');
            setTxt(c);
            const m = /^(\d{1,2}):?(\d{2})$/.exec(c);
            if (m && +m[1] < 24 && +m[2] < 60) onChange(`${m[1].padStart(2, '0')}:${m[2]}`);
          }}
          onBlur={() => setTxt(value)}
          keyboardType="numbers-and-punctuation"
          accessibilityLabel={label}
          maxLength={5}
          style={[s.input, { flex: 1, minWidth: 0, width: 0, textAlign: 'center', fontVariant: ['tabular-nums'] }]}
        />
        <Btn small title="+" accessibilityLabel={`${label} plus 15 minutes`} onPress={() => step(15)} />
      </View>
    </View>
  );
}

/** Grille d'un mois (lundi en premier). `marks` donne les tons des pastilles d'un jour. */
export function MonthGrid({ month, selected, onSelect, marks, compact }: { month: Date; selected: string; onSelect: (d: string) => void; marks?: (d: string) => string[]; compact?: boolean }) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = startOfWeek(first);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const n = Math.ceil((((first.getDay() + 6) % 7) + last.getDate()) / 7) * 7;
  const today = todayISO();
  const days = Array.from({ length: n }, (_, i) => addDays(start, i));
  return (
    <View>
      <View style={{ flexDirection: 'row', paddingBottom: 6 }}>
        {['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map((d) => (
          <Text key={d} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: C.mute }}>{d}</Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderColor: C.line }}>
        {days.map((d) => {
          const k = iso(d), out = d.getMonth() !== month.getMonth(), sel = k === selected, tod = k === today;
          const m = marks ? marks(k) : [];
          return (
            <Pressable
              key={k}
              onPress={() => onSelect(k)}
              accessibilityRole="button"
              accessibilityLabel={`${d.getDate()} ${fmtMonth(d)}, ${m.length} élément${m.length > 1 ? 's' : ''}${holidayOf(k) ? ', jour férié' : ''}`}
              style={{ width: `${100 / 7}%`, height: compact ? 44 : 62, alignItems: 'center', paddingTop: 5, borderBottomWidth: 1, borderColor: C.line, backgroundColor: sel ? C.soft : out ? '#FBFBFB' : C.bg }}
            >
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: tod ? C.ink : 'transparent', borderWidth: sel && !tod ? 1.5 : 0, borderColor: C.ink }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: tod ? '#fff' : out ? '#9a9a9a' : C.ink }}>{d.getDate()}</Text>
              </View>
              {!compact && (
                <View style={{ flexDirection: 'row', gap: 3, marginTop: 4 }}>
                  {m.slice(0, 4).map((t, i) => (
                    <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: t }} />
                  ))}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Choix d'une date dans une fenêtre. */
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => parseISO(value || todayISO()));
  const d = parseISO(value || todayISO());
  return (
    <View style={{ flex: 1, marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} : ${dayShort(d)} ${d.getDate()} ${fmtMonth(d)}`} onPress={() => { setMonth(d); setOpen(true); }} style={[s.input, { justifyContent: 'center' }]}>
        <Text style={s.body}>{`${dayShort(d)} ${d.getDate()} ${fmtMonth(d)}`}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.35)', justifyContent: 'center', padding: 16 }} onPress={() => setOpen(false)}>
          <Pressable style={{ backgroundColor: C.bg, borderRadius: 16, padding: 14 }} onPress={() => {}}>
            <View style={[s.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
              <Btn small title="‹" accessibilityLabel="Mois précédent" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} />
              <Text style={s.h2}>{cap(fmtMonth(month))}</Text>
              <Btn small title="›" accessibilityLabel="Mois suivant" onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} />
            </View>
            <MonthGrid compact month={month} selected={value} onSelect={(k) => { onChange(k); setOpen(false); }} />
            <View style={[s.row, { justifyContent: 'flex-end', marginTop: 12 }]}>
              <Btn small title="Aujourd’hui" onPress={() => { onChange(todayISO()); setOpen(false); }} />
              <Btn small title="Fermer" onPress={() => setOpen(false)} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/** Ligne d'événement : heure suspendue à gauche, titre et détails à droite. */
export function ItemRow({ it, onPress, compact }: { it: Item; onPress?: () => void; compact?: boolean }) {
  const tone = CAT_TONE[it.tone];
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${it.all ? 'Toute la journée' : it.start}, ${it.title}, ${it.meta}`}
      style={({ pressed }) => [{ flexDirection: 'row', gap: 12, paddingVertical: compact ? 7 : 10, borderBottomWidth: 1, borderColor: C.line }, pressed && { backgroundColor: C.soft }]}
    >
      <View style={{ width: 58 }}>
        <Text style={{ fontSize: compact ? 15 : 17, fontWeight: '700', color: C.ink, fontVariant: ['tabular-nums'] }}>{it.all ? 'Journée' : it.start}</Text>
        {!it.all && <Text style={[s.small, { fontVariant: ['tabular-nums'] }]}>{it.end}</Text>}
      </View>
      <View style={{ flex: 1, borderLeftWidth: 3, borderLeftColor: tone, borderStyle: it.prop ? 'dashed' : 'solid', paddingLeft: 10, backgroundColor: it.focus ? '#F2F2F2' : undefined }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: it.kind === 'hol' ? C.mute : C.ink, fontStyle: it.kind === 'hol' ? 'italic' : 'normal' }}>{it.title}</Text>
        <Text style={s.small} numberOfLines={2}>{it.meta}</Text>
        {it.depart ? <Text style={{ fontSize: 13, fontWeight: '700', color: C.ink }}>Partir à {it.depart}</Text> : null}
      </View>
    </Pressable>
  );
}

export function ToastBar() {
  const { toast, undo, hideToast } = useAgenda();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(hideToast, 6000);
    return () => clearTimeout(t);
  }, [toast, hideToast]);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!toast) return;
    anim.setValue(reduceMotion() ? 1 : 0);
    Animated.spring(anim, { toValue: 1, friction: 8, tension: 90, useNativeDriver: native }).start();
  }, [toast, anim]);
  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 70, alignItems: 'center' }}>
      <Animated.View accessibilityLiveRegion="polite" style={{ opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }], backgroundColor: C.ink, borderRadius: 12, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 12, maxWidth: 520 }}>
        <Text style={{ color: '#fff', fontSize: 15, flexShrink: 1 }}>{toast.text}</Text>
        {toast.undo && (
          <Pressable accessibilityRole="button" onPress={undo} style={{ borderWidth: 1, borderColor: '#fff', borderRadius: 8, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '600' }}>Annuler</Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

export function Header({ title, right }: { title: string; right?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.pad, { paddingTop: insets.top + 8, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: C.bg }]}>
      <Text style={[s.h1, { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">{cap(title)}</Text>
      {right}
    </View>
  );
}

/** Rond à cocher (tâches, étapes du fil de la journée). `weight` épaissit le trait selon la priorité. */
export function Check({ on, onPress, label, weight = 2, size = 26 }: { on: boolean; onPress: () => void; label: string; weight?: number; size?: number }) {
  const scale = useBounce(on);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      hitSlop={10}
      onPress={() => { if (on) haptic.tap(); else haptic.done(); onPress(); }}
    >
      <Animated.View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: weight, borderColor: C.ink, backgroundColor: on ? C.ink : C.bg, alignItems: 'center', justifyContent: 'center', transform: [{ scale }] }}>
        {on && <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.5 }}>✓</Text>}
      </Animated.View>
    </Pressable>
  );
}
