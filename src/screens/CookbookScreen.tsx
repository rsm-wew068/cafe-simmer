import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import {
  CookedEntry,
  MealType,
  Recipe,
  UserPreferences,
} from '../types/recipe';
import {
  categorizeIngredient,
  detectBeginnerTip,
  detectTimerFromText,
} from '../data/cookingGlossary';
import { editRecipeWithLlm } from '../services/llmRecipeService';
import { getT } from '../i18n/translations';
import { AppHeader } from '../components/AppHeader';
import { MenuCardFrame, OrnamentDivider } from '../components/CafeOrnaments';
import { RecipeCard } from '../components/RecipeCard';
import { COLORS, FONTS, RADIUS, SHADOW, SPACING } from '../theme/theme';

interface CookbookScreenProps {
  allRecipes: Recipe[];
  savedIds: string[];
  likedIds: string[];
  cookedHistory: CookedEntry[];
  preferences: UserPreferences;
  onToggleLanguage: () => void;
  onOpenPreferences: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onToggleSave: (recipe: Recipe) => void;
  onToggleLike: (recipe: Recipe) => void;
  onAddCustomRecipe: (recipe: Recipe) => void;
  onUpdateJournalPhoto?: (recipeId: string, photoUri: string) => void;
  onUpdateJournalEntry?: (
    recipeId: string,
    patch: {
      photoUri?: string;
      outcome?: 'succeeded' | 'failed' | null;
      note?: string;
      agentFeedback?: string;
    }
  ) => void;
  onUpdateRecipe?: (updated: Recipe) => void;
  onRecordRecipeEdit?: (recipe: Recipe, editMessage: string) => void;
  onSaveKitchenMemory?: (memoryLine: string) => void;
}

type SubTab = 'saved' | 'liked' | 'made' | 'mine';

function getChefRank(
  count: number,
  isZh: boolean
): { title: string; nextAt: number; icon: keyof typeof Ionicons.glyphMap } {
  if (count >= 20)
    return { title: isZh ? '传奇大厨' : 'Maison Chef', nextAt: 50, icon: 'trophy-outline' };
  if (count >= 10)
    return { title: isZh ? '私房主厨' : 'Head Chef', nextAt: 20, icon: 'flame-outline' };
  if (count >= 4)
    return { title: isZh ? '家常掌勺' : 'Home Chef', nextAt: 10, icon: 'restaurant-outline' };
  return { title: isZh ? '家常食客' : 'Kitchen Regular', nextAt: 4, icon: 'paw' };
}

