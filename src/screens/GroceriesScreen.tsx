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
import { COLORS, RADIUS, SPACING } from '../theme/theme';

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

      <View style={styles.inputRow}>
        <Ionicons
          name="cart-outline"
          size={19}
          color={COLORS.inkMuted}
          style={{ marginLeft: 12 }}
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
          <Text style={styles.addBtnText}>{t.groceriesAddBtn}</Text>
        </TouchableOpacity>
      </View>

      {checkedCount > 0 ? (
        <TouchableOpacity style={styles.clearBtn} onPress={onClearChecked}>
          <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
          <Text style={styles.clearBtnText}>
            {t.clearChecked} ({checkedCount})
          </Text>
        </TouchableOpacity>
      ) : null}

      {items.length === 0 ? (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="bag-handle-outline" size={26} color={COLORS.terracottaDark} />
          </View>
          <Text style={styles.emptyTitle}>{t.groceriesEmptyTitle}</Text>
          <Text style={styles.emptySub}>{t.groceriesEmptySub}</Text>
        </View>
      ) : (
        ORDER.map((cat) => {
          const catItems = grouped[cat];
          if (catItems.length === 0) return null;
          return (
            <View key={cat} style={styles.catGroup}>
              <Text style={styles.catTitle}>
                {cat} ({catItems.length})
              </Text>
              <View style={styles.catCard}>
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
                    >
                      <Ionicons
                        name={item.checked ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={item.checked ? COLORS.basil : COLORS.inkMuted}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.itemName,
                            item.checked && styles.itemChecked,
                          ]}
                        >
                          {item.name}
                          {item.amount ? ` (${item.amount})` : ''}
                        </Text>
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
                      <Ionicons name="trash-outline" size={17} color={COLORS.inkMuted} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: 110 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.blushBorder,
    borderRadius: RADIUS.pill,
    paddingLeft: 6,
    marginBottom: SPACING.md,
  },
  input: { flex: 1, paddingVertical: 11, paddingHorizontal: 10, fontSize: 14, color: COLORS.ink },
  addBtn: {
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    marginRight: 5,
  },
  addBtnText: { color: COLORS.white, fontSize: 13, fontWeight: '800' },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.dangerSoft,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    marginBottom: SPACING.md,
  },
  clearBtnText: { color: COLORS.danger, fontSize: 13, fontWeight: '800' },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.xxl,
    alignItems: 'center',
    marginTop: 8,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.terracottaSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.ink, marginBottom: 4 },
  emptySub: { fontSize: 13, color: COLORS.inkMuted, textAlign: 'center', lineHeight: 19 },
  catGroup: { marginBottom: SPACING.md },
  catTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: COLORS.terracotta,
    marginBottom: 6,
    marginLeft: 6,
  },
  catCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  rowCheckArea: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemName: { fontSize: 14, fontWeight: '700', color: COLORS.ink },
  itemChecked: { textDecorationLine: 'line-through', color: COLORS.inkMuted },
  fromText: { fontSize: 11, color: COLORS.inkMuted, marginTop: 2 },
});
