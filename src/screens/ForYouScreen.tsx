import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  LearnedTasteProfile,
  Recipe,
  UserPreferences,
} from '../types/recipe';
import { importRecipeFromUrl } from '../services/webRecipeService';
import {
  isLlmConfigured,
  recommendRecipesWithLlm,
} from '../services/llmRecipeService';
import { getT } from '../i18n/translations';
import { AppHeader } from '../components/AppHeader';
import { MenuCardFrame, OrnamentDivider } from '../components/CafeOrnaments';
import { RecipeCard } from '../components/RecipeCard';
import { COLORS, FONTS, SHADOW, SPACING } from '../theme/theme';

interface ForYouScreenProps {
  recommendations: Recipe[];
  likedRecipes: Recipe[];
  askedAndKnownTitles?: string[];
  savedAndCookedTitles?: string[];
  tasteInsight: string;
  onSetRecommendations: (recipes: Recipe[], insight?: string) => void;
  preferences: UserPreferences;
  learnedTaste: LearnedTasteProfile;
  savedIds: string[];
  likedIds: string[];
  onToggleLanguage: () => void;
  onOpenPreferences: () => void;
  onGoToAsk: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onToggleSave: (recipe: Recipe) => void;
  onToggleLike: (recipe: Recipe) => void;
  onNotForMe: (recipe: Recipe) => void;
  onSaveImportedRecipe: (recipe: Recipe) => void;
}

type VibeFilter = 'all' | 'cafe' | 'sweet' | 'savory' | 'quick';