export function CookbookScreen({
  allRecipes,
  savedIds,
  likedIds,
  cookedHistory,
  preferences,
  onToggleLanguage,
  onOpenPreferences,
  onSelectRecipe,
  onToggleSave,
  onToggleLike,
  onAddCustomRecipe,
  onUpdateJournalPhoto,
  onUpdateJournalEntry,
  onUpdateRecipe,
  onRecordRecipeEdit,
  onSaveKitchenMemory,
}: CookbookScreenProps) {
  const t = getT(preferences.language);
  const isZh = preferences.language === 'zh';

  const [tab, setTab] = useState<SubTab>('saved');
  const [showAddModal, setShowAddModal] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [improvingIds, setImprovingIds] = useState<Record<string, boolean>>({});
  const [improveErrors, setImproveErrors] = useState<Record<string, string>>({});

  const [title, setTitle] = useState('');
  const [cuisine, setCuisine] = useState('Homemade');
  const [mealType, setMealType] = useState<MealType>('Dinner');
  const [cookMins, setCookMins] = useState('20');
  const [ingredientsText, setIngredientsText] = useState('');
  const [stepsText, setStepsText] = useState('');

  const savedRecipes = useMemo(
    () => allRecipes.filter((r) => savedIds.includes(r.id)),
    [allRecipes, savedIds]
  );

  const likedRecipes = useMemo(
    () => allRecipes.filter((r) => likedIds.includes(r.id)),
    [allRecipes, likedIds]
  );

  const madeRecipes = useMemo(() => {
    const byId = new Map(allRecipes.map((r) => [r.id, r]));
    const countMap = new Map<string, number>();
    const photoMap = new Map<string, string>();
    const dateMap = new Map<string, number>();
    const outcomeMap = new Map<string, 'succeeded' | 'failed'>();
    const noteMap = new Map<string, string>();
    const feedbackMap = new Map<string, string>();
    const orderedIds: string[] = [];
    for (const entry of cookedHistory) {
      countMap.set(entry.recipeId, (countMap.get(entry.recipeId) || 0) + 1);
      if (entry.photoUri && !photoMap.has(entry.recipeId)) {
        photoMap.set(entry.recipeId, entry.photoUri);
      }
      if (!dateMap.has(entry.recipeId)) {
        dateMap.set(entry.recipeId, entry.cookedAt);
      }
      if (entry.outcome && !outcomeMap.has(entry.recipeId)) {
        outcomeMap.set(entry.recipeId, entry.outcome);
      }
      if (entry.note !== undefined && !noteMap.has(entry.recipeId)) {
        noteMap.set(entry.recipeId, entry.note);
      }
      if (entry.agentFeedback && !feedbackMap.has(entry.recipeId)) {
        feedbackMap.set(entry.recipeId, entry.agentFeedback);
      }
      if (!orderedIds.includes(entry.recipeId)) {
        orderedIds.push(entry.recipeId);
      }
    }
    return orderedIds
      .map((id) => {
        const rec = byId.get(id);
        if (!rec) return null;
        return {
          recipe: rec,
          count: countMap.get(id) || 1,
          photoUri: photoMap.get(id),
          cookedAt: dateMap.get(id) || Date.now(),
          outcome: outcomeMap.get(id),
          note: noteMap.get(id) || '',
          agentFeedback: feedbackMap.get(id) || '',
        };
      })
      .filter(
        (
          x
        ): x is {
          recipe: Recipe;
          count: number;
          photoUri: string | undefined;
          cookedAt: number;
          outcome: 'succeeded' | 'failed' | undefined;
          note: string;
          agentFeedback: string;
        } => Boolean(x)
      );
  }, [allRecipes, cookedHistory]);

  const handleImproveFromJournal = async (
    recipe: Recipe,
    outcome: 'succeeded' | 'failed' | undefined,
    noteText: string
  ) => {
    const cleanNote = noteText.trim();
    if (!cleanNote && !outcome) return;
    setImprovingIds((prev) => ({ ...prev, [recipe.id]: true }));
    setImproveErrors((prev) => ({ ...prev, [recipe.id]: '' }));
    try {
      const outcomeLabel =
        outcome === 'failed'
          ? isZh
            ? '结果：翻车/失败'
            : 'Outcome: Failed'
          : outcome === 'succeeded'
          ? isZh
            ? '结果：成功'
            : 'Outcome: Succeeded'
          : '';
      const feedbackPrompt = isZh
        ? `这是我实际做完这道菜后的复盘反馈。${outcomeLabel ? outcomeLabel + '。' : ''}${
            cleanNote ? `我的笔记：${cleanNote}` : '请分析可能翻车的原因并给出更稳妥的改进版。'
          } 请直接帮我优化这道菜谱的配料比例、火候或步骤（步骤里保留具体用量），以便我下次做得更好；如果体现出长期口味或厨具习惯，也请写入 memoryUpdate。`
        : `Here is my real cooking journal feedback after making this dish. ${
            outcomeLabel ? outcomeLabel + '. ' : ''
          }${
            cleanNote
              ? `My note: ${cleanNote}.`
              : 'Please troubleshoot what likely went wrong and make a more reliable version.'
          } Please improve this recipe's ingredient ratios, heat/timing, or steps for next time (keeping exact ingredient amounts inline in each step), and save any lasting taste or equipment takeaway to memoryUpdate.`;

      const res = await editRecipeWithLlm(recipe, feedbackPrompt, preferences);
      if (res.updatedRecipe && onUpdateRecipe) {
        onUpdateRecipe(res.updatedRecipe);
      }
      if (res.memoryUpdate && onSaveKitchenMemory) {
        onSaveKitchenMemory(res.memoryUpdate);
      }
      const summaryForEvent = [outcome ? `[${outcome}]` : '', cleanNote]
        .filter(Boolean)
        .join(' ');
      if (summaryForEvent && onRecordRecipeEdit) {
        onRecordRecipeEdit(res.updatedRecipe || recipe, summaryForEvent);
      }
      onUpdateJournalEntry?.(recipe.id, {
        note: cleanNote,
        agentFeedback: res.replyText,
      });
    } catch (err) {
      setImproveErrors((prev) => ({
        ...prev,
        [recipe.id]:
          err instanceof Error
            ? err.message
            : isZh
            ? '优化失败，请检查 OpenAI API Key 或网络后重试。'
            : 'Could not improve recipe right now. Check your OpenAI API key or network.',
      }));
    } finally {
      setImprovingIds((prev) => ({ ...prev, [recipe.id]: false }));
    }
  };

  const pickJournalPhoto = async (recipeId: string, source: 'camera' | 'library') => {
    if (!onUpdateJournalPhoto) return;
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            isZh ? '需要相机权限' : 'Camera Permission Needed',
            isZh
              ? '请在 iPhone 设置中允许 Meow Café 使用相机。'
              : 'Enable Camera access in iPhone Settings to take a dish photo.'
          );
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.45,
          base64: true,
        });
        if (!res.canceled && res.assets?.[0]?.base64) {
          onUpdateJournalPhoto(recipeId, `data:image/jpeg;base64,${res.assets[0].base64}`);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            isZh ? '需要相册权限' : 'Photos Permission Needed',
            isZh
              ? '请在 iPhone 设置中允许 Meow Café 访问照片。'
              : 'Enable Photos access in iPhone Settings to choose a dish photo.'
          );
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.45,
          base64: true,
        });
        if (!res.canceled && res.assets?.[0]?.base64) {
          onUpdateJournalPhoto(recipeId, `data:image/jpeg;base64,${res.assets[0].base64}`);
        }
      }
    } catch {
      // ignore cancelled picker
    }
  };

  const promptJournalPhoto = (recipeId: string) => {
    if (Platform.OS === 'web') {
      pickJournalPhoto(recipeId, 'library');
      return;
    }
    Alert.alert(
      isZh ? '上传成品照片' : 'Add Dish Photo',
      isZh ? '选择拍照或从相册上传，将作为这张记录卡的封面图' : 'Choose a photo to feature on your Journal card',
      [
        { text: isZh ? '拍照' : 'Take Photo', onPress: () => pickJournalPhoto(recipeId, 'camera') },
        { text: isZh ? '从相册选择' : 'Choose from Library', onPress: () => pickJournalPhoto(recipeId, 'library') },
        { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
      ]
    );
  };

  const formatJournalMeta = (cookedAt: number, count: number) => {
    const d = new Date(cookedAt);
    const dateStr = isZh
      ? `${d.getMonth() + 1}月${d.getDate()}日`
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return count > 1
      ? isZh
        ? `${dateStr} · 做过 ${count} 次`
        : `${dateStr} · ${count}×`
      : dateStr;
  };

  const myRecipes = useMemo(
    () =>
      allRecipes.filter(
        (r) =>
          r.source === 'custom' ||
          r.source === 'web-import' ||
          r.editedByUser
      ),
    [allRecipes]
  );

  const rank = getChefRank(cookedHistory.length, isZh);

  const handleSaveCustom = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const ingLines = ingredientsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const ingredients =
      ingLines.length > 0
        ? ingLines.map((line) => {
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
          })
        : [{ name: isZh ? '自定义食材' : 'Your ingredients', amount: '', category: 'Other' as const }];

    const stepLines = stepsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const steps = (
      stepLines.length > 0
        ? stepLines
        : [isZh ? '准备食材并烹饪至熟透即可！' : 'Prep ingredients and cook until delicious!']
    ).map((instruction) => {
      const timer = detectTimerFromText(instruction);
      const tip = detectBeginnerTip(instruction);
      return {
        instruction,
        timerSeconds: timer?.timerSeconds,
        timerLabel: timer?.timerLabel,
        beginnerTip: tip,
      };
    });

    const newRecipe: Recipe = {
      id: `custom-${Date.now()}`,
      title: cleanTitle,
      subtitle: isZh ? '我的私人食谱' : 'My personal recipe',
      cuisine: cuisine.trim() || 'Homemade',
      mealType,
      difficulty: 'Beginner',
      prepMinutes: 5,
      cookMinutes: parseInt(cookMins, 10) || 20,
      servings: 2,
      emoji: mealType === 'Drink' ? '🧋' : '📒',
      accentColor: COLORS.terracottaSoft,
      dietaryTags: [],
      ingredients,
      steps,
      source: 'custom',
      sourceName: isZh ? '我的菜谱本' : 'My Cookbook',
      createdAt: Date.now(),
    };

    onAddCustomRecipe(newRecipe);
    setTitle('');
    setIngredientsText('');
    setStepsText('');
    setShowAddModal(false);
    setTab('mine');
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <AppHeader
          kicker={t.cookbookKicker}
          title={t.cookbookHeading}
          language={preferences.language}
          onToggleLanguage={onToggleLanguage}
          onOpenTaste={onOpenPreferences}
        />

        {/* Brasserie Folio Header Card + New Recipe */}
        <MenuCardFrame style={styles.rankCardFrame} innerStyle={styles.rankCardInner}>
          <View style={styles.rankIconBox}>
            <Ionicons name={rank.icon} size={19} color={COLORS.terracotta} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rankTitle}>{rank.title}</Text>
            <Text style={styles.rankSub}>
              {isZh
                ? `已做 ${cookedHistory.length} 道 · 喜欢 ${likedRecipes.length} 道`
                : `${cookedHistory.length} cooked · ${likedRecipes.length} liked`}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => setShowAddModal(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={14} color={COLORS.surface} />
            <Text style={styles.addBtnText}>{t.newRecipeBtn.toUpperCase()}</Text>
          </TouchableOpacity>
        </MenuCardFrame>

        {/* Underlined Parisian Archive Tabs */}
        <View style={styles.segBar}>
          {(
            [
              { key: 'saved', label: `${t.subTabSaved} (${savedRecipes.length})` },
              { key: 'liked', label: `${t.subTabLiked} (${likedRecipes.length})` },
              { key: 'made', label: `${t.subTabMade} (${madeRecipes.length})` },
              { key: 'mine', label: `${t.subTabMine} (${myRecipes.length})` },
            ] as const
          ).map((item) => {
            const active = tab === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.segBtn, active && styles.segBtnActive]}
                onPress={() => setTab(item.key)}
              >
                <Text
                  style={[styles.segText, active && styles.segTextActive]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {active ? `◆ ${item.label}` : item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {tab === 'saved' ? (
          savedRecipes.length === 0 ? (
            <MenuCardFrame style={styles.emptyFrame} innerStyle={styles.emptyInner}>
              <View style={styles.emptyIconFrame}>
                <Ionicons name="bookmark-outline" size={20} color={COLORS.terracotta} />
              </View>
              <Text style={styles.emptyTitle}>{t.emptySavedTitle}</Text>
              <OrnamentDivider style={{ width: '60%' }} />
              <Text style={styles.emptySub}>{t.emptySavedSub}</Text>
            </MenuCardFrame>
          ) : (
            <View style={styles.masonryRow}>
              <View style={styles.masonryCol}>
                {savedRecipes
                  .filter((_, i) => i % 2 === 0)
                  .map((recipe, idx) => (
                    <RecipeCard
                      key={recipe.id}
                      recipe={recipe}
                      language={preferences.language}
                      isSaved
                      isLiked={likedIds.includes(recipe.id)}
                      variant="masonry"
                      tall={idx % 2 === 0}
                      onPress={() => onSelectRecipe(recipe)}
                      onToggleSave={() => onToggleSave(recipe)}
                      onToggleLike={() => onToggleLike(recipe)}
                    />
                  ))}
              </View>
              <View style={styles.masonryCol}>
                {savedRecipes
                  .filter((_, i) => i % 2 === 1)
                  .map((recipe, idx) => (
                    <RecipeCard
                      key={recipe.id}
                      recipe={recipe}
                      language={preferences.language}
                      isSaved
                      isLiked={likedIds.includes(recipe.id)}
                      variant="masonry"
                      tall={idx % 2 === 1}
                      onPress={() => onSelectRecipe(recipe)}
                      onToggleSave={() => onToggleSave(recipe)}
                      onToggleLike={() => onToggleLike(recipe)}
                    />
                  ))}
              </View>
            </View>
          )
        ) : null}

        {tab === 'liked' ? (
          likedRecipes.length === 0 ? (
            <MenuCardFrame style={styles.emptyFrame} innerStyle={styles.emptyInner}>
              <View style={styles.emptyIconFrame}>
                <Ionicons name="heart-outline" size={20} color={COLORS.terracotta} />
              </View>
              <Text style={styles.emptyTitle}>{t.emptyLikedTitle}</Text>
              <OrnamentDivider style={{ width: '60%' }} />
              <Text style={styles.emptySub}>{t.emptyLikedSub}</Text>
            </MenuCardFrame>
          ) : (
            <View style={styles.masonryRow}>
              <View style={styles.masonryCol}>
                {likedRecipes
                  .filter((_, i) => i % 2 === 0)
                  .map((recipe, idx) => (
                    <RecipeCard
                      key={recipe.id}
                      recipe={recipe}
                      language={preferences.language}
                      isSaved={savedIds.includes(recipe.id)}
                      isLiked
                      variant="masonry"
                      tall={idx % 2 === 0}
                      onPress={() => onSelectRecipe(recipe)}
                      onToggleSave={() => onToggleSave(recipe)}
                      onToggleLike={() => onToggleLike(recipe)}
                    />
                  ))}
              </View>
              <View style={styles.masonryCol}>
                {likedRecipes
                  .filter((_, i) => i % 2 === 1)
                  .map((recipe, idx) => (
                    <RecipeCard
                      key={recipe.id}
                      recipe={recipe}
                      language={preferences.language}
                      isSaved={savedIds.includes(recipe.id)}
                      isLiked
                      variant="masonry"
                      tall={idx % 2 === 1}
                      onPress={() => onSelectRecipe(recipe)}
                      onToggleSave={() => onToggleSave(recipe)}
                      onToggleLike={() => onToggleLike(recipe)}
                    />
                  ))}
              </View>
            </View>
          )
        ) : null}

        {tab === 'made' ? (
          madeRecipes.length === 0 ? (
            <MenuCardFrame style={styles.emptyFrame} innerStyle={styles.emptyInner}>
              <View style={styles.emptyIconFrame}>
                <Ionicons name="journal-outline" size={20} color={COLORS.terracotta} />
              </View>
              <Text style={styles.emptyTitle}>{t.emptyMadeTitle}</Text>
              <OrnamentDivider style={{ width: '60%' }} />
              <Text style={styles.emptySub}>{t.emptyMadeSub}</Text>
            </MenuCardFrame>
          ) : (
            <View style={styles.journalList}>
              {madeRecipes.map(
                ({ recipe, count, photoUri, cookedAt, outcome, note, agentFeedback }) => {
                  const currentNote =
                    noteDrafts[recipe.id] !== undefined ? noteDrafts[recipe.id] : note;
                  const isImproving = Boolean(improvingIds[recipe.id]);
                  const improveErr = improveErrors[recipe.id];
                  const canImprove = Boolean(currentNote.trim() || outcome);
                  return (
                    <View key={recipe.id} style={styles.journalCardWrap}>
                      <RecipeCard
                        recipe={photoUri ? { ...recipe, imageUrl: photoUri } : recipe}
                        language={preferences.language}
                        isSaved={savedIds.includes(recipe.id)}
                        isLiked={likedIds.includes(recipe.id)}
                        recommendationReason={formatJournalMeta(cookedAt, count)}
                        variant="editorial"
                        onPress={() => onSelectRecipe(recipe)}
                        onToggleSave={() => onToggleSave(recipe)}
                        onToggleLike={() => onToggleLike(recipe)}
                      />
                      <View style={styles.journalPanel}>
                        <View style={styles.journalActionsRow}>
                          <TouchableOpacity
                            style={[
                              styles.outcomeBtn,
                              outcome === 'succeeded' && styles.outcomeBtnSuccessActive,
                            ]}
                            onPress={() =>
                              onUpdateJournalEntry?.(recipe.id, {
                                outcome: outcome === 'succeeded' ? null : 'succeeded',
                              })
                            }
                            activeOpacity={0.82}
                          >
                            <Ionicons
                              name={
                                outcome === 'succeeded'
                                  ? 'checkmark-circle'
                                  : 'checkmark-circle-outline'
                              }
                              size={15}
                              color={outcome === 'succeeded' ? COLORS.surface : COLORS.basil}
                            />
                            <Text
                              style={[
                                styles.outcomeBtnText,
                                { color: outcome === 'succeeded' ? COLORS.surface : COLORS.basil },
                              ]}
                            >
                              {isZh ? '成功' : 'Succeeded'}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[
                              styles.outcomeBtn,
                              outcome === 'failed' && styles.outcomeBtnFailActive,
                            ]}
                            onPress={() =>
                              onUpdateJournalEntry?.(recipe.id, {
                                outcome: outcome === 'failed' ? null : 'failed',
                              })
                            }
                            activeOpacity={0.82}
                          >
                            <Ionicons
                              name={
                                outcome === 'failed'
                                  ? 'close-circle'
                                  : 'close-circle-outline'
                              }
                              size={15}
                              color={outcome === 'failed' ? COLORS.surface : COLORS.danger}
                            />
                            <Text
                              style={[
                                styles.outcomeBtnText,
                                { color: outcome === 'failed' ? COLORS.surface : COLORS.danger },
                              ]}
                            >
                              {isZh ? '翻车' : 'Failed'}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.journalPhotoBtn}
                            onPress={() => promptJournalPhoto(recipe.id)}
                            activeOpacity={0.82}
                          >
                            <Ionicons name="camera-outline" size={14} color={COLORS.terracotta} />
                            <Text style={styles.journalPhotoBtnText} numberOfLines={1}>
                              {photoUri
                                ? isZh
                                  ? '换照片'
                                  : 'Photo'
                                : isZh
                                ? '传照片'
                                : 'Add Photo'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        <View style={styles.journalNoteBox}>
                          <Text style={styles.journalNoteLabel}>
                            {isZh ? '烹饪反馈笔记（可让厨师据此优化菜谱）' : 'FEEDBACK NOTE FOR CHEF'}
                          </Text>
                          <TextInput
                            style={styles.journalNoteInput}
                            multiline
                            value={currentNote}
                            onChangeText={(txt) => {
                              setNoteDrafts((prev) => ({ ...prev, [recipe.id]: txt }));
                              onUpdateJournalEntry?.(recipe.id, { note: txt });
                            }}
                            onEndEditing={() => {
                              if (noteDrafts[recipe.id] !== undefined) {
                                onUpdateJournalEntry?.(recipe.id, {
                                  note: noteDrafts[recipe.id].trim(),
                                });
                              }
                            }}
                            placeholder={
                              isZh
                                ? '写下复盘反馈…（如：有点咸下次少放酱油、烤15分钟需盖锡纸）'
                                : 'Write feedback for the chef… (e.g. too salty, cut soy sauce / top browned too fast)'
                            }
                            placeholderTextColor={COLORS.inkMuted}
                          />

                          <TouchableOpacity
                            style={[
                              styles.improveBtn,
                              (!canImprove || isImproving) && styles.improveBtnDisabled,
                            ]}
                            disabled={!canImprove || isImproving}
                            onPress={() =>
                              handleImproveFromJournal(recipe, outcome, currentNote)
                            }
                            activeOpacity={0.85}
                          >
                            {isImproving ? (
                              <ActivityIndicator size="small" color={COLORS.surface} />
                            ) : (
                              <Ionicons
                                name="sparkles-outline"
                                size={13}
                                color={canImprove ? COLORS.surface : COLORS.inkMuted}
                              />
                            )}
                            <Text
                              style={[
                                styles.improveBtnText,
                                !canImprove && { color: COLORS.inkMuted },
                              ]}
                            >
                              {isImproving
                                ? isZh
                                  ? '厨师正在按反馈优化菜谱…'
                                  : 'IMPROVING RECIPE…'
                                : isZh
                                ? '让厨师按反馈优化菜谱'
                                : 'IMPROVE RECIPE WITH FEEDBACK'}
                            </Text>
                          </TouchableOpacity>

                          {improveErr ? (
                            <Text style={styles.improveErrText}>{improveErr}</Text>
                          ) : null}

                          {agentFeedback ? (
                            <View style={styles.agentFeedbackBox}>
                              <Text style={styles.agentFeedbackLabel}>
                                ◆ {isZh ? '厨师已优化此菜谱' : 'CHEF UPDATED THIS RECIPE'}
                              </Text>
                              <Text style={styles.agentFeedbackText}>{agentFeedback}</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  );
                }
              )}
            </View>
          )
        ) : null}

        {tab === 'mine' ? (
          myRecipes.length === 0 ? (
            <MenuCardFrame style={styles.emptyFrame} innerStyle={styles.emptyInner}>
              <View style={styles.emptyIconFrame}>
                <Ionicons name="book-outline" size={20} color={COLORS.terracotta} />
              </View>
              <Text style={styles.emptyTitle}>{t.emptyMineTitle}</Text>
              <OrnamentDivider style={{ width: '60%' }} />
              <Text style={styles.emptySub}>{t.emptyMineSub}</Text>
            </MenuCardFrame>
          ) : (
            <View style={styles.masonryRow}>
              <View style={styles.masonryCol}>
                {myRecipes
                  .filter((_, i) => i % 2 === 0)
                  .map((recipe, idx) => (
                    <RecipeCard
                      key={recipe.id}
                      recipe={recipe}
                      language={preferences.language}
                      isSaved={savedIds.includes(recipe.id)}
                      isLiked={likedIds.includes(recipe.id)}
                      variant="masonry"
                      tall={idx % 2 === 0}
                      onPress={() => onSelectRecipe(recipe)}
                      onToggleSave={() => onToggleSave(recipe)}
                      onToggleLike={() => onToggleLike(recipe)}
                    />
                  ))}
              </View>
              <View style={styles.masonryCol}>
                {myRecipes
                  .filter((_, i) => i % 2 === 1)
                  .map((recipe, idx) => (
                    <RecipeCard
                      key={recipe.id}
                      recipe={recipe}
                      language={preferences.language}
                      isSaved={savedIds.includes(recipe.id)}
                      isLiked={likedIds.includes(recipe.id)}
                      variant="masonry"
                      tall={idx % 2 === 1}
                      onPress={() => onSelectRecipe(recipe)}
                      onToggleSave={() => onToggleSave(recipe)}
                      onToggleLike={() => onToggleLike(recipe)}
                    />
                  ))}
              </View>
            </View>
          )
        ) : null}
      </ScrollView>

      {/* Add Custom Recipe Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
          <View style={styles.modalTop}>
            <TouchableOpacity onPress={() => setShowAddModal(false)}>
              <Text style={styles.cancelText}>{t.cancel}</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>{t.newRecipeBtn}</Text>
            <TouchableOpacity onPress={handleSaveCustom}>
              <Text style={styles.saveText}>{t.save}</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: SPACING.lg }}>
            <Text style={styles.fieldLabel}>
              {isZh ? '菜谱名称 *' : 'Recipe Name *'}
            </Text>
            <TextInput
              style={styles.input}
              placeholder={isZh ? '例如：番茄炒蛋、自制抹茶拿铁' : "e.g. Mom's Tomato Egg Stir-Fry"}
              placeholderTextColor={COLORS.inkMuted}
              value={title}
              onChangeText={setTitle}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>{isZh ? '菜系/风格' : 'Cuisine'}</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Asian, Café, Italian..."
                  placeholderTextColor={COLORS.inkMuted}
                  value={cuisine}
                  onChangeText={setCuisine}
                />
              </View>
              <View style={{ width: 110 }}>
                <Text style={styles.fieldLabel}>{isZh ? '耗时(分钟)' : 'Mins'}</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={cookMins}
                  onChangeText={setCookMins}
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>{isZh ? '类型' : 'Meal Type'}</Text>
            <View style={styles.mealRow}>
              {(['Breakfast', 'Lunch', 'Dinner', 'Drink', 'Snack'] as MealType[]).map(
                (m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setMealType(m)}
                    style={[styles.mealChip, mealType === m && styles.mealChipActive]}
                  >
                    <Text
                      style={[
                        styles.mealChipText,
                        mealType === m && { color: COLORS.white },
                      ]}
                    >
                      {m}
                    </Text>
                  </TouchableOpacity>
                )
              )}
            </View>

            <Text style={styles.fieldLabel}>
              {isZh
                ? '食材（每行一项，可用「食材 - 用量」）'
                : 'Ingredients (one per line, optional "Name - amount")'}
            </Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              multiline
              placeholder={'Eggs - 3 large\nTomatoes - 2 medium'}
              placeholderTextColor={COLORS.inkMuted}
              value={ingredientsText}
              onChangeText={setIngredientsText}
            />

            <Text style={styles.fieldLabel}>
              {isZh
                ? '步骤（每行一步，写「煮 5 分钟」会自动生成计时器）'
                : 'Steps (one per line — times auto-create timers!)'}
            </Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              multiline
              placeholder={'Scramble eggs softly for 1 minute.\nSauté tomatoes for 4 minutes, then combine!'}
              placeholderTextColor={COLORS.inkMuted}
              value={stepsText}
              onChangeText={setStepsText}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: 40 },
  rankCardFrame: {
    marginBottom: SPACING.md,
    ...SHADOW.card,
  },
  rankCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  rankIconBox: {
    width: 38,
    height: 38,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankTitle: { fontFamily: FONTS.serif, fontSize: 16, fontWeight: '700', color: COLORS.ink },
  rankSub: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.terracotta,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 2,
  },
  addBtnText: {
    color: COLORS.surface,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.0,
  },
  segBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  segBtnActive: { borderBottomColor: COLORS.terracotta },
  segText: {
    fontFamily: FONTS.serif,
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.inkMuted,
  },
  segTextActive: { color: COLORS.terracotta, fontWeight: '700' },
  masonryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
  },
  masonryCol: {
    flex: 1,
  },
  journalList: {
    gap: 16,
  },
  journalCardWrap: {
    marginBottom: 4,
  },
  journalPanel: {
    marginTop: -SPACING.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: COLORS.ink,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
    ...SHADOW.card,
  },
  journalActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  outcomeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 2,
  },
  outcomeBtnSuccessActive: {
    backgroundColor: COLORS.basil,
    borderColor: COLORS.basil,
  },
  outcomeBtnFailActive: {
    backgroundColor: COLORS.danger,
    borderColor: COLORS.danger,
  },
  outcomeBtnText: {
    fontFamily: FONTS.serif,
    fontSize: 12,
    fontWeight: '700',
  },
  journalPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    borderRadius: 2,
  },
  journalPhotoBtnText: {
    fontFamily: FONTS.serif,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  journalNoteBox: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 2,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  journalNoteLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: COLORS.inkMuted,
    marginBottom: 4,
  },
  journalNoteInput: {
    fontFamily: FONTS.serif,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.ink,
    minHeight: 42,
    textAlignVertical: 'top',
    padding: 0,
  },
  improveBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.terracotta,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    borderRadius: 2,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  improveBtnDisabled: {
    backgroundColor: COLORS.bgWarm,
    borderColor: COLORS.border,
  },
  improveBtnText: {
    color: COLORS.surface,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  improveErrText: {
    marginTop: 6,
    fontSize: 11,
    color: COLORS.danger,
  },
  agentFeedbackBox: {
    marginTop: 8,
    paddingHorizontal: 9,
    paddingVertical: 8,
    backgroundColor: COLORS.basilSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaBorder,
    borderRadius: 2,
  },
  agentFeedbackLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.0,
    color: COLORS.basil,
    marginBottom: 3,
  },
  agentFeedbackText: {
    fontFamily: FONTS.serif,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.ink,
  },
  emptyFrame: { ...SHADOW.card },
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
  emptyTitle: { fontFamily: FONTS.serif, fontSize: 18, fontWeight: '700', color: COLORS.ink, marginBottom: 4 },
  emptySub: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 13,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  modalSafe: { flex: 1, backgroundColor: COLORS.bg },
  modalTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  cancelText: { fontSize: 15, color: COLORS.inkSecondary, fontWeight: '600' },
  modalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.ink },
  saveText: { fontSize: 15, color: COLORS.terracotta, fontWeight: '800' },
  fieldLabel: { fontSize: 13, fontWeight: '800', color: COLORS.ink, marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.ink,
  },
  textArea: { minHeight: 100, textAlignVertical: 'top' },
  mealRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  mealChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  mealChipActive: { backgroundColor: COLORS.terracotta, borderColor: COLORS.terracotta },
  mealChipText: { fontSize: 12, fontWeight: '700', color: COLORS.ink },
});
