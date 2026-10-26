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
  const { addPurchaseItem, purchaseItems, removePurchaseItem, savePurchasePrice, togglePurchaseItem } = useApp();
  const [name, setName] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<PurchaseItem | null>(null);
  const [price, setPrice] = useState('');
  const [store, setStore] = useState('');

  const add = () => { addPurchaseItem(name); setName(''); };
  const editPrice = (item: PurchaseItem) => {
    setEditing(item);
    setPrice(item.bestPrice ?? '');
    setStore(item.bestStore ?? '');
  };

  return (
    <Screen title="Purchase List">
      <Card>
        <TextInput value={name} onChangeText={setName} placeholder="Matta rice, chicken breasts…" returnKeyType="done" onSubmitEditing={add} style={styles.input} />
        <PrimaryButton label="Add to purchase list" icon="＋" onPress={add} />
        <Text style={styles.help}>Meat is automatically searched as halal. Searches are localized to Edmonton.</Text>
      </Card>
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
  help: { color: colors.secondary, fontSize: 11, lineHeight: 16 }, empty: { color: colors.secondary, textAlign: 'center' }, completedCard: { opacity: 0.68 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11 }, check: { width: 28, height: 28, borderRadius: 8, borderColor: colors.sage, borderWidth: 2, alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: colors.sage }, checkText: { color: '#fff', fontWeight: '900' },
  copy: { flex: 1 }, name: { color: colors.ink, fontSize: 18, fontWeight: '800' }, strike: { textDecorationLine: 'line-through' }, halal: { color: colors.teal, fontSize: 10, fontWeight: '900', letterSpacing: 1, marginTop: 3 }, remove: { color: colors.danger, fontSize: 11, fontWeight: '700' },
  priceRow: { backgroundColor: colors.sagePale, padding: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, price: { color: colors.sageDark, fontSize: 22, fontWeight: '900' }, store: { color: colors.secondary, fontSize: 12 }, recorded: { color: colors.secondary, fontSize: 9, fontWeight: '900' }, unverified: { color: colors.secondary, fontSize: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, mainAction: { backgroundColor: colors.sage, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 10 }, mainActionText: { color: '#fff', fontSize: 12, fontWeight: '800' }, action: { backgroundColor: colors.sagePale, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 10 }, actionText: { color: colors.sageDark, fontSize: 12, fontWeight: '800' },
  retailers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, retailer: { borderColor: colors.line, borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 9 }, retailerText: { color: colors.sageDark, fontSize: 12, fontWeight: '700' }, disclaimer: { color: colors.secondary, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)', justifyContent: 'center', padding: 24 }, editor: { backgroundColor: colors.card, borderRadius: 22, padding: 20, gap: 12 }, editorTitle: { color: colors.ink, fontFamily: 'Georgia', fontSize: 24 }, editorItem: { color: colors.secondary, fontSize: 14 },
});
