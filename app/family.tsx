import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Header, Card, Button, Field, Chips, SectionHeader, EmptyState, Banner, Row, Loading } from '../src/components/ui';
import { useStore } from '../src/store';
import { friendlyError } from '../src/lib/errors';
import { useI18n } from '../src/i18n';
import { supabase } from '../src/lib/supabase';
import type { FamilyTaskRecord } from '../src/store/types';
import { colors, radius, space, type } from '../src/theme';

type Role = 'owner' | 'admin' | 'member' | 'child';
interface Member { id: string; group_id: string; user_id: string | null; invite_email: string; role: Role; status: 'pending' | 'accepted' | 'declined'; display_name: string | null }
interface Group { id: string; name: string; owner_id: string }

export default function Family() {
  const { mode, userId, profile, isPremium } = useStore();
  const { t, formatDate, isRTL } = useI18n();
  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<(Member & { group_name?: string })[]>([]);
  const [tasks, setTasks] = useState<FamilyTaskRecord[]>([]);
  const [shared, setShared] = useState<{ reminders: any[]; documents: any[] }>({ reminders: [], documents: [] });
  const [name, setName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('member');
  const [taskTitle, setTaskTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !userId) return setLoading(false);
    setLoading(true);
    try {
      const mine = await supabase.from('family_members').select('*').eq('user_id', userId).eq('status', 'accepted').maybeSingle();
      const pend = await supabase.from('family_members').select('*, family_groups(name)').eq('status', 'pending').ilike('invite_email', profile.email ?? '');
      setInvites((pend.data ?? []).map((m: any) => ({ ...m, group_name: m.family_groups?.name })));
      if (mine.data) {
        const [g, ms, ts, rs, ds] = await Promise.all([
          supabase.from('family_groups').select('*').eq('id', mine.data.group_id).single(),
          supabase.from('family_members').select('*').eq('group_id', mine.data.group_id).neq('status', 'declined'),
          supabase.from('family_tasks').select('*').eq('group_id', mine.data.group_id).order('created_at', { ascending: false }),
          supabase.from('reminders').select('id,title,due_at,user_id').eq('shared_with_family', true).eq('done', false).order('due_at'),
          supabase.from('documents').select('id,title,category,expiry_date,user_id').eq('shared_with_family', true),
        ]);
        setGroup(g.data);
        setMembers((ms.data ?? []) as Member[]);
        setTasks((ts.data ?? []) as FamilyTaskRecord[]);
        setShared({ reminders: rs.data ?? [], documents: ds.data ?? [] });
      } else {
        setGroup(null);
        setMembers([]);
      }
    } catch (e: any) {
      Alert.alert(t('errors.generic'), friendlyError(t, e));
    } finally {
      setLoading(false);
    }
  }, [userId, profile.email, t]);

  useEffect(() => {
    load();
  }, [load]);

  const rpc = async (fn: string, args: Record<string, any>) => {
    setBusy(true);
    try {
      const { error } = await supabase!.rpc(fn, args);
      if (error) throw error;
      await load();
    } catch (e: any) {
      Alert.alert(t('errors.generic'), friendlyError(t, e));
    } finally {
      setBusy(false);
    }
  };

  if (mode !== 'cloud')
    return (
      <Screen>
        <Header title={t('family.title')} />
        <EmptyState icon="people-outline" title={t('family.needsCloud')} body={t('family.needsCloudBody')} />
      </Screen>
    );

  if (loading)
    return (
      <Screen>
        <Header title={t('family.title')} />
        <Loading />
      </Screen>
    );

  const me = members.find((m) => m.user_id === userId);
  const canManage = me?.role === 'owner' || me?.role === 'admin';
  const memberLimit = isPremium ? 6 : 2;
  const nameOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.display_name ?? members.find((m) => m.user_id === uid)?.invite_email ?? '—';

  return (
    <Screen>
      <Header title={t('family.title')} />
      {invites.map((inv) => (
        <Card key={inv.id} style={{ marginBottom: space.md, borderColor: colors.electric }}>
          <Text style={[type.body, { fontWeight: '700' }]}>{t('family.invitedTo', { name: inv.group_name ?? '' })}</Text>
          <Text style={[type.small, { marginVertical: 6 }]}>{t('family.inviteNote')}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title={t('family.accept')} onPress={() => rpc('respond_family_invite', { p_member_id: inv.id, p_accept: true })} style={{ flex: 1 }} loading={busy} />
            <Button variant="secondary" title={t('family.decline')} onPress={() => rpc('respond_family_invite', { p_member_id: inv.id, p_accept: false })} style={{ flex: 1 }} />
          </View>
        </Card>
      ))}

      {!group ? (
        <Card>
          <EmptyState icon="people-outline" title={t('family.noGroup')} body={t('family.noGroupBody')} />
          <Field label={t('family.groupName')} value={name} onChangeText={setName} placeholder={t('family.groupPlaceholder')} />
          <Button title={t('family.create')} onPress={() => name.trim() && rpc('create_family_group', { p_name: name.trim() })} loading={busy} disabled={!name.trim()} />
        </Card>
      ) : (
        <>
          <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="home-outline" size={26} color={colors.cyan} />
            <View style={{ marginStart: 12, flex: 1 }}>
              <Text style={type.title}>{group.name}</Text>
              <Text style={type.small}>{t('family.memberCount', { n: members.filter((m) => m.status === 'accepted').length })}</Text>
            </View>
          </Card>
          <Banner text={t('family.privacy')} icon="lock-closed-outline" />

          <SectionHeader title={t('family.members')} />
          {members.map((m) => (
            <Row
              key={m.id}
              icon={m.status === 'pending' ? 'mail-outline' : 'person-circle-outline'}
              title={m.display_name ?? m.invite_email}
              subtitle={`${t(`family.role.${m.role}`)}${m.status === 'pending' ? ` · ${t('family.pending')}` : ''}`}
              onPress={
                canManage && m.role !== 'owner'
                  ? () =>
                      Alert.alert(m.display_name ?? m.invite_email, t('family.manageMember'), [
                        { text: t('family.role.admin'), onPress: () => rpc('set_family_role', { p_member_id: m.id, p_role: 'admin' }) },
                        { text: t('family.role.member'), onPress: () => rpc('set_family_role', { p_member_id: m.id, p_role: 'member' }) },
                        { text: t('family.remove'), style: 'destructive', onPress: () => rpc('remove_family_member', { p_member_id: m.id }) },
                        { text: t('common.cancel'), style: 'cancel' },
                      ])
                  : undefined
              }
            />
          ))}
          {canManage && (
            <Card style={{ marginTop: space.sm }}>
              <Text style={[type.section, { marginBottom: space.sm }]}>{t('family.invite')}</Text>
              {members.length >= memberLimit ? (
                <>
                  <Banner tone="warning" text={t('family.limit', { n: memberLimit })} />
                  <Button title={t('premium.upgrade')} onPress={() => router.push('/premium')} />
                </>
              ) : (
                <>
                  <Field label={t('auth.email')} value={inviteEmail} onChangeText={setInviteEmail} keyboardType="email-address" autoCapitalize="none" />
                  <View style={{ marginBottom: space.md }}>
                    <Chips<Role> options={(['admin', 'member', 'child'] as Role[]).map((r) => ({ value: r, label: t(`family.role.${r}`) }))} value={inviteRole} onChange={setInviteRole} />
                  </View>
                  <Button
                    title={t('family.sendInvite')}
                    loading={busy}
                    onPress={async () => {
                      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) return Alert.alert(t('auth.invalidEmail'));
                      await rpc('invite_family_member', { p_group_id: group.id, p_email: inviteEmail.trim().toLowerCase(), p_role: inviteRole });
                      setInviteEmail('');
                      Alert.alert(t('family.inviteCreated'), t('family.inviteCreatedBody'));
                    }}
                  />
                </>
              )}
            </Card>
          )}

          <SectionHeader title={t('family.tasks')} />
          {tasks.map((task) => (
            <Pressable
              key={task.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: task.done }}
              onPress={async () => {
                await supabase!.from('family_tasks').update({ done: !task.done, updated_at: new Date().toISOString() }).eq('id', task.id);
                load();
              }}
              onLongPress={() => Alert.alert(task.title, '', [{ text: t('common.cancel'), style: 'cancel' }, { text: t('common.delete'), style: 'destructive', onPress: async () => { await supabase!.from('family_tasks').delete().eq('id', task.id); load(); } }])}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}
            >
              <Ionicons name={task.done ? 'checkbox' : 'square-outline'} size={22} color={task.done ? colors.cyan : colors.muted} />
              <View style={{ flex: 1, marginStart: 12 }}>
                <Text style={[type.body, task.done && { color: colors.muted, textDecorationLine: 'line-through' }]}>{task.title}</Text>
                <Text style={type.tiny}>{nameOf(task.user_id ?? null)}{task.due_on ? ` · ${formatDate(task.due_on)}` : ''}</Text>
              </View>
            </Pressable>
          ))}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md, gap: 8 }}>
            <TextInput value={taskTitle} onChangeText={setTaskTitle} placeholder={t('family.addTask')} placeholderTextColor={colors.faint} style={{ flex: 1, height: 46, borderRadius: radius.md, backgroundColor: colors.navy, borderWidth: 1, borderColor: colors.border, color: colors.white, paddingHorizontal: 14, textAlign: isRTL ? 'right' : 'left' }} accessibilityLabel={t('family.addTask')} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.add')}
              onPress={async () => {
                if (!taskTitle.trim()) return;
                const { error } = await supabase!.from('family_tasks').insert({ group_id: group.id, user_id: userId, title: taskTitle.trim(), done: false });
                if (error) return Alert.alert(t('errors.saveFailed'), friendlyError(t, error));
                setTaskTitle('');
                load();
              }}
              style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.electric, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="add" size={24} color={colors.white} />
            </Pressable>
          </View>

          <SectionHeader title={t('family.sharedReminders')} />
          {shared.reminders.length ? shared.reminders.map((r) => <Row key={r.id} icon="notifications-outline" iconColor={colors.warning} title={r.title} subtitle={nameOf(r.user_id)} meta={formatDate(r.due_at)} />) : <Text style={type.small}>{t('family.noShared')}</Text>}
          <SectionHeader title={t('family.sharedDocs')} />
          {shared.documents.length ? shared.documents.map((d) => <Row key={d.id} icon="document-text-outline" title={d.title} subtitle={`${t(`docCat.${d.category}`)} · ${nameOf(d.user_id)}`} meta={d.expiry_date ? formatDate(d.expiry_date) : undefined} onPress={d.user_id === userId ? () => router.push(`/document/${d.id}`) : undefined} />) : <Text style={type.small}>{t('family.noShared')}</Text>}

          {me && me.role !== 'owner' && <Button variant="danger" title={t('family.leave')} style={{ marginTop: space.xl }} onPress={() => rpc('remove_family_member', { p_member_id: me.id })} />}
        </>
      )}
    </Screen>
  );
}
