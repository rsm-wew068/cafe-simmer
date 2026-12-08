import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  CookedEntry,
  LearnedTasteProfile,
  UserPreferences,
} from '../types/recipe';
import {
  DEFAULT_OPENAI_MODEL,
  OPENAI_MODEL_PRESETS,
} from '../services/llmRecipeService';
import { getT } from '../i18n/translations';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/theme';

interface PreferencesModalProps {
  visible: boolean;
  preferences: UserPreferences;
  learnedTaste: LearnedTasteProfile;
  savedRecipeTitles?: string[];
  cookedHistory?: CookedEntry[];
  onSave: (prefs: UserPreferences) => void;
  onResetLearnedTaste: () => void;
  onResetEverything: () => void;
  onClose: () => void;
}

const SOFT_VIBES = [
  { en: 'Less sweet', zh: '微糖不腻' },
  { en: 'Iced café drinks', zh: '冰爽饮品' },
  { en: 'Matcha & berry', zh: '抹茶与莓果' },
  { en: 'Low-cal sweet treats', zh: '低卡甜品' },
  { en: 'Cozy girl dinners', zh: '精致一人食' },
  { en: '15-min solo meals', zh: '15分钟快手菜' },
  { en: 'Creamy & silky', zh: '浓郁奶油系' },
  { en: 'Fresh light bowls', zh: '清爽轻食碗' },
  { en: 'Spicy kick', zh: '香辣过瘾' },
  { en: 'Oat milk / dairy-free', zh: '燕麦奶 / 无乳制品' },
];

