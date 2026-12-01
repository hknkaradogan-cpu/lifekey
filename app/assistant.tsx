import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, Share, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header, s as ui, Banner } from '../src/components/ui';
import { RewardOffer } from '../src/components/RewardOffer';
import { useStore } from '../src/store';
import { useI18n } from '../src/i18n';
import { supabase } from '../src/lib/supabase';
import { answerLocally, AssistantAnswer, buildContext } from '../src/lib/assistant';
import { colors, radius, space, type } from '../src/theme';
import { uuid } from '../src/lib/id';

interface Msg {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  answer?: AssistantAnswer;
  engine?: 'device' | 'cloud';
}

function Bot() {
  return (
    <View style={{ alignItems: 'center', marginTop: 20 }} accessibilityElementsHidden>
      <View style={{ width: 96, height: 84, borderRadius: 34, backgroundColor: colors.electric, alignItems: 'center', justifyContent: 'center', shadowColor: colors.cyan, shadowOpacity: 0.6, shadowRadius: 18, elevation: 8 }}>
        <View style={{ width: 70, height: 46, borderRadius: 20, backgroundColor: colors.midnight, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <View style={{ width: 10, height: 14, borderRadius: 5, backgroundColor: colors.cyan }} />
          <View style={{ width: 10, height: 14, borderRadius: 5, backgroundColor: colors.cyan }} />
        </View>
      </View>
      <View style={{ position: 'absolute', top: 30, left: -8, width: 12, height: 26, borderRadius: 6, backgroundColor: colors.cyan }} />
      <View style={{ position: 'absolute', top: 30, right: -8, width: 12, height: 26, borderRadius: 6, backgroundColor: colors.cyan }} />
    </View>
  );
}

export default function Assistant() {
  const store = useStore();
  const { data, prefs, mode, isPremium, limits, rewards } = store;
  const { t, lang, formatDate, formatMoney, isRTL } = useI18n();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [limitHit, setLimitHit] = useState(false);
  const [aiLeft, setAiLeft] = useState<number | null>(null);
  const listRef = useRef<FlatList<Msg>>(null);

  const records = { documents: data.documents, payments: data.recurring_payments, reminders: data.reminders, expenses: data.expenses, trips: data.trips };
  const cloudAI = mode === 'cloud' && prefs.ai_consent && !!supabase;
  useEffect(() => {
    if (!cloudAI) return;
    supabase!.rpc('ai_remaining').then(({ data: n }) => typeof n === 'number' && setAiLeft(n), () => {});
  }, [cloudAI, rewards.aiToday]);

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    setInput('');
    setMsgs((m) => [...m, { id: uuid(), role: 'user', text: question }]);
    setBusy(true);
    let answer: AssistantAnswer | null = null;
    let engine: 'device' | 'cloud' = 'device';
    try {
      if (cloudAI) {
        // The daily allowance (free / premium / rewarded-ad bonus) is decided by the server.
        const { data: remaining } = await supabase!.rpc('ai_remaining');
        if (typeof remaining === 'number' && remaining <= 0) {
          setLimitHit(true);
          setAiLeft(0);
          answer = { facts: [t('ai.limitReached', { n: limits.ai_per_day })], suggestions: isPremium ? [] : [t('ai.upgradeForMore')], sources: [] };
        } else {
          const { data: res, error } = await supabase!.functions.invoke('ai-assistant', { body: { mode: 'chat', question, language: lang, context: buildContext(records) } });
          if (error) {
            const status = (error as any)?.context?.status;
            if (status === 429) {
              setLimitHit(true);
              setAiLeft(0);
              answer = { facts: [t('ai.limitReached', { n: limits.ai_per_day })], suggestions: isPremium ? [] : [t('ai.upgradeForMore')], sources: [] };
            } else throw error;
          } else {
            const routeFor = (s: { type: string; id: string }) => (s.type === 'document' ? `/document/${s.id}` : s.type === 'payment' ? `/payment/edit?id=${s.id}` : s.type === 'trip' ? `/trip/${s.id}` : `/reminder/edit?id=${s.id}`);
            answer = { facts: res.facts ?? [], suggestions: res.suggestions ?? [], draft: res.draft ?? undefined, sources: (res.sources ?? []).map((s: any) => ({ label: s.label ?? s.type, route: routeFor(s) })) };
            engine = 'cloud';
            if (typeof remaining === 'number') setAiLeft(remaining - 1);
          }
        }
      }
    } catch {
      answer = null; // fall back to on-device answers
    }
    if (!answer) answer = answerLocally(question, records, t, { date: (d) => formatDate(d), money: formatMoney });
    setMsgs((m) => [...m, { id: uuid(), role: 'assistant', answer, engine }]);
    setBusy(false);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const suggestions = [t('ai.q.passport'), t('ai.q.subscriptions'), t('ai.q.week'), t('ai.q.warranties')];

  const renderAnswer = (m: Msg) => {
    const a = m.answer!;
    return (
      <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: colors.border, marginBottom: space.md, maxWidth: '92%' }}>
        {a.facts.length > 0 && (
          <>
            <Text style={[type.tiny, { color: colors.cyan, fontWeight: '700', marginBottom: 4 }]}>{t('ai.facts')}</Text>
            {a.facts.map((f, i) => (
              <Text key={i} style={[type.body, { lineHeight: 21, marginBottom: 2 }]}>• {f}</Text>
            ))}
          </>
        )}
        {!!a.draft && (
          <View style={{ marginTop: 10, backgroundColor: colors.navy, borderRadius: radius.md, padding: 12 }}>
            <Text style={[type.small, { color: colors.white, lineHeight: 19 }]} selectable>{a.draft}</Text>
            <Pressable accessibilityRole="button" onPress={() => Share.share({ message: a.draft! })} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 6 }}>
              <Ionicons name="share-outline" size={16} color={colors.cyan} />
              <Text style={{ color: colors.cyan, fontSize: 13, fontWeight: '600' }}>{t('ai.shareDraft')}</Text>
            </Pressable>
          </View>
        )}
        {a.suggestions.length > 0 && (
          <>
            <Text style={[type.tiny, { color: colors.warning, fontWeight: '700', marginTop: 10, marginBottom: 4 }]}>{t('ai.suggestions')}</Text>
            {a.suggestions.map((f, i) => (
              <Text key={i} style={[type.small, { color: colors.white, lineHeight: 19 }]}>• {f}</Text>
            ))}
          </>
        )}
        {a.sources.length > 0 && (
          <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Text style={[type.tiny, { width: '100%' }]}>{t('ai.sources')}</Text>
            {a.sources.slice(0, 6).map((s, i) => (
              <Pressable key={i} accessibilityRole="link" onPress={() => router.push(s.route as any)} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.navy, borderWidth: 1, borderColor: colors.border }}>
                <Text style={{ color: colors.cyan, fontSize: 12 }}>{s.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <Text style={[type.tiny, { marginTop: 8, color: colors.faint }]}>{m.engine === 'cloud' ? t('ai.engineCloud') : t('ai.engineDevice')}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={ui.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingHorizontal: space.lg }}>
          <Header
            title={t('ai.title')}
            right={
              <Pressable accessibilityRole="button" onPress={() => router.push('/premium')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,176,32,0.15)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                <Ionicons name="diamond" size={12} color={colors.warning} />
                <Text style={{ color: colors.white, fontSize: 12, fontWeight: '600' }}>{isPremium ? t('premium.badge') : t('premium.title')}</Text>
              </Pressable>
            }
          />
        </View>
        <FlatList
          ref={listRef}
          data={msgs}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.lg, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            msgs.length === 0 ? (
              <View>
                <Bot />
                <Text style={[type.title, { textAlign: 'center', marginTop: space.xl, marginBottom: space.lg }]}>{t('ai.howHelp')}</Text>
                {!cloudAI && <Banner text={mode === 'cloud' ? t('ai.consentOff') : t('ai.deviceMode')} />}
                {cloudAI && aiLeft != null && <Text style={[type.small, { textAlign: 'center', marginBottom: space.md }]}>{t('ai.left', { n: aiLeft })}</Text>}
                {cloudAI && <Text style={[type.tiny, { textAlign: 'center', marginBottom: space.md }]}>{t('ai.accuracyNote')}</Text>}
                {suggestions.map((s) => (
                  <Pressable key={s} accessibilityRole="button" onPress={() => ask(s)} style={({ pressed }) => ({ backgroundColor: pressed ? colors.cardHigh : colors.card, borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: 18, marginBottom: 10, borderWidth: 1, borderColor: colors.border, alignSelf: 'flex-start', maxWidth: '90%' })}>
                    <Text style={[type.body, { fontSize: 16 }]}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null
          }
          renderItem={({ item }) =>
            item.role === 'user' ? (
              <View style={{ alignSelf: 'flex-end', backgroundColor: colors.electric, borderRadius: radius.lg, paddingVertical: 10, paddingHorizontal: 14, marginBottom: space.md, maxWidth: '85%' }}>
                <Text style={type.body}>{item.text}</Text>
              </View>
            ) : (
              renderAnswer(item)
            )
          }
          ListFooterComponent={busy ? <ActivityIndicator color={colors.cyan} style={{ alignSelf: 'flex-start', margin: 10 }} /> : limitHit ? <RewardOffer types={['ai']} onEarned={() => { setLimitHit(false); setAiLeft(null); }} /> : null}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', margin: space.lg, marginTop: 0, backgroundColor: colors.navy, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingStart: 18, paddingEnd: 6, height: 54 }}>
          <TextInput value={input} onChangeText={setInput} placeholder={t('ai.placeholder')} placeholderTextColor={colors.faint} style={{ flex: 1, color: colors.white, fontSize: 15, textAlign: isRTL ? 'right' : 'left' }} onSubmitEditing={() => ask(input)} returnKeyType="send" accessibilityLabel={t('ai.placeholder')} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('ai.send')} onPress={() => ask(input)} disabled={!input.trim() || busy} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: input.trim() ? colors.electric : colors.cardHigh, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={isRTL ? 'send' : 'send'} size={18} color={colors.white} style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
