import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BankIcon, Clock01Icon, SentIcon, Tick02Icon } from '@hugeicons/core-free-icons';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Kesp } from '@/components/Kesp';
import { Ticket } from '@/components/Ticket';
import { RailSpinner } from '@/components/motion';
import { Confirm, CopyRow, Notice, Route, useCountdown, useFee, useNames } from '@/components/P2PParts';
import { colors, font, radius, type } from '@/theme';
import { success, tap, warn } from '@/lib/haptics';
import { useSession } from '@/lib/wallet/session';
import { STATUS, depositToEscrow, getConfig, getTrade, kesp, naira, tradeAction, type Trade } from '@/lib/p2p';

type Step = null | 'paid' | 'release' | 'dispute' | 'cancel';

/* One trade, live. Polls every 4 s; every irreversible step needs a tick box first. */
export default function TradeRoom() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { wallet } = useSession();
  const fee = useFee();
  const [t, setT] = useState<Trade | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [step, setStep] = useState<Step>(null);
  const [ack, setAck] = useState(false);
  const [msg, setMsg] = useState('');
  const [reason, setReason] = useState('');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const prev = useRef<string | null>(null);
  const who = useNames(t ? [t.seller, t.buyer] : []);
  const left = useCountdown(t?.status === 'awaiting_payment' ? t.payDeadline : t?.status === 'awaiting_escrow' ? t.escrowDeadline : null);

  const load = useCallback(() => (wallet ? getTrade(wallet, id).then((x) => { setT(x); setErr(''); }).catch((e) => setErr(e.message)) : Promise.resolve()), [wallet, id]);
  useEffect(() => { load(); const i = setInterval(load, 4000); return () => clearInterval(i); }, [load]);
  // a buzz when the other side moves the trade forward
  useEffect(() => {
    if (!t) return;
    if (prev.current && prev.current !== t.status) (t.status === 'released' ? success : t.status === 'disputed' || t.status === 'cancelled' ? warn : tap)();
    prev.current = t.status;
  }, [t?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!wallet) return <View style={styles.screen} />;
  if (!t) return <View style={styles.screen}><Header title="Trade" onBack={() => router.back()} icon="close" inset={false} /><View style={styles.center}>{err ? <Text style={styles.err}>{err}</Text> : <RailSpinner size={32} />}</View></View>;

  const buyer = t.role === 'buyer';
  const other = buyer ? t.seller : t.buyer;
  const open = ['awaiting_escrow', 'awaiting_payment', 'paid', 'disputed'].includes(t.status);
  const at = t.status === 'awaiting_escrow' ? 0 : t.status === 'awaiting_payment' ? 1 : t.status === 'paid' || t.status === 'disputed' ? 2 : t.status === 'released' ? 3 : -1;

  const act = async (action: 'paid' | 'release' | 'cancel' | 'dispute' | 'message', text?: string) => {
    setBusy(action); setErr('');
    try { setT(await tradeAction(wallet, id, action, text)); setStep(null); setAck(false); if (action === 'message') { setMsg(''); setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80); } }
    catch (e) { setErr(e instanceof Error ? e.message : 'That did not go through.'); }
    setBusy('');
  };
  const fund = async () => {
    if (!t.deposit) return;
    setBusy('fund'); setErr('');
    try { const c = await getConfig(); await depositToEscrow(wallet, 'trade', id, { ...t.deposit, to: c.escrowAddress! }, fee); await load(); success(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'That did not go through.'); }
    setBusy('');
  };
  const reset = () => { setStep(null); setAck(false); };

  // the action area at the bottom changes with the trade and with the step being confirmed
  let foot: React.ReactNode = null;
  if (step === 'paid') foot = <>
    <Confirm on={ack} onToggle={() => setAck(!ack)}>I sent {naira(t.ngn)} from my own bank account to {t.bank?.accountName}.</Confirm>
    <Button label="Yes, I've paid" disabled={!ack} loading={busy === 'paid'} onPress={() => act('paid')} />
    <Button label="Not yet" variant="secondary" onPress={reset} /></>;
  else if (step === 'release') foot = <>
    <Confirm on={ack} onToggle={() => setAck(!ack)}>I checked my bank app and {naira(t.ngn)} is in my account. Releasing can't be undone.</Confirm>
    <Button label={`Release ${kesp(t.amountMicro)} K-ESP`} disabled={!ack} loading={busy === 'release'} onPress={() => act('release')} />
    <Button label="Not yet" variant="secondary" onPress={reset} /></>;
  else if (step === 'dispute') foot = <>
    <TextInput value={reason} onChangeText={setReason} placeholder="What went wrong? Support reads the chat and your proof." placeholderTextColor={colors.faint} multiline style={styles.reason} maxLength={500} />
    <Button label="Open a dispute" variant="danger" disabled={reason.trim().length < 5} loading={busy === 'dispute'} onPress={() => act('dispute', reason.trim())} />
    <Button label="Back" variant="secondary" onPress={reset} /></>;
  else if (step === 'cancel') foot = <>
    <Text style={type.footnote}>Cancel only if you have not paid. Cancelling lowers your completion rate.</Text>
    <Button label="Cancel the trade" variant="danger" loading={busy === 'cancel'} onPress={() => act('cancel')} />
    <Button label="Keep the trade" variant="secondary" onPress={reset} /></>;
  else if (buyer && t.status === 'awaiting_payment') foot = <><Button label="I've paid" onPress={() => setStep('paid')} /><Button label="Cancel trade" variant="secondary" onPress={() => setStep('cancel')} /></>;
  else if (buyer && t.status === 'awaiting_escrow') foot = <Button label="Cancel trade" variant="secondary" onPress={() => setStep('cancel')} />;
  else if (!buyer && t.status === 'awaiting_escrow') foot = <><Button label={`Put ${kesp(t.amountMicro)} K-ESP in escrow`} loading={busy === 'fund'} disabled={!t.deposit} onPress={fund} /><Button label="Cancel trade" variant="secondary" onPress={() => setStep('cancel')} /></>;
  else if (!buyer && t.status === 'paid') foot = <><Button label="I've received it, release" onPress={() => setStep('release')} /><Button label="Payment didn't arrive" variant="secondary" onPress={() => setStep('dispute')} /></>;
  else if (!buyer && t.status === 'awaiting_payment') foot = <Button label="Received early? Release" variant="secondary" onPress={() => setStep('release')} />;
  else if (buyer && t.status === 'paid') foot = <Button label="Seller isn't releasing" variant="secondary" onPress={() => setStep('dispute')} />;
  else if (!open) foot = <Button label="Done" onPress={() => router.back()} />;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={buyer ? 'Buying K-ESP' : 'Selling K-ESP'} onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView ref={scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {t.status === 'released' ? (
          <View style={{ paddingTop: 6 }}>
            <Ticket eyebrow={buyer ? 'Received' : 'Sold'} title={<View style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Text style={styles.ticketAmt}>{kesp(t.amountMicro)} </Text><Kesp size={20} /></View>}
              stub={[[buyer ? 'Paid' : 'Received', naira(t.ngn)], ['Price', naira(t.price)], ['With', who(other)]]}>
              <Text style={[type.sub, { marginTop: 6 }]}>{buyer ? 'is on its way to this wallet' : 'released to the buyer'}</Text>
            </Ticket>
          </View>
        ) : (
          <>
            <View style={[styles.status, t.status === 'disputed' && { borderColor: 'rgba(255,90,78,0.35)' }]}>
              <View style={{ flex: 1 }}>
                <Text style={type.eyebrow}>Status</Text>
                <Text style={[styles.statusText, t.status === 'disputed' && { color: colors.down }]}>{STATUS[t.status]}</Text>
              </View>
              {left && <View style={styles.clock}><Icon icon={Clock01Icon} size={15} color={left.urgent ? colors.down : colors.gold} /><Text style={[styles.clockText, left.urgent && { color: colors.down }]}>{left.text}</Text></View>}
            </View>
            {at >= 0 && <Route at={at} />}
          </>
        )}

        {t.status !== 'released' && <View style={styles.sum}>
          <View><Text style={type.eyebrow}>{buyer ? 'You pay' : 'You receive'}</Text><Text style={styles.sumVal}>{naira(t.ngn)}</Text></View>
          <View style={{ alignItems: 'flex-end' }}><Text style={type.eyebrow}>{buyer ? 'You get' : 'You sell'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 4 }}><Text style={styles.sumVal}>{kesp(t.amountMicro)} </Text><Kesp size={13} weight="600" /></View></View>
          <Text style={styles.sumFoot}>at {naira(t.price)} per K-ESP · with {who(other)}</Text>
        </View>}

        {buyer && t.status === 'awaiting_payment' && t.bank && (
          <View style={styles.bank}>
            <View style={styles.bankHead}><Icon icon={BankIcon} size={18} color={colors.gold} /><Text style={type.sub}>Transfer exactly <Text style={{ color: colors.gold, fontFamily: font.semibold }}>{naira(t.ngn)}</Text> to</Text></View>
            <CopyRow k="Account number" v={t.bank.accountNumber} big />
            <CopyRow k="Bank" v={t.bank.bankName} />
            <CopyRow k="Account name" v={t.bank.accountName} extra={t.bank.verified ? <View style={styles.ver}><Icon icon={Tick02Icon} size={10} color={colors.onGold} strokeWidth={3} /></View> : null} />
            <CopyRow k="Amount" v={String(Number(t.ngn))} last />
            <Text style={[type.footnote, { paddingBottom: 12 }]}>Pay from an account in your own name. Don't write K-ESP, crypto or P2P in the transfer note.</Text>
          </View>
        )}
        {!buyer && t.status === 'paid' && <Notice>{who(t.buyer)} says they've paid {naira(t.ngn)}. Open your bank app and check it's there before you release. Never release on a screenshot.</Notice>}
        {!buyer && t.status === 'awaiting_payment' && <Notice>{who(t.buyer)} is paying {naira(t.ngn)} into your {t.bank?.bankName} account ··{t.bank?.accountNumber.slice(-4)}.</Notice>}
        {buyer && t.status === 'paid' && <Notice>Waiting for {who(t.seller)} to confirm your payment and release. If they don't, open a dispute and support steps in.</Notice>}
        {t.status === 'awaiting_escrow' && <Notice>{buyer ? `Waiting for ${who(t.seller)} to lock the K-ESP in escrow. Don't pay yet.` : `Lock the K-ESP in escrow so ${who(t.buyer)} can pay you.`}</Notice>}
        {t.status === 'disputed' && <Notice tone="down">Support is reviewing this trade. Add proof of payment to the chat. The K-ESP stays in escrow until it's settled.</Notice>}
        {t.status === 'cancelled' && <Notice>This trade was cancelled.{!buyer ? ' Your K-ESP is back in your ad or on its way to your wallet.' : ''}</Notice>}
        {t.status === 'refunded' && <Notice>Support refunded the K-ESP to the seller.</Notice>}

        <View style={styles.chat}>
          <Text style={type.eyebrow}>Chat with {who(other)}</Text>
          {t.messages.length === 0 && <Text style={type.footnote}>Messages stay with this trade. Support can read them in a dispute.</Text>}
          {t.messages.map((m, i) => (
            <View key={i} style={[styles.bubble, m.mine ? styles.mine : styles.theirs]}>
              <Text style={styles.bubbleText}>{m.text}</Text>
              <Text style={styles.bubbleTime}>{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            </View>
          ))}
          {open && (
            <View style={styles.say}>
              <TextInput value={msg} onChangeText={(v) => setMsg(v.slice(0, 500))} placeholder="Message" placeholderTextColor={colors.faint} style={styles.sayInput} onSubmitEditing={() => msg.trim() && act('message', msg.trim())} returnKeyType="send" />
              <Pressable onPress={() => msg.trim() && act('message', msg.trim())} disabled={!msg.trim() || busy === 'message'} style={[styles.send, !msg.trim() && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel="Send message">
                <Icon icon={SentIcon} size={18} color={colors.onGold} />
              </Pressable>
            </View>
          )}
        </View>
        {!!err && <Text style={styles.err}>{err}</Text>}
      </ScrollView>
      {foot && <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 16) }]}>{foot}</View>}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 14 },
  status: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  statusText: { color: colors.ink, fontFamily: font.semibold, fontSize: 17, marginTop: 4 },
  clock: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line },
  clockText: { color: colors.gold, fontFamily: font.monoBold, fontSize: 17, letterSpacing: -0.3 },
  sum: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', padding: 16, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  sumVal: { color: colors.ink, fontFamily: font.monoBold, fontSize: 21, letterSpacing: -0.8, marginTop: 4 },
  sumFoot: { width: '100%', ...type.footnote, marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  bank: { paddingHorizontal: 16, paddingTop: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.goldLine },
  bankHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 6 },
  ver: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.up, alignItems: 'center', justifyContent: 'center' },
  ticketAmt: { color: colors.gold, fontSize: 32, lineHeight: 40, fontFamily: font.monoBold, letterSpacing: -1.2 },
  chat: { gap: 8, paddingTop: 6 },
  bubble: { maxWidth: '84%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.goldSoft, borderColor: colors.goldLine, borderBottomRightRadius: 5 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface2, borderColor: colors.line, borderBottomLeftRadius: 5 },
  bubbleText: { color: colors.ink, fontFamily: font.regular, fontSize: 15, lineHeight: 20 },
  bubbleTime: { color: colors.mute, fontFamily: font.mono, fontSize: 10, alignSelf: 'flex-end', marginTop: 2 },
  say: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 },
  sayInput: { flex: 1, minWidth: 0, width: 0, color: colors.ink, fontFamily: font.regular, fontSize: 15, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  reason: { minHeight: 80, color: colors.ink, fontFamily: font.regular, fontSize: 15, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, textAlignVertical: 'top' },
  foot: { paddingHorizontal: 22, paddingTop: 12, gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.bg },
  err: { ...type.footnote, color: colors.down, textAlign: 'center' },
});
