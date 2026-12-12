import { type ReactNode, useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { elevation, radius, useColors } from '../theme/tokens';
export function heights(height: number) {
  return [122, Math.max(165, height * 0.48), height - 8];
}
export default function Sheet({
  height,
  snap,
  setSnap,
  children,
}: {
  height: number;
  snap: number;
  setSnap: (n: number) => void;
  children: ReactNode;
}) {
  const c = useColors();
  const stops = heights(height);
  const target = stops[snap];
  const size = useSharedValue(target),
    start = useSharedValue(0);
  useEffect(() => {
    size.set(withTiming(target, { duration: 220 }));
  }, [target, size]);
  const pan = usePanGesture({
    onActivate: () => {
      start.set(size.get());
    },
    onUpdate: (e) => {
      size.set(Math.min(stops[2], Math.max(stops[0], start.get() - e.translationY)));
    },
    onDeactivate: (e) => {
      const projected = size.get() - e.velocityY * 0.14;
      const next =
        projected < (stops[0] + stops[1]) / 2 ? 0 : projected < (stops[1] + stops[2]) / 2 ? 1 : 2;
      size.set(withTiming(stops[next], { duration: 220 }));
      scheduleOnRN(setSnap, next);
    },
  });
  const style = useAnimatedStyle(() => ({ height: size.get() }));
  return (
    <Animated.View
      style={[
        elevation,
        {
          position: 'absolute',
          bottom: 0,
          width: '100%',
          backgroundColor: c.paper,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
        },
        style,
      ]}
    >
      <GestureDetector gesture={pan}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={snap === 2 ? 'Collapse journeys' : 'Expand journeys'}
          onPress={() => setSnap((snap + 1) % 3)}
          style={{ height: 48, justifyContent: 'center', alignItems: 'center' }}
        >
          <View style={{ height: 4, width: 44, borderRadius: 2, backgroundColor: c.quiet }} />
        </Pressable>
      </GestureDetector>
      <ScrollView
        key={snap}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 12 }}
      >
        {children}
      </ScrollView>
    </Animated.View>
  );
}
