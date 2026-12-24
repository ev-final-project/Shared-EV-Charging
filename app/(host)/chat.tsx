// הצ'אט של בקשת טעינה, בין הנהג לבעלים. נכנסים מטאב "אירוח" (שיחות פעילות), מדף הבקשה, מהתור או מעדכון.
// הודעות מוכנות בלחיצה אחת, ושורה קצרה לטקסט חופשי. הודעות חדשות מגיעות בזמן אמת.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { TERMS_TEXT } from '@/components/TermsCheckbox';
import { Icon, Message, colors, radius } from '@/components/ui';
import { CHAT_STATUSES, ChatMessage, QUICK_REPLIES, listMessages, sendMessage, subscribeToChat } from '@/lib/charging/chat';
import { ChargeRequest, STATUS_LABEL, getRequest, subscribeToRequests, timeText } from '@/lib/charging/requests';
import { supabase } from '@/lib/supabase';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [me, setMe] = useState<string | null>(null);
  const [request, setRequest] = useState<ChargeRequest | null>(null);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<ChatMessage>>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [r, m] = await Promise.all([getRequest(id), listMessages(id)]);
      setRequest(r);
      setMessages(m);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setMe(data.session?.user.id ?? null));
    load();
    if (!id) return;
    const stopChat = subscribeToChat(id, load);
    const stopRequests = subscribeToRequests(load);
    return () => {
      stopChat();
      stopRequests();
    };
  }, [id, load]);

  // הצד שלי: הבקשה שלי = נהג, אחרת = בעלים.
  const party: 'driver' | 'host' = request && me && request.driver_id === me ? 'driver' : 'host';
  const open = request ? (CHAT_STATUSES as readonly string[]).includes(request.status) || request.status === 'done' : false;

  async function send(body: string) {
    if (!id || !body.trim()) return;
    setError(null);
    setSending(true);
    try {
      await sendMessage(id, body);
      setText('');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (!messages || !request) {
    return <View style={[s.screen, { justifyContent: 'center', padding: 20 }]}>{error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}</View>;
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: request.station?.name ?? 'צ׳אט' }} />
      <View style={s.status}>
        <Text style={s.statusText}>
          {STATUS_LABEL[request.status]}
          {request.window_start && request.window_end ? ` · חלון ${timeText(request.window_start)}–${timeText(request.window_end)}` : ''}
        </Text>
      </View>
      <Text style={s.notice}>{TERMS_TEXT}</Text>

      <FlatList
        ref={list}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={s.messages}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text style={s.empty}>עוד אין הודעות. בחרו הודעה מוכנה למטה.</Text>}
        renderItem={({ item }) => {
          const mine = item.sender_id === me;
          return (
            <View style={[s.bubble, mine ? s.mine : s.theirs]}>
              <Text style={[s.body, mine && { color: '#fff' }]}>{item.body}</Text>
              <Text style={[s.time, mine && { color: 'rgba(255,255,255,0.8)' }]}>{timeText(item.created_at)}</Text>
            </View>
          );
        }}
      />

      {open ? (
        <View style={s.composer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.quick} keyboardShouldPersistTaps="handled">
            {QUICK_REPLIES[party].map((q) => (
              <Pressable key={q} accessibilityRole="button" accessibilityLabel={`שליחה: ${q}`} disabled={sending} onPress={() => send(q)} style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}>
                <Text style={s.chipText}>{q}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Message text={error} />
          <View style={s.inputRow}>
            <TextInput
              accessibilityLabel="הודעה"
              value={text}
              onChangeText={setText}
              placeholder="או כתבו משהו קצר…"
              maxLength={300}
              style={s.input}
              onSubmitEditing={() => send(text)}
              returnKeyType="send"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="שליחה"
              disabled={sending || !text.trim()}
              onPress={() => send(text)}
              style={[s.send, (!text.trim() || sending) && { opacity: 0.5 }]}>
              {sending ? <ActivityIndicator color="#fff" /> : <Icon name={{ ios: 'paperplane.fill', android: 'send', web: 'send' }} size={18} color="#fff" />}
            </Pressable>
          </View>
        </View>
      ) : (
        <Text style={[s.empty, { padding: 16 }]}>הצ׳אט סגור: הבקשה {STATUS_LABEL[request.status]}.</Text>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  status: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.primarySoft, alignItems: 'center' },
  notice: { fontSize: 12, color: colors.muted, textAlign: 'center', paddingHorizontal: 16, paddingVertical: 6, lineHeight: 17 },
  statusText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  messages: { padding: 16, gap: 8, flexGrow: 1, maxWidth: 640, width: '100%', alignSelf: 'center' },
  empty: { textAlign: 'center', color: colors.muted, fontSize: 14, marginTop: 24 },
  bubble: { maxWidth: '80%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, gap: 2 },
  mine: { alignSelf: 'flex-start', backgroundColor: colors.primaryDark, borderBottomStartRadius: 4 },
  theirs: { alignSelf: 'flex-end', backgroundColor: colors.card, borderBottomEndRadius: 4, borderWidth: 1, borderColor: colors.border },
  body: { fontSize: 16, color: colors.text, lineHeight: 22 },
  time: { fontSize: 11, color: colors.muted, alignSelf: 'flex-end' },
  composer: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card, paddingBottom: 10 },
  quick: { padding: 10, gap: 8 },
  chip: { borderRadius: radius.pill, backgroundColor: colors.primarySoft, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.primaryDark },
  inputRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 10, alignItems: 'center' },
  input: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.field,
    paddingHorizontal: 16,
    fontSize: 15,
    color: colors.text,
    textAlign: 'right',
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' },
});
