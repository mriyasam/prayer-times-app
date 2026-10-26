import { useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card, PrimaryButton, Screen, SectionLabel } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { colors } from '@/theme';
import { PurchaseItem } from '@/types';

const retailers = [
  ['Flipp', (query: string) => `https://flipp.com/search?q=${query}&postal_code=T6L6P1`],
  ['Walmart', (query: string) => `https://www.walmart.ca/search?q=${query}`],
  ['Superstore', (query: string) => `https://www.realcanadiansuperstore.ca/search?search-bar=${query}`],
  ['No Frills', (query: string) => `https://www.nofrills.ca/search?search-bar=${query}`],
  ['FreshCo', (query: string) => `https://www.freshco.com/search?q=${query}`],
] as const;

function queryFor(item: PurchaseItem) {
  return encodeURIComponent(`${item.halalOnly ? 'halal ' : ''}${item.name} Edmonton`);
}

export default function PurchaseScreen() {
  const {
    addPurchaseItem,
    createPurchaseHousehold,
    joinPurchaseHousehold,
    purchaseHousehold,
    purchaseItems,
    purchaseSyncError,
    purchaseSyncStatus,
    removePurchaseItem,
    savePurchasePrice,
    togglePurchaseItem,
  } = useApp();
  const [name, setName] = useState('');
  const [familyCode, setFamilyCode] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<PurchaseItem | null>(null);
  const [price, setPrice] = useState('');
  const [store, setStore] = useState('');
  const syncBusy = purchaseSyncStatus === 'connecting' || purchaseSyncStatus === 'syncing';

  const add = () => { addPurchaseItem(name); setName(''); };
  const editPrice = (item: PurchaseItem) => {
    setEditing(item);
    setPrice(item.bestPrice ?? '');
    setStore(item.bestStore ?? '');
  };

  return (
    <Screen title="Purchase List">
      <Card style={styles.addCard}>
        <Text style={styles.addTitle}>What do you need?</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Matta rice, chicken breasts…" returnKeyType="done" onSubmitEditing={add} style={styles.input} />
        <PrimaryButton label="Add to purchase list" icon="＋" onPress={add} />
        <Text style={styles.help}>Meat is automatically searched as halal. Searches are localized to Edmonton.</Text>
      </Card>
      {purchaseHousehold ? (
        <View style={styles.syncStrip}>
          <View style={styles.syncStripRow}>
            <View style={[styles.syncDot, purchaseSyncStatus === 'error' && styles.syncDotError]} />
            <Text style={styles.syncStripLabel}>{purchaseSyncStatus === 'error' ? 'Reconnecting' : syncBusy ? 'Syncing' : 'Family list'}</Text>
            <Text selectable style={styles.compactFamilyCode}>{purchaseHousehold.code}</Text>
            <Text style={styles.syncStripStatus}>{purchaseSyncStatus === 'error' ? 'Offline' : syncBusy ? '…' : 'Synced'}</Text>
          </View>
          {purchaseSyncError ? <Text style={styles.syncError}>{purchaseSyncError}</Text> : null}
        </View>
      ) : (
        <Card style={styles.syncCard}>
          <Text style={styles.syncTitle}>Share this list across iPhones</Text>
          <Text style={styles.syncBody}>Create one private family list on this phone, then enter its code on every other device.</Text>
          <Pressable disabled={syncBusy} onPress={() => { void createPurchaseHousehold(); }} style={[styles.syncButton, syncBusy && styles.disabled]}>
            <Text style={styles.syncButtonText}>{syncBusy ? 'Connecting…' : 'Create shared family list'}</Text>
          </Pressable>
          <View style={styles.orRow}><View style={styles.orLine} /><Text style={styles.orText}>OR JOIN EXISTING</Text><View style={styles.orLine} /></View>
          <TextInput
            value={familyCode}
            onChangeText={(value) => setFamilyCode(value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="10-character family code"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={10}
            style={[styles.input, styles.codeInput]}
          />
          <Pressable
            disabled={syncBusy || familyCode.length !== 10}
            onPress={() => { void joinPurchaseHousehold(familyCode); }}
            style={[styles.joinButton, (syncBusy || familyCode.length !== 10) && styles.disabled]}
          >
            <Text style={styles.joinButtonText}>Join family list</Text>
          </Pressable>
          {purchaseSyncError ? <Text style={styles.syncError}>{purchaseSyncError}</Text> : null}
        </Card>
      )}
      <SectionLabel>ITEMS</SectionLabel>
      {purchaseItems.length === 0 ? <Card><Text style={styles.empty}>Add an item to start your list.</Text></Card> : purchaseItems.map((item) => (
        <Card key={item.id} style={item.completed && styles.completedCard}>
          <View style={styles.header}>
            <Pressable onPress={() => togglePurchaseItem(item.id)} style={[styles.check, item.completed && styles.checked]}><Text style={styles.checkText}>{item.completed ? '✓' : ''}</Text></Pressable>
            <View style={styles.copy}><Text style={[styles.name, item.completed && styles.strike]}>{item.name}</Text>{item.halalOnly ? <Text style={styles.halal}>HALAL ONLY</Text> : null}</View>
            <Pressable onPress={() => removePurchaseItem(item.id)}><Text style={styles.remove}>Remove</Text></Pressable>
          </View>
          {item.bestPrice && item.bestStore ? (
            <View style={styles.priceRow}><View><Text style={styles.price}>{item.bestPrice}</Text><Text style={styles.store}>{item.bestStore}</Text></View><Text style={styles.recorded}>RECORDED PRICE</Text></View>
          ) : <Text style={styles.unverified}>No verified price recorded.</Text>}
          <View style={styles.actions}>
            <Pressable onPress={() => Linking.openURL(retailers[0][1](queryFor(item)))} style={styles.mainAction}><Text style={styles.mainActionText}>Search Flipp</Text></Pressable>
            <Pressable onPress={() => setExpanded(expanded === item.id ? null : item.id)} style={styles.action}><Text style={styles.actionText}>Other stores</Text></Pressable>
            <Pressable onPress={() => editPrice(item)} style={styles.action}><Text style={styles.actionText}>Record price</Text></Pressable>
          </View>
          {expanded === item.id ? <View style={styles.retailers}>{retailers.slice(1).map(([retailer, url]) => <Pressable key={retailer} onPress={() => Linking.openURL(url(queryFor(item)))} style={styles.retailer}><Text style={styles.retailerText}>{retailer} ↗</Text></Pressable>)}</View> : null}
        </Card>
      ))}
      <Text style={styles.disclaimer}>Prices and stock change by store. Verify the live Edmonton listing before recording a price. This app does not scrape or republish retailer data.</Text>
      <Modal transparent visible={Boolean(editing)} animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable style={styles.backdrop} onPress={() => setEditing(null)}><Pressable style={styles.editor} onPress={() => undefined}>
          <Text style={styles.editorTitle}>Record verified price</Text><Text style={styles.editorItem}>{editing?.name}</Text>
          <TextInput value={price} onChangeText={setPrice} placeholder="$12.99" keyboardType="decimal-pad" style={styles.input} />
          <TextInput value={store} onChangeText={setStore} placeholder="Store name" autoCapitalize="words" style={styles.input} />
          <PrimaryButton label="Save price" onPress={() => { if (editing) savePurchasePrice(editing.id, price, store); setEditing(null); }} />
        </Pressable></Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 48, borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, color: colors.ink, backgroundColor: '#FBFBF8', fontSize: 15 },
  addCard: { borderColor: colors.sage, borderWidth: 1 },
  addTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  syncCard: { backgroundColor: colors.sagePale },
  syncHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  syncDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.teal },
  syncDotError: { backgroundColor: colors.danger },
  syncTitle: { color: colors.sageDark, fontSize: 17, fontWeight: '900' },
  syncBody: { color: colors.secondary, fontSize: 12, lineHeight: 17, marginTop: 2 },
  syncButton: { backgroundColor: colors.sage, borderRadius: 999, paddingVertical: 13, alignItems: 'center' },
  syncButtonText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  joinButton: { borderColor: colors.sage, borderWidth: 1, borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  joinButtonText: { color: colors.sageDark, fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 2 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.sage },
  orText: { color: colors.secondary, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  codeInput: { textAlign: 'center', fontWeight: '800', letterSpacing: 2, fontVariant: ['tabular-nums'] },
  syncStrip: { borderRadius: 13, backgroundColor: colors.sagePale, paddingHorizontal: 12, paddingVertical: 9, gap: 5 },
  syncStripRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  syncStripLabel: { color: colors.sageDark, fontSize: 11, fontWeight: '800' },
  compactFamilyCode: { flex: 1, color: colors.sageDark, fontSize: 12, fontWeight: '900', letterSpacing: 1.2, fontVariant: ['tabular-nums'] },
  syncStripStatus: { color: colors.secondary, fontSize: 9, fontWeight: '800', textTransform: 'uppercase' },
  syncError: { color: colors.danger, fontSize: 11, lineHeight: 16 },
  help: { color: colors.secondary, fontSize: 11, lineHeight: 16 }, empty: { color: colors.secondary, textAlign: 'center' }, completedCard: { opacity: 0.68 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11 }, check: { width: 28, height: 28, borderRadius: 8, borderColor: colors.sage, borderWidth: 2, alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: colors.sage }, checkText: { color: '#fff', fontWeight: '900' },
  copy: { flex: 1 }, name: { color: colors.ink, fontSize: 18, fontWeight: '800' }, strike: { textDecorationLine: 'line-through' }, halal: { color: colors.teal, fontSize: 10, fontWeight: '900', letterSpacing: 1, marginTop: 3 }, remove: { color: colors.danger, fontSize: 11, fontWeight: '700' },
  priceRow: { backgroundColor: colors.sagePale, padding: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, price: { color: colors.sageDark, fontSize: 22, fontWeight: '900' }, store: { color: colors.secondary, fontSize: 12 }, recorded: { color: colors.secondary, fontSize: 9, fontWeight: '900' }, unverified: { color: colors.secondary, fontSize: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, mainAction: { backgroundColor: colors.sage, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 10 }, mainActionText: { color: '#fff', fontSize: 12, fontWeight: '800' }, action: { backgroundColor: colors.sagePale, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 10 }, actionText: { color: colors.sageDark, fontSize: 12, fontWeight: '800' },
  retailers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, retailer: { borderColor: colors.line, borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 9 }, retailerText: { color: colors.sageDark, fontSize: 12, fontWeight: '700' }, disclaimer: { color: colors.secondary, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)', justifyContent: 'center', padding: 24 }, editor: { backgroundColor: colors.card, borderRadius: 22, padding: 20, gap: 12 }, editorTitle: { color: colors.ink, fontFamily: 'Georgia', fontSize: 24 }, editorItem: { color: colors.secondary, fontSize: 14 },
});
