import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { colors, radius, space, type } from '../theme';
import { useI18n } from '../i18n';
import { toISODate, parseDate } from '../lib/id';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Screen({ children, scroll = true, padded = true, edges }: { children: React.ReactNode; scroll?: boolean; padded?: boolean; edges?: ('top' | 'bottom')[] }) {
  const content = padded ? { paddingHorizontal: space.lg, paddingBottom: 40 } : undefined;
  return (
    <SafeAreaView style={s.screen} edges={edges ?? ['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView contentContainerStyle={content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, content]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Header({ title, back = true, right, icon }: { title: string; back?: boolean; right?: React.ReactNode; icon?: IconName }) {
  const { isRTL, t } = useI18n();
  return (
    <View style={s.header}>
      {back ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={s.headerBtn}>
          <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={26} color={colors.white} />
        </Pressable>
      ) : icon ? (
        <View style={s.headerBtn}>
          <Ionicons name={icon} size={22} color={colors.white} />
        </View>
      ) : null}
      <Text style={[type.title, { flex: 1 }]} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  if (onPress)
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}>
        {children}
      </Pressable>
    );
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, style }: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; icon?: IconName; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const bg = variant === 'primary' ? colors.electric : variant === 'danger' ? 'rgba(255,84,112,0.14)' : variant === 'secondary' ? colors.cardHigh : 'transparent';
  const fg = variant === 'danger' ? colors.danger : variant === 'ghost' ? colors.cyan : colors.white;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, variant === 'secondary' && { borderWidth: 1, borderColor: colors.border }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Ionicons name={icon} size={18} color={fg} style={{ marginEnd: 8 }} />}
          <Text style={{ color: fg, fontSize: 16, fontWeight: '600' }}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconBadge({ name, color = colors.electric, size = 44, bg }: { name: IconName; color?: string; size?: number; bg?: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg ?? 'rgba(38,159,255,0.12)', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={size * 0.5} color={color} />
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { isRTL } = useI18n();
  return (
    <View style={s.sectionHeader}>
      <Text style={type.section}>{title}</Text>
      {action && onAction && (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ color: colors.cyan, fontSize: 13, fontWeight: '600' }}>{action} </Text>
          <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={13} color={colors.cyan} />
        </Pressable>
      )}
    </View>
  );
}

export function Row({ icon, iconColor, title, subtitle, meta, right, onPress, danger }: { icon?: IconName; iconColor?: string; title: string; subtitle?: string; meta?: string; right?: React.ReactNode; onPress?: () => void; danger?: boolean }) {
  return (
    <Card onPress={onPress} style={s.row} accessibilityLabel={title}>
      {icon && <IconBadge name={icon} color={iconColor ?? colors.electric} />}
      <View style={{ flex: 1, marginHorizontal: space.md }}>
        <Text style={[type.body, { fontWeight: '600' }, danger && { color: colors.danger }]} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={[type.small, { color: colors.white, marginTop: 2 }]} numberOfLines={2}>{subtitle}</Text>}
        {!!meta && <Text style={[type.tiny, { marginTop: 2 }]}>{meta}</Text>}
      </View>
      {right}
    </Card>
  );
}

export function Chips<T extends string>({ options, value, onChange, scroll = true }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; scroll?: boolean }) {
  const inner = options.map((o) => {
    const active = o.value === value;
    return (
      <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onChange(o.value)} style={[s.chip, active && s.chipActive]}>
        <Text style={{ color: active ? colors.white : colors.muted, fontWeight: active ? '700' : '500', fontSize: 13 }}>{o.label}</Text>
      </Pressable>
    );
  });
  if (!scroll) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{inner}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
      {inner}
    </ScrollView>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string | null }) {
  const { isRTL } = useI18n();
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.faint}
        accessibilityLabel={label}
        {...props}
        style={[s.input, { textAlign: isRTL ? 'right' : 'left' }, props.multiline && { minHeight: 90, textAlignVertical: 'top', paddingTop: 12 }, error && { borderColor: colors.danger }, props.style]}
      />
      {!!error && <Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>{error}</Text>}
    </View>
  );
}

