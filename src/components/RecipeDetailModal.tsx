import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import {
  IngredientItem,
  Recipe,
  UserPreferences,
} from '../types/recipe';
import {
  buildInlineStepSegments,
  categorizeIngredient,
  detectBeginnerTip,
  detectTimerFromText,
} from '../data/cookingGlossary';
import { editRecipeWithLlm } from '../services/llmRecipeService';
import { resolveRealFoodImageUrl } from '../services/foodImageService';
import { getT } from '../i18n/translations';
import { COLORS, FONTS, RADIUS, SHADOW, SPACING } from '../theme/theme';

interface RecipeDetailModalProps {
  recipe: Recipe | null;
  preferences: UserPreferences;
  isSaved: boolean;
  isLiked: boolean;
  isMade?: boolean;
  onClose: () => void;
  onToggleSave: (recipe: Recipe) => void;
  onToggleLike: (recipe: Recipe) => void;
  onMarkMade?: (recipe: Recipe) => void;
  onUpdateRecipe: (updated: Recipe) => void;
  onRecordRecipeEdit: (recipe: Recipe, editMessage: string) => void;
  onSaveKitchenMemory?: (memoryLine: string) => void;
  onStartCookMode: (recipe: Recipe) => void;
  onAddIngredientsToGroceries: (items: IngredientItem[], recipeTitle: string) => void;
}

function scaleAmount(amount: string, factor: number): string {
  if (factor === 1 || !amount) return amount;
  const fracMatch = amount.match(/^(\d+)\/(\d+)(.*)$/);
  if (fracMatch) {
    const val = (parseInt(fracMatch[1], 10) / parseInt(fracMatch[2], 10)) * factor;
    const nice = Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, '');
    return `${nice}${fracMatch[3]}`;
  }
  const numMatch = amount.match(/^(\d+(?:\.\d+)?)(.*)$/);
  if (numMatch) {
    const val = parseFloat(numMatch[1]) * factor;
    const nice = Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
    return `${nice}${numMatch[2]}`;
  }
  return amount;
}