export function ForYouScreen({
  recommendations,
  likedRecipes,
  askedAndKnownTitles = [],
  savedAndCookedTitles = [],
  tasteInsight,
  onSetRecommendations,
  preferences,
  learnedTaste,
  savedIds,
  likedIds,
  onToggleLanguage,
  onOpenPreferences,
  onGoToAsk,
  onSelectRecipe,
  onToggleSave,
  onToggleLike,
  onNotForMe,
  onSaveImportedRecipe,
}: ForYouScreenProps) {
  const t = getT(preferences.language);
  const isZh = preferences.language === 'zh';

  const [vibeFilter, setVibeFilter] = useState<VibeFilter>('all');
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [searchedQueries, setSearchedQueries] = useState<string[]>([]);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const recentAsks = (learnedTaste.events || [])
    .filter((e) => e.kind === 'chat_ask')
    .map((e) => e.summary)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .slice(0, 4);

  const hasTasteSignals =
    likedIds.length > 0 ||
    (learnedTaste.events?.length ?? 0) > 0 ||
    Boolean(preferences.tasteNotes?.trim());

  const visibleRecs = useMemo(() => {
    const normKey = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
        .trim();
    const askedNorms = [
      ...askedAndKnownTitles,
      ...(learnedTaste.events || [])
        .filter((e) => e.kind === 'chat_ask')
        .map((e) => e.summary),
    ]
      .map(normKey)
      .filter((s) => s.length >= 2);
    const isEchoOfAsked = (title: string) => {
      const t = normKey(title);
      if (!t) return false;
      return askedNorms.some((a) => {
        if (t === a) return true;
        const isCjk = /[\u4e00-\u9fff]/.test(a);
        const strongDish = isCjk ? a.length >= 3 : a.includes(' ') && a.length >= 6;
        return strongDish && (t.includes(a) || a.includes(t));
      });
    };

    const base = recommendations.filter(
      (r) =>
        !likedIds.includes(r.id) &&
        !learnedTaste.mutedRecipeIds.includes(r.id) &&
        !isEchoOfAsked(r.title)
    );
    if (vibeFilter === 'all') return base;
    return base.filter((r) => {
      if (vibeFilter === 'cafe') return r.mealType === 'Drink';
      if (vibeFilter === 'sweet') return r.mealType === 'Dessert' || r.mealType === 'Snack';
      if (vibeFilter === 'savory')
        return r.mealType === 'Dinner' || r.mealType === 'Lunch' || r.mealType === 'Breakfast';
      if (vibeFilter === 'quick') return r.prepMinutes + r.cookMinutes <= 20;
      return true;
    });
  }, [recommendations, likedIds, learnedTaste.mutedRecipeIds, learnedTaste.events, askedAndKnownTitles, vibeFilter]);

  const leftCol = visibleRecs.filter((_, idx) => idx % 2 === 0);
  const rightCol = visibleRecs.filter((_, idx) => idx % 2 === 1);

  const handleGenerateRecommendations = async (append = false) => {
    if (!isLlmConfigured(preferences)) {
      setStatusMsg(
        isZh
          ? '请先在「问厨师」连接 OpenAI API Key，再回来发掘专属菜单。'
          : 'Connect your OpenAI API key in Ask first so I can curate live recipes for you.'
      );
      return;
    }

    setLoadingRecs(true);
    setStatusMsg(null);
    try {
      const allAskedEvents = (learnedTaste.events || [])
        .filter((e) => e.kind === 'chat_ask' || e.kind === 'recipe_save' || e.kind === 'recipe_like')
        .map((e) => e.summary);
      const excludeTitles = Array.from(
        new Set(
          [
            ...askedAndKnownTitles,
            ...savedAndCookedTitles,
            ...allAskedEvents,
            ...learnedTaste.likedRecipeTitles,
            ...recommendations.map((r) => r.title),
          ]
            .map((s) => String(s || '').trim())
            .filter(Boolean)
        )
      );
      const res = await recommendRecipesWithLlm(
        preferences,
        learnedTaste,
        excludeTitles,
        likedRecipes
      );
      if (res.recipes.length > 0) {
        onSetRecommendations(
          append ? [...res.recipes, ...recommendations] : res.recipes,
          res.tasteInsight
        );
        if (res.searchedQueries?.length) {
          setSearchedQueries(res.searchedQueries);
        }
      } else {
        setStatusMsg(
          isZh ? '暂时没有返回新食谱，再点一次试试。' : 'No recipes returned — tap again to retry.'
        );
      }
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Could not generate recommendations right now.'
      );
    } finally {
      setLoadingRecs(false);
    }
  };

  const handleImportUrl = async () => {
    const trimmed = importUrl.trim();
    if (!trimmed) return;
    setImporting(true);
    setImportMsg(null);
    try {
      const recipe = await importRecipeFromUrl(trimmed);
      onSaveImportedRecipe(recipe);
      setImportUrl('');
      onSelectRecipe(recipe);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Could not import URL');
    } finally {
      setImporting(false);
    }
  };

  const vibeFilters: Array<{ key: VibeFilter; label: string }> = [
    { key: 'all', label: isZh ? '全部' : 'All' },
    { key: 'cafe', label: isZh ? '饮品' : 'Café' },
    { key: 'sweet', label: isZh ? '甜品' : 'Sweet' },
    { key: 'savory', label: isZh ? '正餐' : 'Savory' },
    { key: 'quick', label: isZh ? '20分内' : '≤ 20m' },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <AppHeader
        kicker={t.forYouKicker}
        title={t.forYouHeading}
        language={preferences.language}
        onToggleLanguage={onToggleLanguage}
        onOpenTaste={onOpenPreferences}
      />

      {!hasTasteSignals ? (
        <MenuCardFrame style={styles.cardShadow} innerStyle={styles.emptyInner}>
          <View style={styles.emptyIconFrame}>
            <Ionicons name="sparkles-outline" size={22} color={COLORS.terracotta} />
          </View>
          <Text style={styles.emptyTitle}>
            {isZh ? '专属菜单尚未开启' : 'Chef’s Table Awaits'}
          </Text>
          <OrnamentDivider style={{ width: '70%' }} />
          <Text style={styles.emptySub}>
            {isZh
              ? '在「问厨师」点过想吃的菜品，或给喜欢的食谱点赞后，这里会为你策展专属推荐菜单。'
              : 'Ask for any craving in Ask (like matcha, pad thai, or tiramisu) or heart a dish you enjoyed, and your curated menu will appear here.'}
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={onGoToAsk}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>
              {isZh ? '前往今日菜单' : 'OPEN TODAY’S MENU'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.textLinkBtn}
            onPress={onOpenPreferences}
          >
            <Text style={styles.textLink}>
              {isZh ? '或填写口味笔记 →' : 'Or add a taste note →'}
            </Text>
          </TouchableOpacity>
        </MenuCardFrame>
      ) : (
        <>
          <MenuCardFrame style={styles.tasteFrame}>
            <View style={styles.tasteHeaderRow}>
              <Text style={styles.tasteTitle}>
                {isZh ? '主厨口味笔记' : 'CHEF’S TASTE NOTES'}
              </Text>
              <TouchableOpacity onPress={onOpenPreferences} style={styles.editStamp}>
                <Text style={styles.editStampText}>{isZh ? '编辑' : 'EDIT'}</Text>
              </TouchableOpacity>
            </View>

            <OrnamentDivider style={{ marginTop: 4, marginBottom: 10 }} />

            {learnedTaste.likedRecipeTitles.length > 0 || recentAsks.length > 0 ? (
              <View style={styles.chipsWrap}>
                {learnedTaste.likedRecipeTitles.slice(0, 3).map((title) => (
                  <View key={`like-${title}`} style={styles.likedTag}>
                    <Ionicons name="heart" size={10} color={COLORS.terracotta} />
                    <Text style={styles.likedTagText} numberOfLines={1}>
                      {title}
                    </Text>
                  </View>
                ))}
                {recentAsks.slice(0, 3).map((q) => (
                  <View key={`ask-${q}`} style={styles.askTag}>
                    <Ionicons name="chatbubble-outline" size={10} color={COLORS.basil} />
                    <Text style={styles.askTagText} numberOfLines={1}>
                      {q}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {tasteInsight ? (
              <Text style={styles.insightText}>{tasteInsight}</Text>
            ) : null}

            {searchedQueries.length > 0 ? (
              <Text style={styles.ragTraceText} numberOfLines={2}>
                {isZh ? '全网灵感检索：' : 'Web RAG: '}
                {searchedQueries.join(' · ')}
              </Text>
            ) : null}

            {preferences.tasteNotes ? (
              <Text style={styles.notesPreview} numberOfLines={2}>
                {preferences.tasteNotes}
              </Text>
            ) : null}

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => handleGenerateRecommendations(false)}
              disabled={loadingRecs}
              activeOpacity={0.85}
            >
              {loadingRecs ? (
                <ActivityIndicator size="small" color={COLORS.surface} />
              ) : (
                <Ionicons name="sparkles-outline" size={14} color={COLORS.surface} />
              )}
              <Text style={styles.primaryBtnText}>
                {loadingRecs
                  ? isZh
                    ? '正在策展 3 道新菜品…'
                    : 'CURATING 3 FRESH DISHES…'
                  : isZh
                  ? '换一批推荐菜品'
                  : 'CURATE 3 FRESH IDEAS'}
              </Text>
            </TouchableOpacity>

            {statusMsg ? <Text style={styles.statusText}>{statusMsg}</Text> : null}
          </MenuCardFrame>

          {/* Underlined Brasserie Filter Strip with ◆ Diamonds */}
          {recommendations.length > 0 ? (
            <View style={styles.filterRow}>
              {vibeFilters.map((f) => {
                const active = vibeFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    style={[styles.filterTab, active && styles.filterTabActive]}
                    onPress={() => setVibeFilter(f.key)}
                    activeOpacity={0.78}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        active && styles.filterTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {active ? `◆ ${f.label} ◆` : f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          {/* 2-Column Passe-Partout Recipe Plates */}
          {visibleRecs.length > 0 ? (
            <View style={styles.masonryRow}>
              <View style={styles.masonryCol}>
                {leftCol.map((recipe, idx) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    language={preferences.language}
                    isSaved={savedIds.includes(recipe.id)}
                    isLiked={likedIds.includes(recipe.id)}
                    recommendationReason={recipe.recommendationReason || recipe.subtitle}
                    reasonLabel={isZh ? '推荐理由' : 'WHY FOR YOU'}
                    variant="masonry"
                    tall={idx % 2 === 0}
                    onPress={() => onSelectRecipe(recipe)}
                    onToggleSave={() => onToggleSave(recipe)}
                    onToggleLike={() => onToggleLike(recipe)}
                    onNotForMe={() => onNotForMe(recipe)}
                  />
                ))}
              </View>
              <View style={styles.masonryCol}>
                {rightCol.map((recipe, idx) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    language={preferences.language}
                    isSaved={savedIds.includes(recipe.id)}
                    isLiked={likedIds.includes(recipe.id)}
                    recommendationReason={recipe.recommendationReason || recipe.subtitle}
                    reasonLabel={isZh ? '推荐理由' : 'WHY FOR YOU'}
                    variant="masonry"
                    tall={idx % 2 === 1}
                    onPress={() => onSelectRecipe(recipe)}
                    onToggleSave={() => onToggleSave(recipe)}
                    onToggleLike={() => onToggleLike(recipe)}
                    onNotForMe={() => onNotForMe(recipe)}
                  />
                ))}
              </View>
            </View>
          ) : recommendations.length > 0 ? (
            <View style={styles.filterEmpty}>
              <Text style={styles.filterEmptyText}>
                {isZh
                  ? '该分类暂时没有，点「全部」查看或刷新推荐。'
                  : 'No dishes in this section yet — tap All or curate fresh ideas.'}
              </Text>
            </View>
          ) : null}
        </>
      )}

      {/* Stationery URL Importer */}
      <View style={styles.importCard}>
        <Text style={styles.importTitle}>{t.importUrlTitle}</Text>
        <View style={styles.importRow}>
          <TextInput
            style={styles.importInput}
            placeholder={t.importUrlPlaceholder}
            placeholderTextColor={COLORS.inkMuted}
            value={importUrl}
            onChangeText={setImportUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <TouchableOpacity
            style={styles.importBtn}
            onPress={handleImportUrl}
            disabled={importing}
          >
            {importing ? (
              <ActivityIndicator size="small" color={COLORS.surface} />
            ) : (
              <Text style={styles.importBtnText}>{t.importBtn.toUpperCase()}</Text>
            )}
          </TouchableOpacity>
        </View>
        {importMsg ? <Text style={styles.importErr}>{importMsg}</Text> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: 40 },
  cardShadow: { marginBottom: SPACING.lg, ...SHADOW.card },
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
    marginBottom: 12,
  },
  emptyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
  },
  emptySub: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 13,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.lg,
  },
  tasteFrame: {
    marginBottom: SPACING.md,
    ...SHADOW.card,
  },
  tasteHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  tasteTitle: {
    flex: 1,
    fontFamily: FONTS.serif,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.ink,
  },
  editStamp: {
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  editStampText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.0,
    color: COLORS.ink,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  likedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.terracottaSoft,
    borderWidth: 1,
    borderColor: COLORS.blushBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 2,
    maxWidth: '100%',
  },
  likedTagText: { fontSize: 11, fontWeight: '600', color: COLORS.terracottaDark },
  askTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.basilSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 2,
    maxWidth: '100%',
  },
  askTagText: { fontSize: 11, fontWeight: '600', color: COLORS.basil },
  insightText: {
    fontFamily: FONTS.serif,
    fontSize: 13,
    color: COLORS.ink,
    lineHeight: 19,
    marginBottom: 6,
  },
  ragTraceText: {
    fontSize: 11,
    color: COLORS.inkMuted,
    marginBottom: 6,
    lineHeight: 16,
  },
  notesPreview: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginBottom: 8,
  },
  primaryBtn: {
    marginTop: 6,
    backgroundColor: COLORS.terracotta,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    borderRadius: 2,
    paddingVertical: 11,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  primaryBtnText: {
    color: COLORS.surface,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  textLinkBtn: { marginTop: 12 },
  textLink: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.terracotta,
  },
  statusText: { marginTop: 8, fontSize: 12, color: COLORS.inkSecondary },
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  filterTab: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  filterTabActive: {
    borderBottomColor: COLORS.terracotta,
  },
  filterText: {
    fontFamily: FONTS.serif,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  filterTextActive: {
    color: COLORS.terracotta,
    fontWeight: '700',
  },
  masonryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    marginBottom: SPACING.sm,
  },
  masonryCol: { flex: 1 },
  filterEmpty: { paddingVertical: 24, alignItems: 'center' },
  filterEmptyText: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
  importCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    padding: SPACING.md,
    marginTop: 6,
    ...SHADOW.card,
  },
  importTitle: {
    fontFamily: FONTS.serif,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
    marginBottom: 8,
  },
  importRow: { flexDirection: 'row', gap: 8 },
  importInput: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 2,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.ink,
  },
  importBtn: {
    backgroundColor: COLORS.ink,
    paddingHorizontal: 14,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importBtnText: {
    color: COLORS.surface,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  importErr: { marginTop: 6, fontSize: 12, color: COLORS.danger },
});
