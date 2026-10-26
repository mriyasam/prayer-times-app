import { Fragment, useMemo, useState } from 'react';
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

const storeChoices = ['Walmart', 'Superstore', 'FreshCo', 'No Frills', 'Costco', 'Save-On-Foods'];

function queryFor(item: PurchaseItem) {
  return encodeURIComponent(`${item.halalOnly ? 'halal ' : ''}${item.name} Edmonton`);
}

function numericPrice(value?: string) {
  if (!value) return null;
  const parsed = Number(value.replace(/[^0-9.]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function displayPrice(value?: string) {
  const parsed = numericPrice(value);
  if (parsed === null) return value ?? '';
  return `$${parsed.toFixed(2)}`;
}

function hasBetterCrawledPrice(item: PurchaseItem) {
  const recorded = numericPrice(item.bestPrice);
  const crawled = numericPrice(item.crawlPrice);
  return recorded !== null && crawled !== null && crawled < recorded && Boolean(item.crawlStore);
}

function availablePriceOptions(item: PurchaseItem) {
  const options = [
    ...(item.bestPrice && item.bestStore ? [{ store: item.bestStore, price: item.bestPrice, brand: undefined, source: 'Saved' }] : []),
    ...(item.crawlOffers ?? []).map((offer) => ({ ...offer, source: 'Online' })),
    ...(item.crawlPrice && item.crawlStore ? [{ store: item.crawlStore, price: item.crawlPrice, brand: item.crawlBrand, source: 'Online' }] : []),
  ];
  return options.filter((option, index) => options.findIndex((candidate) =>
    candidate.store.toLowerCase() === option.store.toLowerCase() && displayPrice(candidate.price) === displayPrice(option.price),
  ) === index).sort((left, right) => (numericPrice(left.price) ?? Number.MAX_VALUE) - (numericPrice(right.price) ?? Number.MAX_VALUE));
}

export default function PurchaseScreen() {
  const {
    addPurchaseItem,
    createPurchaseHousehold,
    joinPurchaseHousehold,
    purchaseHousehold,
    purchaseHistory,
    purchaseItems,
    purchaseSyncError,
    purchaseSyncStatus,
    removePurchaseItem,
    savePurchasePrice,
    togglePurchaseItem,
  } = useApp();
  const [name, setName] = useState('');
  const [historyQuery, setHistoryQuery] = useState('');
  const [familyCode, setFamilyCode] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [priceTip, setPriceTip] = useState<string | null>(null);
  const [editing, setEditing] = useState<PurchaseItem | null>(null);
  const [price, setPrice] = useState('');
  const [store, setStore] = useState('');
  const syncBusy = purchaseSyncStatus === 'connecting' || purchaseSyncStatus === 'syncing';
  const sortedItems = useMemo(() => [...purchaseItems].sort((left, right) => {
    const leftStore = left.bestStore?.trim() || '\uffff';
    const rightStore = right.bestStore?.trim() || '\uffff';
    const storeOrder = leftStore.localeCompare(rightStore, undefined, { sensitivity: 'base' });
    if (storeOrder) return storeOrder;
    if (left.completed !== right.completed) return Number(left.completed) - Number(right.completed);
    return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' });
  }), [purchaseItems]);
  const historyResults = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    if (query.length < 2) return [];
    const products = new Map<string, { name: string; offers: { store: string; price: string; brand?: string; checkedAt?: string }[] }>();
    const addOffer = (itemName: string, store?: string, itemPrice?: string, brand?: string, checkedAt?: string) => {
      if (!store || !itemPrice || !itemName.toLowerCase().includes(query)) return;
      const key = itemName.trim().toLowerCase();
      const product = products.get(key) ?? { name: itemName.trim(), offers: [] };
      product.offers.push({ store, price: itemPrice, brand, checkedAt });
      products.set(key, product);
    };
    purchaseHistory.forEach((entry) => addOffer(entry.name, entry.store, entry.price, entry.brand, entry.checkedAt));
    purchaseItems.forEach((item) => {
      addOffer(item.name, item.bestStore, item.bestPrice, undefined, item.priceCheckedAt);
      (item.crawlOffers ?? []).forEach((offer) => addOffer(item.name, offer.store, offer.price, offer.brand, item.crawlCheckedAt));
      addOffer(item.name, item.crawlStore, item.crawlPrice, item.crawlBrand, item.crawlCheckedAt);
    });
    return [...products.values()].map((product) => ({
      ...product,
      offers: product.offers.filter((offer, index, all) => all.findIndex((candidate) =>
        candidate.store.toLowerCase() === offer.store.toLowerCase() && displayPrice(candidate.price) === displayPrice(offer.price),
      ) === index).sort((left, right) => (numericPrice(left.price) ?? Number.MAX_VALUE) - (numericPrice(right.price) ?? Number.MAX_VALUE)),
    })).sort((left, right) => left.name.localeCompare(right.name)).slice(0, 8);
  }, [historyQuery, purchaseHistory, purchaseItems]);

  const add = () => { addPurchaseItem(name); setName(''); };
  const editPrice = (item: PurchaseItem) => {
    setEditing(item);
    setPrice(item.bestPrice ?? '');
    setStore(item.bestStore ?? '');
  };

  return (
    <Screen title="Shopping">
      <Card style={styles.addCard}>
        <Text style={styles.addTitle}>What do you need?</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Matta rice, chicken breasts…" returnKeyType="done" onSubmitEditing={add} style={styles.input} />
        <PrimaryButton label="Add to shopping list" icon="＋" onPress={add} />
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
      <SectionLabel>PRICE HISTORY</SectionLabel>
      <View style={styles.historySearchRow}>
        <TextInput
          value={historyQuery}
          onChangeText={setHistoryQuery}
          placeholder="Search past products and prices"
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.input, styles.historySearch]}
        />
        {historyQuery ? <Pressable hitSlop={8} onPress={() => setHistoryQuery('')} style={styles.clearSearch}><Text style={styles.clearSearchText}>×</Text></Pressable> : null}
      </View>
      {historyQuery.trim().length >= 2 ? (
        historyResults.length ? <Card style={styles.historyCard}>
          {historyResults.map((product, productIndex) => (
            <View key={product.name.toLowerCase()} style={[styles.historyProduct, productIndex > 0 && styles.historyDivider]}>
              <View style={styles.historyProductHeader}>
                <Text style={styles.historyProductName}>{product.name}</Text>
                <Pressable onPress={() => { setName(product.name); setHistoryQuery(''); }} style={styles.useHistoryButton}><Text style={styles.useHistoryText}>Use item</Text></Pressable>
              </View>
              <View style={styles.historyOffers}>
                {product.offers.map((offer, offerIndex) => (
                  <View key={`${offer.store}-${offer.price}`} style={[styles.historyOffer, offerIndex === 0 && styles.historyBestOffer]}>
                    <Text numberOfLines={1} style={[styles.historyStore, offerIndex === 0 && styles.historyBestText]}>{offerIndex === 0 ? 'BEST · ' : ''}{offer.store}{offer.brand ? ` · ${offer.brand}` : ''}</Text>
                    <Text style={[styles.historyPrice, offerIndex === 0 && styles.historyBestText]}>{displayPrice(offer.price)}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </Card> : <Text style={styles.noHistory}>No saved prices match “{historyQuery.trim()}” yet.</Text>
      ) : null}
      <SectionLabel>SHOPPING ITEMS</SectionLabel>
      {purchaseItems.length === 0 ? <Card><Text style={styles.empty}>Add an item to start your list.</Text></Card> : (
        <Card style={styles.listCard}>
          {sortedItems.map((item, index) => {
            const betterPrice = hasBetterCrawledPrice(item);
            const isExpanded = expanded === item.id;
            const storeGroup = item.bestStore?.trim() || 'Store not selected';
            const previousStoreGroup = index ? sortedItems[index - 1].bestStore?.trim() || 'Store not selected' : null;
            return (
              <Fragment key={item.id}>
              {storeGroup !== previousStoreGroup ? <View style={styles.storeGroupHeader}><Text style={styles.storeGroupName}>{storeGroup}</Text><Text style={styles.storeGroupCount}>{sortedItems.filter((candidate) => (candidate.bestStore?.trim() || 'Store not selected') === storeGroup).length} ITEMS</Text></View> : null}
              <View style={[styles.itemWrap, item.completed && styles.completedCard, index < sortedItems.length - 1 && styles.itemDivider]}>
                <View style={styles.compactRow}>
                  <Pressable onPress={() => togglePurchaseItem(item.id)} style={[styles.check, item.completed && styles.checked]}><Text style={styles.checkText}>{item.completed ? '✓' : ''}</Text></Pressable>
                  <Pressable onPress={() => item.bestStore ? setExpanded(isExpanded ? null : item.id) : editPrice(item)} style={styles.copy}>
                    <View style={styles.nameRow}>
                      <Text numberOfLines={1} style={[styles.name, item.completed && styles.strike]}>{item.name}</Text>
                      {item.halalOnly ? <Text style={styles.halal}>HALAL</Text> : null}
                    </View>
                    {item.bestStore ? (
                      <View style={styles.savedOfferRow}>
                        <Text numberOfLines={1} style={styles.savedOffer}>{item.bestStore}  •  {item.bestPrice ? displayPrice(item.bestPrice) : 'Add price'}</Text>
                        {betterPrice ? <Pressable hitSlop={8} onPress={() => setPriceTip(priceTip === item.id ? null : item.id)} style={styles.betterButton}><Text style={styles.betterIcon}>↓</Text></Pressable> : null}
                      </View>
                    ) : <Text style={styles.addOfferHint}>Select store and enter price</Text>}
                  </Pressable>
                  <Pressable onPress={() => editPrice(item)} style={styles.editButton}><Text style={styles.editIcon}>✎</Text></Pressable>
                  <Pressable onPress={() => setExpanded(isExpanded ? null : item.id)} style={styles.expandButton}><Text style={styles.expandIcon}>{isExpanded ? '⌃' : '⌄'}</Text></Pressable>
                </View>
                {priceTip === item.id && betterPrice ? (
                  <View style={styles.priceTip}>
                    <Text style={styles.priceTipTitle}>Better online price found</Text>
                    <Text style={styles.priceTipOffer}>{item.crawlStore}  •  {displayPrice(item.crawlPrice)}</Text>
                    <Text style={styles.priceTipBrand}>Brand: {item.crawlBrand || 'Not specified'} • Verify current stock and price</Text>
                  </View>
                ) : null}
                {isExpanded ? (
                  <View style={styles.expandedArea}>
                    <View style={styles.retailers}>{retailers.map(([retailer, url]) => <Pressable key={retailer} onPress={() => Linking.openURL(url(queryFor(item)))} style={styles.retailer}><Text style={styles.retailerText}>{retailer} ↗</Text></Pressable>)}</View>
                    <View style={styles.expandedActions}>
                      <Pressable onPress={() => editPrice(item)} style={styles.action}><Text style={styles.actionText}>Edit store & price</Text></Pressable>
                      <Pressable onPress={() => removePurchaseItem(item.id)} style={styles.removeButton}><Text style={styles.remove}>Remove item</Text></Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
              </Fragment>
            );
          })}
        </Card>
      )}
      <Text style={styles.disclaimer}>Prices and stock change by store. Verify the live Edmonton listing before recording a price. This app does not scrape or republish retailer data.</Text>
      <Modal transparent visible={Boolean(editing)} animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable style={styles.backdrop} onPress={() => setEditing(null)}><Pressable style={styles.editor} onPress={() => undefined}>
          <Text style={styles.editorTitle}>Store and price</Text><Text style={styles.editorItem}>{editing?.name}</Text>
          {editing && availablePriceOptions(editing).length ? (
            <>
              <Text style={styles.fieldLabel}>AVAILABLE PRICES</Text>
              <View style={styles.priceOptions}>{availablePriceOptions(editing).map((option) => {
                const selected = store === option.store && displayPrice(price) === displayPrice(option.price);
                return <Pressable key={`${option.store}-${option.price}`} onPress={() => { setStore(selected ? '' : option.store); setPrice(selected ? '' : option.price); }} style={[styles.priceOption, selected && styles.priceOptionSelected]}>
                  <View><Text style={[styles.priceOptionStore, selected && styles.priceOptionTextSelected]}>{option.store}</Text><Text style={[styles.priceOptionMeta, selected && styles.priceOptionTextSelected]}>{option.brand || option.source}</Text></View>
                  <Text style={[styles.priceOptionPrice, selected && styles.priceOptionTextSelected]}>{displayPrice(option.price)}</Text>
                </Pressable>;
              })}</View>
            </>
          ) : null}
          <Text style={styles.fieldLabel}>SELECT STORE</Text>
          <View style={styles.storeChoices}>{storeChoices.map((choice) => <Pressable key={choice} onPress={() => setStore(store === choice ? '' : choice)} style={[styles.storeChoice, store === choice && styles.storeChoiceSelected]}><Text style={[styles.storeChoiceText, store === choice && styles.storeChoiceTextSelected]}>{choice}</Text></Pressable>)}</View>
          <TextInput value={store} onChangeText={setStore} placeholder="Or enter another store" autoCapitalize="words" style={styles.input} />
          <Text style={styles.fieldLabel}>PRICE</Text>
          <TextInput value={price} onChangeText={setPrice} placeholder="$2.79" keyboardType="decimal-pad" style={styles.input} />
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
  help: { color: colors.secondary, fontSize: 11, lineHeight: 16 },
  historySearchRow: { position: 'relative', justifyContent: 'center' },
  historySearch: { paddingRight: 40 },
  clearSearch: { position: 'absolute', right: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.sagePale, alignItems: 'center', justifyContent: 'center' },
  clearSearchText: { color: colors.sageDark, fontSize: 20, lineHeight: 22 },
  historyCard: { paddingVertical: 8, gap: 0 },
  historyProduct: { paddingVertical: 8, gap: 7 },
  historyDivider: { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
  historyProductHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  historyProductName: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '900' },
  useHistoryButton: { borderRadius: 999, backgroundColor: colors.sagePale, paddingHorizontal: 9, paddingVertical: 6 },
  useHistoryText: { color: colors.sageDark, fontSize: 10, fontWeight: '800' },
  historyOffers: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  historyOffer: { minWidth: '47%', flexGrow: 1, borderRadius: 10, borderColor: colors.line, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 7 },
  historyBestOffer: { backgroundColor: '#E6F5F2', borderColor: '#B9E1DA' },
  historyStore: { color: colors.secondary, fontSize: 9, fontWeight: '700' },
  historyPrice: { color: colors.ink, fontSize: 14, fontWeight: '900', marginTop: 2, fontVariant: ['tabular-nums'] },
  historyBestText: { color: colors.teal },
  noHistory: { color: colors.secondary, fontSize: 11, textAlign: 'center', paddingVertical: 3 },
  empty: { color: colors.secondary, textAlign: 'center' },
  listCard: { paddingVertical: 2, gap: 0 },
  storeGroupHeader: { marginHorizontal: -2, marginTop: 4, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.sagePale, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  storeGroupName: { color: colors.sageDark, fontSize: 11, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.5 },
  storeGroupCount: { color: colors.secondary, fontSize: 8, fontWeight: '900', letterSpacing: 0.6 },
  itemWrap: { paddingVertical: 5 },
  itemDivider: { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  completedCard: { opacity: 0.58 },
  compactRow: { minHeight: 53, flexDirection: 'row', alignItems: 'center', gap: 8 },
  check: { width: 24, height: 24, borderRadius: 7, borderColor: colors.sage, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: colors.sage },
  checkText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  copy: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, color: colors.ink, fontSize: 15, fontWeight: '800' },
  strike: { textDecorationLine: 'line-through' },
  halal: { color: colors.teal, backgroundColor: '#E6F5F2', borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2, fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  savedOfferRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  savedOffer: { flexShrink: 1, color: colors.sageDark, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  addOfferHint: { color: colors.secondary, fontSize: 11, marginTop: 3 },
  betterButton: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' },
  betterIcon: { color: '#fff', fontSize: 14, lineHeight: 16, fontWeight: '900' },
  editButton: { width: 31, height: 31, borderRadius: 10, backgroundColor: colors.sagePale, alignItems: 'center', justifyContent: 'center' },
  editIcon: { color: colors.sageDark, fontSize: 17, fontWeight: '800' },
  expandButton: { width: 24, height: 31, alignItems: 'center', justifyContent: 'center' },
  expandIcon: { color: colors.secondary, fontSize: 16, fontWeight: '800' },
  priceTip: { marginLeft: 32, marginRight: 8, marginBottom: 6, borderRadius: 11, backgroundColor: '#E6F5F2', borderColor: '#B9E1DA', borderWidth: 1, paddingHorizontal: 11, paddingVertical: 9 },
  priceTipTitle: { color: colors.teal, fontSize: 10, fontWeight: '900', letterSpacing: 0.4 },
  priceTipOffer: { color: colors.ink, fontSize: 14, fontWeight: '900', marginTop: 3, fontVariant: ['tabular-nums'] },
  priceTipBrand: { color: colors.secondary, fontSize: 10, lineHeight: 14, marginTop: 2 },
  expandedArea: { marginLeft: 32, paddingBottom: 7, gap: 8 },
  expandedActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  action: { backgroundColor: colors.sagePale, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 8 },
  actionText: { color: colors.sageDark, fontSize: 11, fontWeight: '800' },
  removeButton: { paddingHorizontal: 8, paddingVertical: 7 },
  remove: { color: colors.danger, fontSize: 11, fontWeight: '700' },
  retailers: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  retailer: { borderColor: colors.line, borderWidth: 1, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 7 },
  retailerText: { color: colors.sageDark, fontSize: 10, fontWeight: '700' },
  disclaimer: { color: colors.secondary, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)', justifyContent: 'center', padding: 24 },
  editor: { backgroundColor: colors.card, borderRadius: 22, padding: 20, gap: 10 },
  editorTitle: { color: colors.ink, fontFamily: 'Georgia', fontSize: 24 },
  editorItem: { color: colors.secondary, fontSize: 14, marginBottom: 2 },
  fieldLabel: { color: colors.secondary, fontSize: 10, fontWeight: '900', letterSpacing: 0.8, marginTop: 3 },
  priceOptions: { gap: 6 },
  priceOption: { minHeight: 48, borderColor: colors.line, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceOptionSelected: { backgroundColor: colors.sage, borderColor: colors.sage },
  priceOptionStore: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  priceOptionMeta: { color: colors.secondary, fontSize: 10, marginTop: 2 },
  priceOptionPrice: { color: colors.sageDark, fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
  priceOptionTextSelected: { color: '#fff' },
  storeChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  storeChoice: { borderColor: colors.line, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 8 },
  storeChoiceSelected: { backgroundColor: colors.sage, borderColor: colors.sage },
  storeChoiceText: { color: colors.secondary, fontSize: 11, fontWeight: '700' },
  storeChoiceTextSelected: { color: '#fff' },
});