export function RecipeDetailModal({
  recipe,
  preferences,
  isSaved,
  isLiked,
  isMade = false,
  onClose,
  onToggleSave,
  onToggleLike,
  onMarkMade,
  onUpdateRecipe,
  onRecordRecipeEdit,
  onSaveKitchenMemory,
  onStartCookMode,
  onAddIngredientsToGroceries,
}: RecipeDetailModalProps) {
  const t = getT(preferences.language);
  const isZh = preferences.language === 'zh';

  const [scale, setScale] = useState(1);
  const [addedBanner, setAddedBanner] = useState(false);
  const [checkedIngs, setCheckedIngs] = useState<Record<number, boolean>>({});
  const [refreshingPhoto, setRefreshingPhoto] = useState(false);

  // Interactive Chatbot Editor state
  const [showChatEditor, setShowChatEditor] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState<
    Array<{ role: 'user' | 'bot'; text: string; edited?: boolean }>
  >([]);

  // Direct Manual Edit state
  const [manualEditing, setManualEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editIngredientsText, setEditIngredientsText] = useState('');
  const [editStepsText, setEditStepsText] = useState('');

  useEffect(() => {
    if (recipe) {
      setScale(1);
      setCheckedIngs({});
      setShowChatEditor(false);
      setManualEditing(false);
      setChatHistory([]);
      setChatInput('');
    }
  }, [recipe?.id]);

  if (!recipe) return null;

  const totalTime = recipe.prepMinutes + recipe.cookMinutes;

  const openManualEdit = () => {
    setEditTitle(recipe.title);
    setEditIngredientsText(
      recipe.ingredients
        .map((i) => (i.amount ? `${i.name} - ${i.amount}` : i.name))
        .join('\n')
    );
    setEditStepsText(recipe.steps.map((s) => s.instruction).join('\n'));
    setManualEditing(true);
    setShowChatEditor(false);
  };

  const handleSaveManualEdit = () => {
    const ingredients: IngredientItem[] = editIngredientsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split('-');
        if (parts.length >= 2) {
          const name = parts[0].trim();
          return {
            name,
            amount: parts.slice(1).join('-').trim(),
            category: categorizeIngredient(name),
          };
        }
        return { name: line, amount: '', category: categorizeIngredient(line) };
      });

    const steps = editStepsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((instruction) => {
        const timer = detectTimerFromText(instruction);
        const tip = detectBeginnerTip(instruction);
        return {
          instruction,
          timerSeconds: timer?.timerSeconds,
          timerLabel: timer?.timerLabel,
          beginnerTip: tip,
        };
      });

    const updated: Recipe = {
      ...recipe,
      title: editTitle.trim() || recipe.title,
      ingredients: ingredients.length > 0 ? ingredients : recipe.ingredients,
      steps: steps.length > 0 ? steps : recipe.steps,
      editedByUser: true,
    };

    onUpdateRecipe(updated);
    setManualEditing(false);
  };

  const handleChatEditSend = async (overrideMsg?: string) => {
    const text = (overrideMsg ?? chatInput).trim();
    if (!text || chatLoading) return;
    setChatInput('');
    setChatHistory((prev) => [...prev, { role: 'user', text }]);
    setChatLoading(true);
    try {
      const result = await editRecipeWithLlm(recipe, text, preferences);
      setChatHistory((prev) => [
        ...prev,
        { role: 'bot', text: result.replyText, edited: result.wasEdited },
      ]);
      if (result.updatedRecipe) {
        onUpdateRecipe(result.updatedRecipe);
      }
      if (result.memoryUpdate && onSaveKitchenMemory) {
        onSaveKitchenMemory(result.memoryUpdate);
      }
      onRecordRecipeEdit(result.updatedRecipe || recipe, text);
    } catch (err) {
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'bot',
          text:
            err instanceof Error
              ? err.message
              : isZh
              ? '请先在「问厨师」或「口味」中填入 OpenAI API Key，或点右上角「编辑」手动修改。'
              : 'Add your OpenAI API key (sk-...) in Ask or Taste settings for AI chat editing, or tap Edit above.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleAddGroceries = () => {
    onAddIngredientsToGroceries(recipe.ingredients, recipe.title);
    setAddedBanner(true);
    setTimeout(() => setAddedBanner(false), 2400);
  };

  const handleRefreshPhoto = async () => {
    if (refreshingPhoto) return;
    setRefreshingPhoto(true);
    try {
      const freshUrl = await resolveRealFoodImageUrl(recipe.title);
      onUpdateRecipe({
        ...recipe,
        imageUrl: freshUrl || undefined,
      });
    } finally {
      setRefreshingPhoto(false);
    }
  };

  const isSweetOrDrink = recipe.mealType === 'Drink' || recipe.mealType === 'Dessert';

  return (
    <Modal visible={Boolean(recipe)} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Top Bar */}
          <View style={styles.topBar}>
            <TouchableOpacity onPress={onClose} style={styles.iconBtn}>
              <Ionicons name="close" size={22} color={COLORS.ink} />
            </TouchableOpacity>
            <Text style={styles.topTitle} numberOfLines={1}>
              {recipe.cuisine} · {recipe.mealType}
            </Text>
            {manualEditing ? (
              <TouchableOpacity onPress={handleSaveManualEdit} style={styles.saveEditPill}>
                <Text style={styles.saveEditText}>{t.save}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={openManualEdit} style={styles.editPill}>
                <Ionicons name="create-outline" size={15} color={COLORS.ink} />
                <Text style={styles.editPillText}>{t.editManualBtn}</Text>
              </TouchableOpacity>
            )}
          </View>

          {manualEditing ? (
            <ScrollView contentContainerStyle={styles.content}>
              <Text style={styles.fieldLabel}>
                {isZh ? '菜谱名称' : 'Recipe Title'}
              </Text>
              <TextInput
                style={styles.editInput}
                value={editTitle}
                onChangeText={setEditTitle}
              />

              <Text style={styles.fieldLabel}>
                {isZh ? '食材（每行一项：食材 - 用量）' : 'Ingredients (one per line: Name - amount)'}
              </Text>
              <TextInput
                style={[styles.editInput, styles.editTextArea]}
                multiline
                value={editIngredientsText}
                onChangeText={setEditIngredientsText}
              />

              <Text style={styles.fieldLabel}>
                {isZh ? '步骤（每行一步）' : 'Steps (one per line)'}
              </Text>
              <TextInput
                style={[styles.editInput, styles.editTextArea]}
                multiline
                value={editStepsText}
                onChangeText={setEditStepsText}
              />

              <TouchableOpacity
                style={styles.cancelEditBtn}
                onPress={() => setManualEditing(false)}
              >
                <Text style={styles.cancelEditText}>{t.cancel}</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.content}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Hero */}
              <View style={styles.heroWrap}>
                {recipe.imageUrl ? (
                  <Image
                    source={{ uri: recipe.imageUrl }}
                    style={styles.heroImg}
                    resizeMode="cover"
                  />
                ) : (
                  <View
                    style={[
                      styles.heroFallback,
                      { backgroundColor: COLORS.bgWarm },
                    ]}
                  >
                    <Ionicons
                      name={recipe.mealType === 'Drink' ? 'cafe-outline' : 'restaurant-outline'}
                      size={40}
                      color={COLORS.inkMuted}
                    />
                  </View>
                )}
                <TouchableOpacity
                  style={styles.refreshPhotoBtn}
                  onPress={handleRefreshPhoto}
                  disabled={refreshingPhoto}
                  activeOpacity={0.85}
                >
                  {refreshingPhoto ? (
                    <ActivityIndicator size="small" color={COLORS.ink} />
                  ) : (
                    <Ionicons name="refresh-outline" size={13} color={COLORS.ink} />
                  )}
                  <Text style={styles.refreshPhotoText}>
                    {isZh ? '刷新配图' : 'Fix Photo'}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.title}>{recipe.title}</Text>
              {recipe.subtitle &&
              recipe.subtitle.trim() !== recipe.recommendationReason?.trim() ? (
                <Text style={styles.subtitle}>{recipe.subtitle}</Text>
              ) : null}

              {recipe.recommendationReason ? (
                <View style={styles.recReasonCard}>
                  <Text style={styles.recReasonLabel}>
                    ◆ {isZh ? '推荐理由' : 'WHY WE PICKED THIS FOR YOU'}
                  </Text>
                  <Text style={styles.recReasonText}>{recipe.recommendationReason}</Text>
                </View>
              ) : null}

              {/* Prominent Save (Want to Make) + Like (Made & Loved) Buttons */}
              <View style={styles.saveLikeRow}>
                <TouchableOpacity
                  style={[styles.slBtn, isSaved && styles.slSaveActive]}
                  onPress={() => onToggleSave(recipe)}
                >
                  <Ionicons
                    name={isSaved ? 'bookmark' : 'bookmark-outline'}
                    size={17}
                    color={isSaved ? COLORS.white : COLORS.ink}
                  />
                  <Text style={[styles.slText, isSaved && { color: COLORS.white }]}>
                    {isSaved ? t.savedBtn : t.saveBtn}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.slBtn, isLiked && styles.slLikeActive]}
                  onPress={() => onToggleLike(recipe)}
                >
                  <Ionicons
                    name={isLiked ? 'heart' : 'heart-outline'}
                    size={17}
                    color={isLiked ? COLORS.white : COLORS.danger}
                  />
                  <Text
                    style={[
                      styles.slText,
                      { color: isLiked ? COLORS.white : COLORS.danger },
                    ]}
                  >
                    {isLiked ? t.likedBtn : t.likeBtn}
                  </Text>
                </TouchableOpacity>

                {onMarkMade ? (
                  <TouchableOpacity
                    style={[
                      styles.slBtn,
                      isMade && {
                        backgroundColor: COLORS.basil,
                        borderColor: COLORS.basil,
                      },
                    ]}
                    onPress={() => onMarkMade(recipe)}
                  >
                    <Ionicons
                      name={isMade ? 'journal' : 'journal-outline'}
                      size={17}
                      color={isMade ? COLORS.white : COLORS.basil}
                    />
                    <Text
                      style={[
                        styles.slText,
                        { color: isMade ? COLORS.white : COLORS.basil },
                      ]}
                    >
                      {isZh ? (isMade ? '已记录' : '记录') : isMade ? 'Journaled' : 'Journal'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {recipe.verification?.note ? (
                <View
                  style={{
                    backgroundColor: '#FCFBF7',
                    borderWidth: 1,
                    borderColor: COLORS.roseGold,
                    borderRadius: RADIUS.sm,
                    padding: 12,
                    marginBottom: SPACING.md,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <Ionicons
                      name="shield-checkmark-outline"
                      size={15}
                      color={COLORS.terracotta}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '800',
                        letterSpacing: 0.8,
                        color: COLORS.terracotta,
                        textTransform: 'uppercase',
                      }}
                    >
                      {isZh ? '厨师科学校验 · 已优化' : 'CHEF-CHECKED · CALIBRATED'}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, color: COLORS.ink, lineHeight: 19 }}>
                    {recipe.verification.note}
                  </Text>
                </View>
              ) : null}

              {/* Interactive "Chat to Edit This Recipe" Card */}
              <TouchableOpacity
                style={styles.chatToggleBtn}
                onPress={() => setShowChatEditor((v) => !v)}
                activeOpacity={0.85}
              >
                <Ionicons name="chatbubble-ellipses" size={17} color={COLORS.plum} />
                <Text style={styles.chatToggleText}>{t.editWithChatBtn}</Text>
                <Ionicons
                  name={showChatEditor ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={COLORS.plum}
                />
              </TouchableOpacity>

              {showChatEditor ? (
                <View style={styles.chatEditorBox}>
                  <Text style={styles.chatEditorTitle}>{t.chatEditTitle}</Text>
                  <View style={styles.quickEditChips}>
                    {(isZh
                      ? ['没有糖能换蜂蜜吗？放多少？', '牛奶换燕麦奶', '份量翻倍']
                      : ['No sugar — use honey? How much?', 'Swap milk to oat milk', 'Double servings']
                    ).map((q) => (
                      <TouchableOpacity
                        key={q}
                        style={styles.quickEditChip}
                        onPress={() => handleChatEditSend(q)}
                      >
                        <Text style={styles.quickEditChipText}>{q}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {chatHistory.map((item, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.miniBubble,
                        item.role === 'user' ? styles.miniUser : styles.miniBot,
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniBubbleText,
                          item.role === 'user' && { color: COLORS.white },
                        ]}
                      >
                        {item.text}
                      </Text>
                      {item.edited ? (
                        <Text style={styles.appliedBadge}>{t.applyChanges}</Text>
                      ) : null}
                    </View>
                  ))}

                  <View style={styles.chatEditRow}>
                    <TextInput
                      style={styles.chatEditInput}
                      placeholder={t.chatEditPlaceholder}
                      placeholderTextColor={COLORS.inkMuted}
                      value={chatInput}
                      onChangeText={setChatInput}
                      onSubmitEditing={() => handleChatEditSend()}
                      returnKeyType="send"
                    />
                    <TouchableOpacity
                      style={styles.chatSendBtn}
                      onPress={() => handleChatEditSend()}
                      disabled={chatLoading}
                    >
                      {chatLoading ? (
                        <ActivityIndicator size="small" color={COLORS.white} />
                      ) : (
                        <Ionicons name="arrow-up" size={16} color={COLORS.white} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              {/* Stats row */}
              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>{totalTime} min</Text>
                  <Text style={styles.statLbl}>Time</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>{recipe.difficulty}</Text>
                  <Text style={styles.statLbl}>Level</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>
                    {Math.max(1, Math.round(recipe.servings * scale))}
                  </Text>
                  <Text style={styles.statLbl}>Servings</Text>
                </View>
              </View>

              {recipe.youtubeUrl || recipe.sourceUrl ? (
                <View style={styles.linksRow}>
                  {recipe.youtubeUrl ? (
                    <TouchableOpacity
                      style={styles.linkBtn}
                      onPress={() => WebBrowser.openBrowserAsync(recipe.youtubeUrl!)}
                    >
                      <Ionicons name="logo-youtube" size={16} color="#C93B3B" />
                      <Text style={styles.linkBtnText}>Video</Text>
                    </TouchableOpacity>
                  ) : null}
                  {recipe.sourceUrl ? (
                    <TouchableOpacity
                      style={styles.linkBtn}
                      onPress={() => WebBrowser.openBrowserAsync(recipe.sourceUrl!)}
                    >
                      <Ionicons name="globe-outline" size={16} color={COLORS.ink} />
                      <Text style={styles.linkBtnText} numberOfLines={1}>
                        {recipe.sourceName || 'Web Source'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}

              {/* One-Tap Girlie Quick Swaps */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.quickSwapScroll}
                contentContainerStyle={styles.quickSwapContent}
              >
                {(isSweetOrDrink
                  ? isZh
                    ? [
                        { label: '换燕麦奶', prompt: '把牛奶换成燕麦奶' },
                        { label: '减半糖', prompt: '甜度减半，或者换少量蜂蜜' },
                        { label: '更低卡', prompt: '改成更低卡轻盈的版本' },
                        { label: '冰饮/冰感', prompt: '改成清爽冰饮或冰凉口感版本' },
                      ]
                    : [
                        { label: 'Oat milk', prompt: 'Swap milk for oat milk' },
                        { label: 'Half sugar', prompt: 'Cut sugar in half or swap with honey' },
                        { label: 'Lighter', prompt: 'Make a lighter, lower-calorie version' },
                        { label: 'Iced', prompt: 'Make an iced or chilled version' },
                      ]
                  : isZh
                  ? [
                      { label: '少油清淡', prompt: '改成更少油清淡的版本' },
                      { label: '少盐低钠', prompt: '减少盐和酱油用量，口感更清淡' },
                      { label: '加点辣', prompt: '加一点香辣风味（如小米辣或辣椒油）' },
                      { label: '改一人份', prompt: '改成刚好一人份的精准用量' },
                    ]
                  : [
                      { label: 'Less oil', prompt: 'Make a lighter version with less oil' },
                      { label: 'Less salty', prompt: 'Reduce sodium/soy sauce for a lighter seasoning' },
                      { label: 'Spicier', prompt: 'Add a nice spicy kick' },
                      { label: 'Solo serving', prompt: 'Scale cleanly to 1 solo serving' },
                    ]
                ).map((swap) => (
                  <TouchableOpacity
                    key={swap.label}
                    style={styles.quickSwapPill}
                    onPress={() => {
                      setShowChatEditor(true);
                      handleChatEditSend(swap.prompt);
                    }}
                    activeOpacity={0.82}
                  >
                    <Text style={styles.quickSwapText}>{swap.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Interactive Checkable Ingredients */}
              <View style={styles.secHeaderRow}>
                <Text style={styles.sectionTitle}>
                  {t.ingredients} ({recipe.ingredients.length})
                </Text>
                <View style={styles.scaleRow}>
                  {[0.5, 1, 2].map((f) => (
                    <TouchableOpacity
                      key={f}
                      onPress={() => setScale(f)}
                      style={[styles.scalePill, scale === f && styles.scalePillActive]}
                    >
                      <Text
                        style={[
                          styles.scaleText,
                          scale === f && styles.scaleTextActive,
                        ]}
                      >
                        {f}x
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.ingCard}>
                {recipe.ingredients.map((ing, idx) => {
                  const checked = Boolean(checkedIngs[idx]);
                  const handleRefreshPhoto = async () => {
    if (refreshingPhoto) return;
    setRefreshingPhoto(true);
    try {
      const freshUrl = await resolveRealFoodImageUrl(recipe.title);
      onUpdateRecipe({
        ...recipe,
        imageUrl: freshUrl || undefined,
      });
    } finally {
      setRefreshingPhoto(false);
    }
  };

  const isSweetOrDrink = recipe.mealType === 'Drink' || recipe.mealType === 'Dessert';

  return (
                    <TouchableOpacity
                      key={`${ing.name}-${idx}`}
                      activeOpacity={0.75}
                      onPress={() =>
                        setCheckedIngs((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      style={[
                        styles.ingRow,
                        idx === recipe.ingredients.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <Ionicons
                        name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                        size={19}
                        color={checked ? COLORS.terracotta : COLORS.borderStrong}
                      />
                      <Text
                        style={[
                          styles.ingName,
                          checked && styles.ingNameChecked,
                        ]}
                      >
                        {ing.name}
                      </Text>
                      <Text
                        style={[
                          styles.ingAmt,
                          checked && styles.ingNameChecked,
                        ]}
                      >
                        {scaleAmount(ing.amount, scale)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={styles.groceryBtn}
                onPress={handleAddGroceries}
              >
                <Ionicons name="cart-outline" size={17} color={COLORS.terracotta} />
                <Text style={styles.groceryBtnText}>
                  {addedBanner ? t.addedToGroceries : t.addToGroceries}
                </Text>
              </TouchableOpacity>

              {/* Steps */}
              <Text style={[styles.sectionTitle, { marginTop: SPACING.lg }]}>
                {t.stepsOverview} ({recipe.steps.length})
              </Text>
              {recipe.steps.map((step, i) => {
                const segments = buildInlineStepSegments(
                  step.instruction,
                  recipe.ingredients,
                  (amt) => scaleAmount(amt, scale)
                );
                const handleRefreshPhoto = async () => {
    if (refreshingPhoto) return;
    setRefreshingPhoto(true);
    try {
      const freshUrl = await resolveRealFoodImageUrl(recipe.title);
      onUpdateRecipe({
        ...recipe,
        imageUrl: freshUrl || undefined,
      });
    } finally {
      setRefreshingPhoto(false);
    }
  };

  const isSweetOrDrink = recipe.mealType === 'Drink' || recipe.mealType === 'Dessert';

  return (
                  <View key={i} style={styles.stepPreviewCard}>
                    <View style={styles.stepNumBadge}>
                      <Text style={styles.stepNumText}>{i + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stepPreviewText}>
                        {segments.map((seg, idx) =>
                          seg.isAmount ? (
                            <Text key={idx} style={styles.stepInlineAmt}>
                              {seg.text}
                            </Text>
                          ) : (
                            <Text key={idx}>{seg.text}</Text>
                          )
                        )}
                      </Text>
                      {step.timerSeconds ? (
                        <View style={styles.stepTimerChip}>
                          <Ionicons
                            name="timer-outline"
                            size={13}
                            color={COLORS.terracotta}
                          />
                          <Text style={styles.stepTimerText}>
                            {step.timerLabel ||
                              `${Math.max(1, Math.round(step.timerSeconds / 60))} min`}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}

          {!manualEditing ? (
            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.cookBtn}
                onPress={() => onStartCookMode(recipe)}
                activeOpacity={0.9}
              >
                <Ionicons name="flame" size={20} color={COLORS.white} />
                <Text style={styles.cookBtnText}>{t.startCookMode}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.bgWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.bgWarm,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  editPillText: { fontSize: 12, fontWeight: '700', color: COLORS.ink },
  saveEditPill: {
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
  },
  saveEditText: { fontSize: 13, fontWeight: '800', color: COLORS.white },
  scroll: { flex: 1 },
  content: { padding: SPACING.lg, paddingBottom: 30 },
  heroWrap: {
    position: 'relative',
    height: 236,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.surface,
    padding: 5,
    marginBottom: SPACING.md,
    ...SHADOW.card,
  },
  refreshPhotoBtn: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(252,251,247,0.92)',
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  refreshPhotoText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 0.4,
  },
  heroImg: { width: '100%', height: '100%' },
  heroFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONTS.serif,
    fontSize: 25,
    fontWeight: '700',
    color: COLORS.ink,
    lineHeight: 31,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 13,
    color: COLORS.inkSecondary,
    marginTop: 5,
    lineHeight: 19,
    textAlign: 'center',
  },
  saveLikeRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: SPACING.md,
    marginBottom: 10,
  },
  slBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
  },
  slSaveActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  slLikeActive: { backgroundColor: COLORS.terracotta, borderColor: COLORS.terracotta },
  slText: {
    fontFamily: FONTS.serif,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 0.6,
  },
  chatToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    borderRadius: 2,
    paddingVertical: 11,
    marginBottom: SPACING.md,
  },
  chatToggleText: {
    fontFamily: FONTS.serif,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  chatEditorBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  chatEditorTitle: {
    fontFamily: FONTS.serif,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.terracotta,
    marginBottom: 8,
  },
  quickEditChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  quickEditChip: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 2,
  },
  quickEditChipText: { fontFamily: FONTS.serif, fontSize: 12, color: COLORS.ink },
  miniBubble: {
    borderRadius: 2,
    padding: 10,
    marginBottom: 8,
  },
  miniUser: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.terracotta,
    maxWidth: '88%',
  },
  miniBot: {
    backgroundColor: COLORS.bg,
    borderLeftWidth: 2,
    borderLeftColor: COLORS.roseGold,
    maxWidth: '96%',
  },
  miniBubbleText: { fontSize: 13, color: COLORS.ink, lineHeight: 19 },
  appliedBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.basil,
    marginTop: 5,
  },
  chatEditRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  chatEditInput: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.ink,
  },
  chatSendBtn: {
    width: 36,
    height: 36,
    borderRadius: 2,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: SPACING.md },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 2,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statVal: { fontFamily: FONTS.serif, fontSize: 15, fontWeight: '700', color: COLORS.ink },
  statLbl: { fontSize: 10, letterSpacing: 1.0, textTransform: 'uppercase', color: COLORS.inkMuted, marginTop: 2 },
  linksRow: { flexDirection: 'row', gap: 8, marginBottom: SPACING.md },
  linkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 2,
  },
  linkBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.ink },
  quickSwapScroll: {
    marginBottom: SPACING.md,
    marginHorizontal: -SPACING.lg,
  },
  quickSwapContent: {
    paddingHorizontal: SPACING.lg,
    gap: 8,
  },
  quickSwapPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 2,
  },
  quickSwapText: {
    fontFamily: FONTS.serif,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.terracotta,
  },
  secHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.ink,
    marginBottom: 8,
  },
  scaleRow: { flexDirection: 'row', gap: 6 },
  scalePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  scalePillActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  scaleText: { fontSize: 11, fontWeight: '700', color: COLORS.inkSecondary },
  scaleTextActive: { color: COLORS.surface },
  ingCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.md,
  },
  ingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    borderStyle: 'dotted',
  },
  ingName: { flex: 1, fontFamily: FONTS.serif, fontSize: 15, fontWeight: '700', color: COLORS.ink },
  ingNameChecked: { textDecorationLine: 'line-through', color: COLORS.inkMuted },
  ingAmt: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.terracotta,
    fontVariant: ['tabular-nums'],
    backgroundColor: COLORS.terracottaSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 2,
    overflow: 'hidden',
    maxWidth: '48%',
    textAlign: 'right',
  },
  groceryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.terracotta,
    borderRadius: 2,
    paddingVertical: 12,
  },
  groceryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.0,
    textTransform: 'uppercase',
    color: COLORS.terracotta,
  },
  stepPreviewCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 2,
    padding: SPACING.md,
    marginBottom: 10,
  },
  stepNumBadge: {
    width: 26,
    height: 26,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontFamily: FONTS.serif, fontSize: 13, fontWeight: '700', color: COLORS.terracotta },
  stepPreviewText: { fontSize: 15, color: COLORS.ink, lineHeight: 23 },
  stepInlineAmt: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.terracotta,
    fontVariant: ['tabular-nums'],
  },
  stepTimerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 7,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 2,
  },
  stepTimerText: { fontSize: 11, fontWeight: '700', color: COLORS.terracotta },
  footer: {
    padding: SPACING.md,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.ink,
    backgroundColor: COLORS.surface,
  },
  cookBtn: {
    backgroundColor: COLORS.terracotta,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    borderRadius: 2,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cookBtnText: {
    color: COLORS.surface,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  fieldLabel: { fontSize: 13, fontWeight: '800', color: COLORS.ink, marginBottom: 6, marginTop: 10 },
  editInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.ink,
  },
  editTextArea: { minHeight: 130, textAlignVertical: 'top' },
  cancelEditBtn: { marginTop: 16, alignItems: 'center', paddingVertical: 12 },
  cancelEditText: { fontSize: 14, fontWeight: '700', color: COLORS.inkMuted },
  stepIngPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  stepIngPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bgWarm,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  stepIngPillName: { fontSize: 11, fontWeight: '600', color: COLORS.inkSecondary },
  stepIngPillAmt: { fontSize: 11, fontWeight: '800', color: COLORS.terracotta },
  recReasonCard: {
    marginTop: 10,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.terracottaSoft,
    borderWidth: 1,
    borderColor: COLORS.blushBorder,
    borderRadius: 2,
  },
  recReasonLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: COLORS.terracottaDark,
    marginBottom: 4,
  },
  recReasonText: {
    fontFamily: FONTS.serif,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.ink,
  },
});
