import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { LinearGradient } from 'expo-linear-gradient';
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
import { RecipeCard } from '../components/RecipeCard';
import { COLORS, FONTS, GRADIENTS, RADIUS, SHADOW, SPACING } from '../theme/theme';

interface ForYouScreenProps {
  recommendations: Recipe[];
  likedRecipes: Recipe[];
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
    const base = recommendations.filter(
      (r) => !likedIds.includes(r.id) && !learnedTaste.mutedRecipeIds.includes(r.id)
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
  }, [recommendations, likedIds, learnedTaste.mutedRecipeIds, vibeFilter]);

  const leftCol = visibleRecs.filter((_, idx) => idx % 2 === 0);
  const rightCol = visibleRecs.filter((_, idx) => idx % 2 === 1);

  const latestEventId = learnedTaste.events?.[0]?.id || '';
  const tasteSignature = `${likedIds.join(',')}|${latestEventId}|${preferences.tasteNotes || ''}|${preferences.language}`;
  const lastFetchedSigRef = useRef<string>('');

  const handleGenerateRecommendations = async (append = false) => {
    if (!isLlmConfigured(preferences)) {
      setStatusMsg(
        isZh
          ? '请先在「问厨师」连接 Hugging Face Token，再回来自动发掘专属菜单！'
          : 'Connect your Hugging Face token in Ask first so I can curate live recipes for you!'
      );
      return;
    }

    setLoadingRecs(true);
    setStatusMsg(null);
    try {
      const excludeTitles = [
        ...learnedTaste.likedRecipeTitles,
        ...recommendations.map((r) => r.title),
      ];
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
        lastFetchedSigRef.current = tasteSignature;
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

  useEffect(() => {
    if (
      hasTasteSignals &&
      isLlmConfigured(preferences) &&
      !loadingRecs &&
      recommendations.length === 0 &&
      lastFetchedSigRef.current !== tasteSignature
    ) {
      lastFetchedSigRef.current = tasteSignature;
      handleGenerateRecommendations(false);
    }
  }, [hasTasteSignals, tasteSignature, recommendations.length]);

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
    { key: 'quick', label: isZh ? '20分内' : 'Under 20m' },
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
        <LinearGradient
          colors={GRADIENTS.blushBanner}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.emptyCard}
        >
          <View style={styles.emptyIconCircle}>
            <Ionicons name="sparkles-outline" size={26} color={COLORS.terracottaDark} />
          </View>
          <Text style={styles.emptyTitle}>
            {isZh ? '你的专属灵感板还是空的' : 'Your mood board is waiting'}
          </Text>
          <Text style={styles.emptySub}>
            {isZh
              ? '只要你在「问厨师」聊过想喝或想吃的，或者点过喜欢，这里就会自动为你策展高颜值菜单。'
              : 'Ask for any craving (like matcha, pad thai, or tiramisu) or tap the heart on a dish you love, and this board will curate photo-first recipes around your taste.'}
          </Text>
          <TouchableOpacity
            onPress={onGoToAsk}
            activeOpacity={0.85}
            style={styles.goAskTouch}
          >
            <LinearGradient
              colors={GRADIENTS.primary}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.goAskBtn}
            >
              <Ionicons name="sparkles-outline" size={15} color={COLORS.white} />
              <Text style={styles.goAskText}>
                {isZh ? '去挑选今天的氛围' : 'Pick Today’s Mood'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.setTasteLinkBtn}
            onPress={onOpenPreferences}
          >
            <Text style={styles.setTasteLinkText}>
              {isZh ? '或写一句口味日记 →' : 'Or jot a taste note →'}
            </Text>
          </TouchableOpacity>
        </LinearGradient>
      ) : (
        <>
          <LinearGradient
            colors={GRADIENTS.softCard}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.tasteCard}
          >
            <View style={styles.tasteHeaderRow}>
              <Text style={styles.tasteTitle}>
                {isZh ? '你的口味灵感笔记' : 'Your Taste Notes'}
              </Text>
              <TouchableOpacity onPress={onOpenPreferences} style={styles.editLinkPill}>
                <Text style={styles.editLink}>{isZh ? '编辑' : 'Edit'}</Text>
              </TouchableOpacity>
            </View>

            {learnedTaste.likedRecipeTitles.length > 0 || recentAsks.length > 0 ? (
              <View style={styles.chipsWrap}>
                {learnedTaste.likedRecipeTitles.slice(0, 3).map((title) => (
                  <View key={`like-${title}`} style={styles.likedChip}>
                    <Ionicons name="heart" size={11} color={COLORS.danger} />
                    <Text style={styles.likedChipText} numberOfLines={1}>
                      {title}
                    </Text>
                  </View>
                ))}
                {recentAsks.slice(0, 3).map((q) => (
                  <View key={`ask-${q}`} style={styles.askChip}>
                    <Ionicons name="chatbubble-outline" size={11} color={COLORS.basil} />
                    <Text style={styles.askChipText} numberOfLines={1}>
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
                {isZh ? '全网检索：' : 'Web RAG: '}
                {searchedQueries.join(' · ')}
              </Text>
            ) : null}

            {preferences.tasteNotes ? (
              <Text style={styles.notesPreview} numberOfLines={2}>
                {preferences.tasteNotes}
              </Text>
            ) : null}

            <TouchableOpacity
              onPress={() => handleGenerateRecommendations(true)}
              disabled={loadingRecs}
              activeOpacity={0.85}
              style={{ marginTop: 10 }}
            >
              <LinearGradient
                colors={GRADIENTS.primary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.refreshBtn}
              >
                {loadingRecs ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Ionicons name="sparkles-outline" size={15} color={COLORS.white} />
                )}
                <Text style={styles.refreshBtnText}>
                  {loadingRecs
                    ? isZh
                      ? '正在为你策展 3 道新灵感…'
                      : 'Curating 3 fresh recipes…'
                    : isZh
                    ? '刷新 3 道专属灵感'
                    : 'Curate 3 Fresh Ideas'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            {statusMsg ? <Text style={styles.statusText}>{statusMsg}</Text> : null}
          </LinearGradient>

          {/* Horizontal Vibe Filter Pills */}
          {recommendations.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.filterScroll}
              contentContainerStyle={styles.filterContent}
            >
              {vibeFilters.map((f) => {
                const active = vibeFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    style={[styles.filterPill, active && styles.filterPillActive]}
                    onPress={() => setVibeFilter(f.key)}
                    activeOpacity={0.82}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        active && styles.filterTextActive,
                      ]}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          {/* 2-Column Xiaohongshu / Pinterest Staggered Masonry Waterfall */}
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
                  ? '这个分类暂时没有，点「全部」看看其他灵感吧 ✨'
                  : 'No recipes in this vibe yet — tap All ✨ or curate fresh ideas.'}
              </Text>
            </View>
          ) : null}
        </>
      )}

      {/* Compact Web URL Importer */}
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
              <ActivityIndicator size="small" color={COLORS.white} />
            ) : (
              <Text style={styles.importBtnText}>{t.importBtn}</Text>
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
  content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: 110 },
  emptyCard: {
    borderWidth: 1,
    borderColor: COLORS.blushBorder,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    marginBottom: SPACING.lg,
    ...SHADOW.card,
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255,253,250,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 21,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: SPACING.lg,
  },
  goAskTouch: {
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    ...SHADOW.card,
  },
  goAskBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: RADIUS.pill,
  },
  goAskText: { color: COLORS.white, fontSize: 14, fontWeight: '700' },
  setTasteLinkBtn: { marginTop: 12 },
  setTasteLinkText: { fontSize: 12, fontWeight: '600', color: COLORS.terracottaDark },
  tasteCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    ...SHADOW.card,
  },
  tasteHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  tasteTitle: {
    flex: 1,
    fontFamily: FONTS.serif,
    fontSize: 17,
    fontWeight: '600',
    color: COLORS.ink,
  },
  editLinkPill: {
    backgroundColor: COLORS.terracottaSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  editLink: { fontSize: 11, fontWeight: '700', color: COLORS.terracottaDark },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  likedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.terracottaSoft,
    borderWidth: 1,
    borderColor: COLORS.blushBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    maxWidth: '100%',
  },
  likedChipText: { fontSize: 12, fontWeight: '600', color: COLORS.terracottaDark },
  askChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.basilSoft,
    borderWidth: 1,
    borderColor: COLORS.matchaBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    maxWidth: '100%',
  },
  askChipText: { fontSize: 12, fontWeight: '600', color: COLORS.basil },
  ragTraceText: {
    fontSize: 11,
    color: COLORS.inkMuted,
    marginBottom: 6,
    lineHeight: 16,
  },
  insightText: {
    fontSize: 13,
    color: COLORS.ink,
    lineHeight: 19,
    marginBottom: 6,
    fontWeight: '500',
  },
  notesPreview: {
    fontSize: 12,
    fontStyle: 'italic',
    color: COLORS.inkSecondary,
    marginBottom: 4,
  },
  refreshBtn: {
    borderRadius: RADIUS.pill,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  refreshBtnText: { color: COLORS.white, fontSize: 13, fontWeight: '700' },
  statusText: { marginTop: 8, fontSize: 12, fontWeight: '500', color: COLORS.inkSecondary },
  filterScroll: {
    marginBottom: SPACING.md,
    marginHorizontal: -SPACING.lg,
  },
  filterContent: {
    paddingHorizontal: SPACING.lg,
    gap: 8,
  },
  filterPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  filterPillActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  filterTextActive: {
    color: COLORS.white,
    fontWeight: '700',
  },
  masonryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    marginBottom: SPACING.sm,
  },
  masonryCol: {
    flex: 1,
  },
  filterEmpty: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  filterEmptyText: {
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
  importCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginTop: 6,
    ...SHADOW.card,
  },
  importTitle: {
    fontFamily: FONTS.serif,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 8,
  },
  importRow: { flexDirection: 'row', gap: 8 },
  importInput: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.ink,
  },
  importBtn: {
    backgroundColor: COLORS.plum,
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importBtnText: { color: COLORS.white, fontSize: 13, fontWeight: '700' },
  importErr: { marginTop: 6, fontSize: 12, color: COLORS.danger },
});