export function DateField({ label, value, onChange, optional = true, mode = 'date' }: { label: string; value: string | null; onChange: (v: string | null) => void; optional?: boolean; mode?: 'date' | 'datetime' }) {
  const { formatDate, t } = useI18n();
  const [show, setShow] = useState<null | 'date' | 'time'>(null);
  const current = value ? parseDate(value) : new Date();
  const display = value ? (mode === 'datetime' && value.length > 10 ? `${formatDate(value)} ${parseDate(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : formatDate(value)) : t('common.notSet');
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={s.label}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setShow('date')} style={[s.input, { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
          <Text style={{ color: value ? colors.white : colors.faint, fontSize: 15 }}>{display}</Text>
          <Ionicons name="calendar-outline" size={18} color={colors.muted} />
        </Pressable>
        {mode === 'datetime' && value && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.time')} onPress={() => setShow('time')} style={[s.input, { justifyContent: 'center' }]}>
            <Ionicons name="time-outline" size={18} color={colors.muted} />
          </Pressable>
        )}
        {optional && value && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.clear')} onPress={() => onChange(null)} style={[s.input, { justifyContent: 'center' }]}>
            <Ionicons name="close" size={18} color={colors.muted} />
          </Pressable>
        )}
      </View>
      {show && (
        <DateTimePicker
          value={current}
          mode={show}
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          themeVariant="dark"
          onChange={(e, d) => {
            setShow(Platform.OS === 'ios' && show === 'date' ? show : null);
            if (e.type === 'dismissed' || !d) return;
            if (mode === 'datetime') {
              const base = value && value.length > 10 ? parseDate(value) : new Date(current.setHours(9, 0, 0, 0));
              if (show === 'date') base.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
              else base.setHours(d.getHours(), d.getMinutes(), 0, 0);
              onChange(base.toISOString());
            } else onChange(toISODate(d));
            if (Platform.OS === 'ios') setShow(null);
          }}
        />
      )}
    </View>
  );
}

export function ToggleRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <View style={[s.card, { flexDirection: 'row', alignItems: 'center', marginBottom: space.sm }]}>
      <View style={{ flex: 1 }}>
        <Text style={type.body}>{label}</Text>
        {!!hint && <Text style={[type.tiny, { marginTop: 3 }]}>{hint}</Text>}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: colors.electric, false: colors.border }} thumbColor={colors.white} />
    </View>
  );
}

export function EmptyState({ icon, title, body, action, onAction }: { icon: IconName; title: string; body?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20 }}>
      <IconBadge name={icon} size={64} color={colors.cyan} />
      <Text style={[type.section, { marginTop: 14, textAlign: 'center' }]}>{title}</Text>
      {!!body && <Text style={[type.small, { textAlign: 'center', marginTop: 6, lineHeight: 19 }]}>{body}</Text>}
      {action && onAction && <Button title={action} onPress={onAction} style={{ marginTop: 18, paddingHorizontal: 24 }} />}
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ padding: 40, alignItems: 'center' }}>
      <ActivityIndicator color={colors.cyan} />
    </View>
  );
}

export function Banner({ text, tone = 'info', icon }: { text: string; tone?: 'info' | 'warning' | 'danger' | 'success'; icon?: IconName }) {
  const c = tone === 'warning' ? colors.warning : tone === 'danger' ? colors.danger : tone === 'success' ? colors.success : colors.cyan;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: `${c}1A`, borderWidth: 1, borderColor: `${c}40`, marginBottom: space.md }}>
      <Ionicons name={icon ?? (tone === 'success' ? 'checkmark-circle' : tone === 'info' ? 'information-circle' : 'warning')} size={18} color={c} />
      <Text style={{ color: colors.white, fontSize: 13, flex: 1, lineHeight: 18 }}>{text}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.midnight },
  header: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: 8, minHeight: 56 },
  headerBtn: { width: 34, alignItems: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  btn: { height: 52, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', padding: space.md, marginBottom: space.sm },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.navy, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.electric, borderColor: colors.electric },
  label: { color: colors.muted, fontSize: 13, marginBottom: 6, fontWeight: '500' },
  input: { backgroundColor: colors.navy, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, color: colors.white, fontSize: 15, paddingHorizontal: 14, height: 50 },
});