export function PreferencesModal({
  visible,
  preferences,
  learnedTaste,
  savedRecipeTitles = [],
  cookedHistory = [],
  onSave,
  onResetLearnedTaste,
  onResetEverything,
  onClose,
}: PreferencesModalProps) {
  const t = getT(preferences.language);
  const isZh = preferences.language === 'zh';

  const [tasteNotes, setTasteNotes] = useState(preferences.tasteNotes || '');
  const [avoidText, setAvoidText] = useState(
    preferences.avoidIngredients.join(', ')
  );
  const [openaiApiKey, setOpenaiApiKey] = useState(preferences.openaiApiKey || '');
  const [openaiModel, setOpenaiModel] = useState(
    preferences.openaiModel || DEFAULT_OPENAI_MODEL
  );
  const [spendingLimitText, setSpendingLimitText] = useState(
    String(preferences.spendingLimitUsd ?? 1)
  );
  const [estimatedSpend, setEstimatedSpend] = useState(preferences.estimatedSpendUsd ?? 0);
  const [backendUrl, setBackendUrl] = useState(preferences.backendUrl || '');
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  useEffect(() => {
    if (visible) {
      setTasteNotes(preferences.tasteNotes || '');
      setAvoidText(preferences.avoidIngredients.join(', '));
      setOpenaiApiKey(preferences.openaiApiKey || '');
      setOpenaiModel(preferences.openaiModel || DEFAULT_OPENAI_MODEL);
      setSpendingLimitText(String(preferences.spendingLimitUsd ?? 1));
      setEstimatedSpend(preferences.estimatedSpendUsd ?? 0);
      setBackendUrl(preferences.backendUrl || '');
      setConfirmResetAll(false);
    }
  }, [visible, preferences]);

  const recentAsks = Array.from(
    new Set(
      (learnedTaste.events || [])
        .filter((e) => e.kind === 'chat_ask')
        .map((e) => e.summary.trim())
        .filter(Boolean)
    )
  ).slice(0, 6);

  const recentEditsAndNotes = Array.from(
    new Set([
      ...(learnedTaste.events || [])
        .filter((e) => e.kind === 'recipe_edit')
        .map((e) => e.summary.trim()),
      ...cookedHistory
        .filter((c) => c.note?.trim())
        .map((c) => `${c.recipeTitle}: ${c.note!.trim()}`),
    ])
  ).slice(0, 5);

  const hasAnyLearnedSignals =
    learnedTaste.likedRecipeTitles.length > 0 ||
    savedRecipeTitles.length > 0 ||
    recentAsks.length > 0 ||
    recentEditsAndNotes.length > 0 ||
    cookedHistory.length > 0 ||
    avoidText.trim().length > 0;

  const autoFillMemoryFromActivity = () => {
    const lines: string[] = [];
    const avoids = avoidText
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (avoids.length > 0) {
      lines.push(isZh ? `忌口食材：${avoids.join('、')}` : `Avoids: ${avoids.join(', ')}`);
    }
    const favoritePool = Array.from(
      new Set([...learnedTaste.likedRecipeTitles, ...savedRecipeTitles])
    ).slice(0, 5);
    if (favoritePool.length > 0) {
      lines.push(
        isZh
          ? `喜欢的菜式方向：${favoritePool.join('、')}`
          : `Enjoyed/saved dishes: ${favoritePool.join(', ')}`
      );
    }
    if (recentAsks.length > 0) {
      lines.push(
        isZh
          ? `近期想吃/常问：${recentAsks.slice(0, 4).join('、')}`
          : `Recent cravings: ${recentAsks.slice(0, 4).join(', ')}`
      );
    }
    if (recentEditsAndNotes.length > 0) {
      lines.push(
        isZh
          ? `烹饪偏好与复盘：${recentEditsAndNotes.slice(0, 2).join('；')}`
          : `Cooking feedback: ${recentEditsAndNotes.slice(0, 2).join('; ')}`
      );
    }
    if (lines.length === 0) return;
    setTasteNotes((prev) => {
      const existing = prev.trim();
      const additions = lines
        .filter((l) => !existing.toLowerCase().includes(l.toLowerCase()))
        .map((l) => `• ${l}`);
      if (additions.length === 0) return prev;
      return existing ? `${existing}\n${additions.join('\n')}` : additions.join('\n');
    });
  };

  const appendVibe = (label: string) => {
    setTasteNotes((prev) => {
      if (prev.toLowerCase().includes(label.toLowerCase())) return prev;
      return prev.trim() ? `${prev.trim()}\n• ${label}` : `• ${label}`;
    });
  };

  const handleSave = () => {
    const avoidIngredients = avoidText
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedLimit = Number.parseFloat(spendingLimitText);
    const spendingLimitUsd =
      !Number.isNaN(parsedLimit) && parsedLimit >= 0 ? parsedLimit : 1;

    onSave({
      ...preferences,
      tasteNotes: tasteNotes.trim(),
      avoidIngredients,
      openaiApiKey: openaiApiKey.trim(),
      openaiModel: openaiModel.trim() || DEFAULT_OPENAI_MODEL,
      spendingLimitUsd,
      estimatedSpendUsd: estimatedSpend,
      backendUrl: backendUrl.trim(),
    });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.cancelText}>{t.cancel}</Text>
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>
            {t.prefsTitle}
          </Text>
          <TouchableOpacity onPress={handleSave}>
            <Text style={styles.saveText}>{t.save}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Agent Taste Memory (self-updating + user-editable!) */}
          <View style={styles.memoryHeaderRow}>
            <Text style={[styles.label, { flex: 1, marginTop: 10 }]}>
              {isZh ? 'AI 口味记忆（对话自动记录 · 可随时编辑）' : 'Agent Taste Memory (Auto-Learned & Editable)'}
            </Text>
            {hasAnyLearnedSignals ? (
              <TouchableOpacity
                style={styles.autoFillBtn}
                onPress={autoFillMemoryFromActivity}
                activeOpacity={0.82}
              >
                <Ionicons name="sparkles-outline" size={12} color={COLORS.terracotta} />
                <Text style={styles.autoFillText}>
                  {isZh ? '从记录提炼' : 'Auto-fill'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <Text style={styles.hint}>
            {isZh
              ? '就像 AI 助手的记忆一样：你在聊天或改菜谱时提到的习惯（比如「喜欢燕麦奶」「不要太甜」）会自动记在这里，你也可以随时修改或删除。'
              : 'Just like memory for an AI agent — preferences you mention in chat or edits (e.g. "prefers oat milk", "less sweet") are automatically saved here, and you can edit or delete any line anytime.'}
          </Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            multiline
            placeholder={
              isZh
                ? '• 喜欢微甜冰抹茶饮品\n• 牛奶默认换燕麦奶\n• 喜欢蒜香酥脆口感…'
                : '• Prefers lightly sweet iced matcha drinks\n• Swaps whole milk for oat milk\n• Loves crispy garlicky noodles...'
            }
            placeholderTextColor={COLORS.inkMuted}
            value={tasteNotes}
            onChangeText={setTasteNotes}
          />

          {/* Quick tap inspiration chips (just appends to your free-form note!) */}
          <View style={styles.rowWrap}>
            {SOFT_VIBES.map((v) => {
              const lbl = isZh ? v.zh : v.en;
              return (
                <TouchableOpacity
                  key={v.en}
                  style={styles.softChip}
                  onPress={() => appendVibe(lbl)}
                >
                  <Text style={styles.softChipText}>+ {lbl}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Optional Avoid Ingredients */}
          <Text style={styles.label}>{t.avoidLabel}</Text>
          <Text style={styles.hint}>{t.avoidHint}</Text>
          <TextInput
            style={styles.input}
            placeholder={isZh ? '可选，例如：香菜、蘑菇、花生' : 'Optional (e.g. cilantro, mushrooms, peanuts)'}
            placeholderTextColor={COLORS.inkMuted}
            value={avoidText}
            onChangeText={setAvoidText}
          />

          {/* Everything AI Learned From Your Activity (Likes, Saves, Asks, Edits & Journal) */}
          <View style={styles.learnedCard}>
            <View style={styles.learnedHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.learnedTitle}>
                  {isZh ? 'AI 已记住的你的互动记忆' : 'What AI Learned From Your Activity'}
                </Text>
                <Text style={styles.hint}>
                  {isZh
                    ? '你问过的菜、收藏、喜欢、改动和复盘笔记，都会被 AI 记住用来做推荐与调整。'
                    : 'Your asks, saved dishes, likes, edits, and journal notes all guide future chats and For You picks.'}
                </Text>
              </View>
              {learnedTaste.likedRecipeTitles.length > 0 ||
              (learnedTaste.events?.length ?? 0) > 0 ||
              Boolean(tasteNotes.trim()) ? (
                <TouchableOpacity
                  onPress={() => {
                    setTasteNotes('');
                    onResetLearnedTaste();
                  }}
                >
                  <Text style={styles.resetLink}>{t.resetLearned}</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {!hasAnyLearnedSignals ? (
              <Text style={styles.emptyLearned}>{t.noLearnedYet}</Text>
            ) : (
              <View style={{ gap: 8 }}>
                {learnedTaste.likedRecipeTitles.length > 0 ? (
                  <View>
                    <Text style={styles.signalSubLabel}>
                      {isZh ? '喜欢的菜谱' : 'LIKED'}
                    </Text>
                    <View style={styles.rowWrap}>
                      {learnedTaste.likedRecipeTitles.map((title) => (
                        <View key={`lk-${title}`} style={styles.likedPill}>
                          <Text style={styles.likedPillText}>{title}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {savedRecipeTitles.length > 0 ? (
                  <View>
                    <Text style={styles.signalSubLabel}>
                      {isZh ? '已收藏的菜谱' : 'SAVED'}
                    </Text>
                    <View style={styles.rowWrap}>
                      {savedRecipeTitles.slice(0, 8).map((title) => (
                        <View key={`sv-${title}`} style={styles.savedPill}>
                          <Text style={styles.savedPillText}>{title}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {recentAsks.length > 0 ? (
                  <View>
                    <Text style={styles.signalSubLabel}>
                      {isZh ? '近期问过' : 'RECENT ASKS'}
                    </Text>
                    <View style={styles.rowWrap}>
                      {recentAsks.map((ask) => (
                        <View key={`ask-${ask}`} style={styles.askPill}>
                          <Text style={styles.askPillText}>{ask}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {recentEditsAndNotes.length > 0 ? (
                  <View>
                    <Text style={styles.signalSubLabel}>
                      {isZh ? '菜谱调整与复盘' : 'EDITS & JOURNAL NOTES'}
                    </Text>
                    {recentEditsAndNotes.map((line, idx) => (
                      <Text key={`ed-${idx}`} style={styles.editNoteLine}>
                        • {line}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            )}
          </View>

          {/* OpenAI Settings */}
          <View style={styles.aiCard}>
            <View style={styles.aiHeader}>
              <Ionicons name="sparkles-outline" size={16} color={COLORS.plum} />
              <Text style={styles.aiTitle}>
                {isZh ? 'OpenAI 模型设置' : 'OpenAI API'}
              </Text>
            </View>
            <Text style={styles.hint}>
              {isZh
                ? '使用你的 OpenAI API Key (sk-...) + 内置联网搜索（低推理模式，默认 gpt-6-luna）。'
                : 'Uses your OpenAI API key (sk-...) + built-in web search (reasoning: low, default: gpt-6-luna).'}
            </Text>

            <TextInput
              style={styles.input}
              placeholder="OpenAI API Key (sk-...)"
              placeholderTextColor={COLORS.inkMuted}
              value={openaiApiKey}
              onChangeText={setOpenaiApiKey}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <View style={styles.rowWrap}>
              {OPENAI_MODEL_PRESETS.map((preset) => {
                const active = openaiModel === preset.id;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    style={[
                      styles.chip,
                      active && { backgroundColor: COLORS.plum, borderColor: COLORS.plum },
                    ]}
                    onPress={() => setOpenaiModel(preset.id)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { fontSize: 11 },
                        active && styles.chipTextActive,
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Custom OpenAI Model ID (e.g. gpt-6-luna or gpt-6.1-terra)"
              placeholderTextColor={COLORS.inkMuted}
              value={openaiModel}
              onChangeText={setOpenaiModel}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={[styles.hint, { marginBottom: 0 }]}>
                {isZh
                  ? `消费上限 (USD) · 已估算使用 $${estimatedSpend.toFixed(3)}`
                  : `Billing limit (USD) · Est. used: $${estimatedSpend.toFixed(3)}`}
              </Text>
              <TouchableOpacity onPress={() => setEstimatedSpend(0)}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.terracotta }}>
                  {isZh ? '清零计数' : 'Reset'}
                </Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              placeholder="Billing limit in USD (default 1)"
              placeholderTextColor={COLORS.inkMuted}
              value={spendingLimitText}
              onChangeText={setSpendingLimitText}
              keyboardType="decimal-pad"
            />
            <TextInput
              style={[styles.input, { marginBottom: 0 }]}
              placeholder="Backend Proxy URL (default https://cafe-simmer.vercel.app)"
              placeholderTextColor={COLORS.inkMuted}
              value={backendUrl}
              onChangeText={setBackendUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
          </View>

          {/* Full Reset Everything (Wipes chats, AI memory, event log, likes, saves, recs & groceries; keeps OpenAI key) */}
          <View style={styles.dangerCard}>
            <Text style={styles.dangerTitle}>
              {isZh ? '清空全部数据并重新开始' : 'Start Fresh (Reset Everything)'}
            </Text>
            <Text style={styles.hint}>
              {isZh
                ? '清空所有历史对话、AI 口味记忆、推荐、收藏、喜欢和购物单（会保留你的 OpenAI API Key）。'
                : 'Wipes all chat history, AI taste memory, event logs, recommendations, saves, likes & groceries (keeps your OpenAI API key).'}
            </Text>
            <TouchableOpacity
              style={[
                styles.resetAllBtn,
                confirmResetAll && styles.resetAllBtnConfirm,
              ]}
              onPress={() => {
                if (!confirmResetAll) {
                  setConfirmResetAll(true);
                } else {
                  setConfirmResetAll(false);
                  onResetEverything();
                }
              }}
              activeOpacity={0.82}
            >
              <Ionicons
                name="trash-outline"
                size={15}
                color={confirmResetAll ? COLORS.white : COLORS.danger}
              />
              <Text
                style={[
                  styles.resetAllText,
                  confirmResetAll && { color: COLORS.white },
                ]}
              >
                {confirmResetAll
                  ? isZh
                    ? '再次点击确认彻底清空'
                    : 'Tap Again to Confirm Full Reset'
                  : isZh
                  ? '一键清空全部对话与 AI 记忆'
                  : 'Reset All Chats, Memory & Recipes'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.ink,
    backgroundColor: COLORS.surface,
    gap: 10,
  },
  cancelText: { fontFamily: FONTS.serif, fontSize: 14, color: COLORS.inkSecondary },
  title: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONTS.serif,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: COLORS.ink,
  },
  saveText: {
    fontFamily: FONTS.serif,
    fontSize: 14,
    color: COLORS.terracotta,
    fontWeight: '700',
  },
  scroll: { flex: 1 },
  content: { padding: SPACING.lg, paddingBottom: 40 },
  label: {
    fontFamily: FONTS.serif,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
    marginTop: 6,
    marginBottom: 4,
  },
  hint: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.inkMuted,
    marginBottom: 8,
    lineHeight: 17,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.ink,
    marginBottom: 10,
  },
  textArea: { minHeight: 82, textAlignVertical: 'top' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
  softChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 2,
  },
  softChipText: { fontFamily: FONTS.serif, fontSize: 12, fontWeight: '600', color: COLORS.terracotta },
  learnedCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    padding: SPACING.md,
    marginTop: 6,
    marginBottom: SPACING.md,
  },
  learnedHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  learnedTitle: { fontFamily: FONTS.serif, fontSize: 14, fontWeight: '700', color: COLORS.ink, marginBottom: 3 },
  resetLink: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: COLORS.terracotta },
  emptyLearned: { fontFamily: FONTS.serif, fontSize: 12, color: COLORS.inkMuted, fontStyle: 'italic' },
  likedPill: {
    backgroundColor: COLORS.terracottaSoft,
    borderWidth: 1,
    borderColor: COLORS.blushBorder,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 2,
  },
  likedPillText: { fontSize: 12, fontWeight: '600', color: COLORS.terracottaDark },
  memoryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  autoFillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    backgroundColor: COLORS.terracottaSoft,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    borderRadius: 2,
    marginTop: 6,
  },
  autoFillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  signalSubLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: COLORS.inkMuted,
    marginBottom: 4,
  },
  savedPill: {
    backgroundColor: COLORS.bgWarm,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 2,
  },
  savedPillText: { fontSize: 12, fontWeight: '600', color: COLORS.ink },
  askPill: {
    backgroundColor: COLORS.basilSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaBorder,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 2,
  },
  askPillText: { fontSize: 12, fontWeight: '600', color: COLORS.basil },
  editNoteLine: {
    fontFamily: FONTS.serif,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.inkSecondary,
    marginBottom: 2,
  },
  chip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 2,
  },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.ink },
  chipTextActive: { color: COLORS.surface },
  aiCard: {
    marginTop: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    padding: SPACING.md,
  },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  aiTitle: { fontFamily: FONTS.serif, fontSize: 14, fontWeight: '700', color: COLORS.ink },
  dangerCard: {
    marginTop: SPACING.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 2,
    padding: SPACING.md,
  },
  dangerTitle: {
    fontFamily: FONTS.serif,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.danger,
    marginBottom: 4,
  },
  resetAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 2,
    paddingVertical: 11,
    marginTop: 4,
  },
  resetAllBtnConfirm: {
    backgroundColor: COLORS.danger,
  },
  resetAllText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: COLORS.danger,
  },
});
