import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, Platform, UIManager, type ViewStyle } from 'react-native';

/**
 * Animations d'Harmony : discrètes, rapides, et coupées si le téléphone demande de réduire les animations.
 */
export const native = Platform.OS !== 'web';
let reduced = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => (reduced = !!v)).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => (reduced = !!v));
export const reduceMotion = () => reduced;

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  try {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  } catch {
    // Nouvelle architecture : déjà actif.
  }
}

/** Anime la prochaine mise en page : éléments ajoutés, retirés ou déplacés dans les listes. */
export function animateLayout() {
  if (reduced || !native) return;
  LayoutAnimation.configureNext({
    duration: 220,
    create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    update: { type: LayoutAnimation.Types.easeInEaseOut },
    delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  });
}

/** Petites vibrations : cocher, valider, payer. */
export const haptic = {
  tap: () => native && Haptics.selectionAsync().catch(() => {}),
  done: () => native && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  light: () => native && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
};

/** Apparition en fondu avec une légère montée ; `index` décale l'apparition (effet cascade). */
export function FadeIn({ children, index = 0, style }: { children: React.ReactNode; index?: number; style?: ViewStyle }) {
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) return;
    Animated.timing(v, { toValue: 1, duration: 260, delay: Math.min(index, 10) * 40, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [v, index]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Rebond court quand `trigger` change (case cochée, paiement validé). */
export function useBounce(trigger: unknown) {
  const s = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduced) return;
    s.setValue(0.8);
    Animated.spring(s, { toValue: 1, friction: 4, tension: 160, useNativeDriver: native }).start();
  }, [trigger, s]);
  return s;
}

/** Pulsation continue (point « maintenant »). */
export function usePulse() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: native }),
        Animated.timing(v, { toValue: 0, duration: 900, easing: Easing.in(Easing.quad), useNativeDriver: native }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v;
}

/** Valeur qui suit une cible en douceur (barres de progression, indicateur du sélecteur). */
export function useSmooth(target: number, duration = 380) {
  const v = useRef(new Animated.Value(target)).current;
  useEffect(() => {
    if (reduced) {
      v.setValue(target);
      return;
    }
    Animated.timing(v, { toValue: target, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [target, v, duration]);
  return v;
}
