import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  GroceryItem,
  IngredientCategory,
  Language,
} from '../types/recipe';
import { categorizeIngredient } from '../data/cookingGlossary';
import { getT } from '../i18n/translations';
import { AppHeader } from '../components/AppHeader';
import { MenuCardFrame, OrnamentDivider } from '../components/CafeOrnaments';
import { COLORS, FONTS, SHADOW, SPACING } from '../theme/theme';

interface GroceriesScreenProps {
  items: GroceryItem[];
  language: Language;
  onToggleLanguage: () => void;
  onOpenPreferences: () => void;
  onAddItem: (name: string, category: IngredientCategory) => void;
  onToggleItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onClearChecked: () => void;
}

const ORDER: IngredientCategory[] = [
  'Produce',
  'Protein',
  'Dairy & Eggs',
  'Pantry',
  'Spices & Sauces',
  'Other',
];

/**
 * Vintage Parisian Market Receipt / Ledger style Groceries screen:
 * crisp stationery add bar, double-bordered receipt ledger,
 * antique-brass section dividers, and dotted hairline item rows.
 */
export function GroceriesScreen({
  items,
  language,
  onToggleLanguage,
  onOpenPreferences,
  onAddItem,
  onToggleItem,
  onRemoveItem,
  onClearChecked,
}: GroceriesScreenProps) {
  const t = getT(language);
  const [input, setInput] = useState('');

  const grouped = useMemo(() => {
    const map: Record<IngredientCategory, GroceryItem[]> = {
      Produce: [],
      Protein: [],
      'Dairy & Eggs': [],
      Pantry: [],
      'Spices & Sauces': [],
      Other: [],
    };
    for (const item of items) {
      map[item.category || 'Other'].push(item);
    }
    return map;
  }, [items]);

  const checkedCount = items.filter((i) => i.checked).length;

  const handleAdd = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    onAddItem(trimmed, categorizeIngredient(trimmed));
    setInput('');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <AppHeader
        kicker={t.groceriesKicker}
        title={`${t.groceriesHeading} (${items.length - checkedCount} ${t.groceriesLeft})`}
        language={language}
        onToggleLanguage={onToggleLanguage}
        onOpenTaste={onOpenPreferences}
      />

      {/* Sharp Stationery Market Add Bar */}
      <View style={styles.inputRow}>
        <Ionicons
          name="bag-handle-outline"
          size={17}
          color={COLORS.inkSecondary}
          style={{ marginLeft: 11 }}
        />
        <TextInput
          style={styles.input}
          placeholder={t.groceriesPlaceholder}
          placeholderTextColor={COLORS.inkMuted}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={handleAdd}
          returnKeyType="done"
        />
        <TouchableOpacity style={styles.addBtn} onPress={handleAdd}>
          <Text style={styles.addBtnText}>{t.groceriesAddBtn.toUpperCase()}</Text>
        </TouchableOpacity>
      </View>

      {checkedCount > 0 ? (
        <TouchableOpacity style={styles.clearBtn} onPress={onClearChecked}>
          <Ionicons name="trash-outline" size={14} color={COLORS.terracotta} />
          <Text style={styles.clearBtnText}>
            {t.clearChecked.toUpperCase()} ({checkedCount})
          </Text>
        </TouchableOpacity>
      ) : null}

      {items.length === 0 ? (
        <MenuCardFrame style={styles.ledgerShadow} innerStyle={styles.emptyInner}>
          <View style={styles.emptyIconFrame}>
            <Ionicons name="bag-handle-outline" size={22} color={COLORS.terracotta} />
          </View>
          <Text style={styles.emptyTitle}>{t.groceriesEmptyTitle}</Text>
          <OrnamentDivider style={{ width: '60%' }} />
          <Text style={styles.emptySub}>{t.groceriesEmptySub}</Text>
        </MenuCardFrame>
      ) : (
        <MenuCardFrame style={styles.ledgerShadow} innerStyle={styles.ledgerInner}>
          {ORDER.map((cat) => {
            const catItems = grouped[cat];
            if (catItems.length === 0) return null;
            return (
              <View key={cat} style={styles.catGroup}>
                <OrnamentDivider
                  label={`${cat} (${catItems.length})`}
                  style={{ marginTop: 4, marginBottom: 8 }}
                />
                {catItems.map((item, idx) => (
                  <View
                    key={item.id}
                    style={[
                      styles.row,
                      idx === catItems.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <TouchableOpacity
                      style={styles.rowCheckArea}
                      onPress={() => onToggleItem(item.id)}
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name={item.checked ? 'checkbox' : 'square-outline'}
                        size={19}
                        color={item.checked ? COLORS.basil : COLORS.ink}
                      />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.rowTop}>
                          <Text
                            style={[
                              styles.itemName,
                              item.checked && styles.itemChecked,
                            ]}
                            numberOfLines={1}
                          >
                            {item.name}
                          </Text>
                          {item.amount ? (
                            <>
                              <View style={styles.dotLeader} />
                              <Text
                                style={[
                                  styles.itemAmt,
                                  item.checked && styles.itemChecked,
                                ]}
                                numberOfLines={2}
                              >
                                {item.amount}
                              </Text>
                            </>
                          ) : null}
                        </View>
                        {item.fromRecipeTitle ? (
                          <Text style={styles.fromText} numberOfLines={1}>
                            {item.fromRecipeTitle}
                          </Text>
                        ) : null}
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => onRemoveItem(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close" size={16} color={COLORS.inkMuted} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            );
          })}
        </MenuCardFrame>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: 40 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
    marginBottom: SPACING.md,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    fontFamily: FONTS.serif,
    fontSize: 14,
    color: COLORS.ink,
  },
  addBtn: {
    backgroundColor: COLORS.terracotta,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 2,
    marginRight: 5,
  },
  addBtnText: {
    color: COLORS.surface,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.terracotta,
    paddingVertical: 9,
    borderRadius: 2,
    marginBottom: SPACING.md,
  },
  clearBtnText: {
    color: COLORS.terracotta,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  ledgerShadow: { ...SHADOW.card },
  ledgerInner: { paddingHorizontal: 14, paddingVertical: 12 },
  emptyInner: { alignItems: 'center', paddingVertical: 22 },
  emptyIconFrame: {
    width: 44,
    height: 44,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 4,
  },
  emptySub: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 13,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  catGroup: { marginBottom: SPACING.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    borderStyle: 'dotted',
    gap: 10,
  },
  rowCheckArea: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  itemName: {
    fontFamily: FONTS.serif,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
    flexShrink: 1,
  },
  dotLeader: {
    flex: 1,
    minWidth: 10,
    height: 1,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderStrong,
    borderStyle: 'dotted',
    marginTop: 3,
    opacity: 0.4,
  },
  itemAmt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.terracotta,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    maxWidth: '48%',
    textAlign: 'right',
  },
  itemChecked: { textDecorationLine: 'line-through', color: COLORS.inkMuted },
  fromText: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 11,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
});
