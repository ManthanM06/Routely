import { Pressable, Text, View, type TextProps, type ViewStyle } from 'react-native';
import { radius, space, target, type, useColors } from '../theme/tokens';

export function Label({
  kind = 'body',
  muted,
  style,
  ...props
}: TextProps & { kind?: keyof typeof type; muted?: boolean }) {
  const c = useColors();
  return <Text {...props} style={[type[kind], { color: muted ? c.quiet : c.ink }, style]} />;
}
export function Button({
  label,
  onPress,
  active = false,
  disabled = false,
  style,
  hint,
}: {
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  hint?: string;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ?? label}
      disabled={disabled}
      accessibilityState={{ disabled, selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: target,
          minWidth: target,
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: space.sm,
          borderRadius: radius.sm,
          backgroundColor: active ? c.ink : c.ground,
          opacity: pressed || disabled ? 0.55 : 1,
        },
        style,
      ]}
    >
      <Label kind="small" style={{ color: active ? c.paper : c.ink, fontWeight: '600' }}>
        {label}
      </Label>
    </Pressable>
  );
}
export function Rule() {
  const c = useColors();
  return <View style={{ height: 0.5, backgroundColor: c.hair }} />;
}
