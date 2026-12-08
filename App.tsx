import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  ChatMessage,
  CookedEntry,
  GroceryItem,
  IngredientCategory,
  IngredientItem,
  LearnedTasteProfile,
  Recipe,
  TabKey,
  TasteEventKind,
  UserPreferences,
} from './src/types/recipe';
import { BEGINNER_RECIPES } from './src/data/beginnerRecipes';
import { categorizeIngredient, mergeGroceryList } from './src/data/cookingGlossary';
import { getT } from './src/i18n/translations';
import {
  appendTasteEvent,
  DEFAULT_LEARNED_TASTE,
  recordLikeSignal,
  recordNotForMeSignal,
} from './src/services/tasteLearningEngine';
import {
  isLlmConfigured,
  needsTranslationForLanguage,
  setSpendListener,
  translateAppContentWithLlm,
} from './src/services/llmRecipeService';
import { resolveRealFoodImageUrl } from './src/services/foodImageService';
import {
  clearAllAppData,
  DEFAULT_PREFERENCES,
  loadAppState,
  saveAiRecommendations,
  saveChatHistory,
  saveCookedHistory,
  saveGroceries,
  saveLearnedTaste,
  saveLikedIds,
  savePreferences,
  saveSavedIds,
  saveUserRecipes,
} from './src/services/storageService';
import { ChatScreen } from './src/screens/ChatScreen';
import { ForYouScreen } from './src/screens/ForYouScreen';
import { CookbookScreen } from './src/screens/CookbookScreen';
import { GroceriesScreen } from './src/screens/GroceriesScreen';
import { PreferencesModal } from './src/components/PreferencesModal';
import { RecipeDetailModal } from './src/components/RecipeDetailModal';
import { CookModeModal } from './src/components/CookModeModal';
import { CafeAwningStripe } from './src/components/CafeOrnaments';
import { COLORS, FONTS, RADIUS, SHADOW, SPACING } from './src/theme/theme';

function MainApp() {
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('chat');

  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [learnedTaste, setLearnedTaste] = useState<LearnedTasteProfile>(DEFAULT_LEARNED_TASTE);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [userRecipes, setUserRecipes] = useState<Recipe[]>([]);
  const [aiRecommendations, setAiRecommendations] = useState<Recipe[]>([]);
  const [tasteInsight, setTasteInsight] = useState<string>('');
  const [sessionWebRecipes, setSessionWebRecipes] = useState<Recipe[]>([]);
  const [groceries, setGroceries] = useState<GroceryItem[]>([]);
  const [cookedHistory, setCookedHistory] = useState<CookedEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [showPrefs, setShowPrefs] = useState(false);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [cookModeRecipe, setCookModeRecipe] = useState<Recipe | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const resetGenRef = useRef(0);

  const t = getT(preferences.language);

  useEffect(() => {
    setSpendListener((deltaUsd) => {
      setPreferences((prev) => {
        const nextSpend = Number(((prev.estimatedSpendUsd || 0) + deltaUsd).toFixed(6));
        const updated = { ...prev, estimatedSpendUsd: nextSpend };
        savePreferences(updated).catch(() => {});
        return updated;
      });
    });
    return () => setSpendListener(null);
  }, []);

  useEffect(() => {
    loadAppState().then((state) => {
      setPreferences(state.preferences);
      setLearnedTaste(state.learnedTaste);
      setSavedIds(state.savedIds);
      setLikedIds(state.likedIds);
      setUserRecipes(state.userRecipes);
      setAiRecommendations(state.aiRecommendations);
      const { merged: dedupedGroceries } = mergeGroceryList(state.groceries);
      setGroceries(dedupedGroceries);
      const groceriesChanged =
        dedupedGroceries.length !== state.groceries.length ||
        dedupedGroceries.some(
          (g, idx) =>
            g.amount !== state.groceries[idx]?.amount ||
            g.category !== state.groceries[idx]?.category
        );
      if (groceriesChanged) {
        saveGroceries(dedupedGroceries).catch(() => {});
      }
      setCookedHistory(state.cookedHistory);
      setChatMessages(state.chatHistory);
      setHydrated(true);

      // Backfill real food photos for any previously generated recipes missing an imageUrl
      const missingUser = state.userRecipes.filter((r) => !r.imageUrl);
      const missingRecs = state.aiRecommendations.filter((r) => !r.imageUrl);
      const hasMissingChatPhotos = state.chatHistory.some((m) =>
        m.recipes?.some((r) => !r.imageUrl)
      );

      if (missingUser.length > 0) {
        Promise.all(
          state.userRecipes.map(async (r) =>
            r.imageUrl ? r : { ...r, imageUrl: await resolveRealFoodImageUrl(r.title) }
          )
        ).then((filled) => {
          setUserRecipes(filled);
          saveUserRecipes(filled).catch(() => {});
        });
      }
      if (missingRecs.length > 0) {
        Promise.all(
          state.aiRecommendations.map(async (r) =>
            r.imageUrl ? r : { ...r, imageUrl: await resolveRealFoodImageUrl(r.title) }
          )
        ).then((filled) => {
          setAiRecommendations(filled);
          saveAiRecommendations(filled).catch(() => {});
        });
      }
      if (hasMissingChatPhotos) {
        Promise.all(
          state.chatHistory.map(async (m) => {
            if (!m.recipes || m.recipes.every((r) => r.imageUrl)) return m;
            const fixedRecipes = await Promise.all(
              m.recipes.map(async (r) =>
                r.imageUrl ? r : { ...r, imageUrl: await resolveRealFoodImageUrl(r.title) }
              )
            );
            return { ...m, recipes: fixedRecipes };
          })
        ).then((filledMsgs) => {
          setChatMessages(filledMsgs);
          saveChatHistory(filledMsgs).catch(() => {});
        });
      }

      // Auto-fix mixed-language cached recommendations/recipes on startup
      const initialSnapshot = {
        chatMessages: state.chatHistory,
        recommendations: state.aiRecommendations,
        userRecipes: state.userRecipes,
        likedRecipeTitles: state.learnedTaste.likedRecipeTitles,
        tasteNotes: state.preferences.tasteNotes,
      };
      if (
        isLlmConfigured(state.preferences) &&
        needsTranslationForLanguage(initialSnapshot, state.preferences.language)
      ) {
        translateAppContentWithLlm(
          initialSnapshot,
          state.preferences.language,
          state.preferences
        )
          .then((translated) => {
            if (!translated) return;
            if (translated.recommendations) {
              setAiRecommendations((prev) => {
                const imgMap = new Map(prev.map((r) => [r.id, r.imageUrl]));
                const merged = translated.recommendations!.map((r) => ({
                  ...r,
                  imageUrl: r.imageUrl || imgMap.get(r.id),
                }));
                saveAiRecommendations(merged).catch(() => {});
                return merged;
              });
            }
            if (translated.userRecipes) {
              setUserRecipes((prev) => {
                const imgMap = new Map(prev.map((r) => [r.id, r.imageUrl]));
                const merged = translated.userRecipes!.map((r) => ({
                  ...r,
                  imageUrl: r.imageUrl || imgMap.get(r.id),
                }));
                saveUserRecipes(merged).catch(() => {});
                return merged;
              });
            }
            if (translated.chatMessages) {
              setChatMessages(translated.chatMessages);
              saveChatHistory(translated.chatMessages).catch(() => {});
            }
          })
          .catch(() => {});
      }
    });
  }, []);

  const handleSetAiRecommendations = (next: Recipe[], insight?: string) => {
    setAiRecommendations(next);
    if (insight) setTasteInsight(insight);
    saveAiRecommendations(next).catch(() => {});
  };

  const handleSetChatMessages = (
    updater: (prev: ChatMessage[]) => ChatMessage[]
  ) => {
    setChatMessages((prev) => {
      const next = updater(prev);
      saveChatHistory(next).catch(() => {});
      return next;
    });
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  // Edited/custom/persisted user recipes take precedence over curated defaults by ID
  const allRecipes = useMemo(() => {
    const map = new Map<string, Recipe>();
    for (const r of [...userRecipes, ...aiRecommendations, ...BEGINNER_RECIPES, ...sessionWebRecipes]) {
      if (!map.has(r.id)) map.set(r.id, r);
    }
    return Array.from(map.values());
  }, [userRecipes, aiRecommendations, sessionWebRecipes]);

  const persistRecipeIfNeeded = (recipe: Recipe) => {
    setUserRecipes((prev) => {
      const idx = prev.findIndex((r) => r.id === recipe.id);
      const next =
        idx >= 0
          ? prev.map((r) => (r.id === recipe.id ? recipe : r))
          : [recipe, ...prev];
      saveUserRecipes(next).catch(() => {});
      return next;
    });
  };

  const handleToggleLanguage = async () => {
    const nextLang = preferences.language === 'en' ? 'zh' : 'en';
    const nextPrefs: UserPreferences = { ...preferences, language: nextLang };
    setPreferences(nextPrefs);
    savePreferences(nextPrefs).catch(() => {});

    // Automatically translate existing chat, recommendations, saved recipes & taste memory!
    const snapshot = {
      chatMessages,
      recommendations: aiRecommendations,
      userRecipes,
      likedRecipeTitles: learnedTaste.likedRecipeTitles,
      tasteNotes: nextPrefs.tasteNotes,
    };

    if (
      isLlmConfigured(nextPrefs) &&
      needsTranslationForLanguage(snapshot, nextLang)
    ) {
      showToast(
        nextLang === 'zh'
          ? '正在将对话与食谱自动翻译为中文…'
          : 'Translating chat & recipes to English…'
      );
      try {
        const translated = await translateAppContentWithLlm(
          snapshot,
          nextLang,
          nextPrefs
        );
        if (translated) {
          if (translated.chatMessages) {
            setChatMessages(translated.chatMessages);
            saveChatHistory(translated.chatMessages).catch(() => {});
          }
          if (translated.recommendations) {
            setAiRecommendations(translated.recommendations);
            saveAiRecommendations(translated.recommendations).catch(() => {});
          }
          if (translated.userRecipes) {
            setUserRecipes(translated.userRecipes);
            saveUserRecipes(translated.userRecipes).catch(() => {});
          }
          if (translated.likedRecipeTitles) {
            setLearnedTaste((prev) => {
              const updated = {
                ...prev,
                likedRecipeTitles: translated.likedRecipeTitles!,
              };
              saveLearnedTaste(updated).catch(() => {});
              return updated;
            });
          }
          if (translated.tasteNotes !== undefined) {
            setPreferences((prev) => {
              const updated = { ...prev, tasteNotes: translated.tasteNotes };
              savePreferences(updated).catch(() => {});
              return updated;
            });
          }
          showToast(nextLang === 'zh' ? '已全部切换为中文 ✓' : 'Translated to English ✓');
        }
      } catch {
        // Silently keep UI switched even if network translation fails
      }
    }
  };

  const handleSavePreferences = (next: UserPreferences) => {
    setPreferences(next);
    savePreferences(next).catch(() => {});
    showToast(next.language === 'zh' ? '口味偏好已保存！' : 'Taste profile saved!');
  };

  const handleQuickSaveOpenAiKey = (apiKey: string) => {
    const next: UserPreferences = { ...preferences, openaiApiKey: apiKey.trim() };
    setPreferences(next);
    savePreferences(next).catch(() => {});
    showToast(
      preferences.language === 'zh'
        ? 'OpenAI 模型已连接'
        : 'OpenAI connected'
    );
  };

  // Records every user interaction (ask, edit, save, like, dismiss) into the Event Log
  // and optionally appends an inline memoryUpdate returned by Gemini 4 Hydrogen.
  const recordInteractionAndConsolidate = (
    kind: TasteEventKind,
    summary: string,
    meta?: { cuisine?: string; mealType?: string; ingredients?: string[] },
    baseProfile?: LearnedTasteProfile,
    inlineMemoryUpdate?: string
  ) => {
    const startProfile = baseProfile || learnedTaste;
    const nextProfile = appendTasteEvent(startProfile, kind, summary, meta);
    setLearnedTaste(nextProfile);
    saveLearnedTaste(nextProfile).catch(() => {});

    const cleanNote = inlineMemoryUpdate?.trim();
    if (cleanNote && cleanNote.length > 2) {
      let addedMemory = false;
      setPreferences((prev) => {
        const existing = prev.tasteNotes?.trim() || '';
        if (existing.toLowerCase().includes(cleanNote.toLowerCase())) return prev;
        addedMemory = true;
        const bullet = cleanNote.startsWith('•') ? cleanNote : `• ${cleanNote}`;
        const updated = {
          ...prev,
          tasteNotes: existing ? `${existing}\n${bullet}` : bullet,
        };
        savePreferences(updated).catch(() => {});
        return updated;
      });
      if (addedMemory) {
        showToast(
          preferences.language === 'zh'
            ? `已写入 AI 记忆：${cleanNote}`
            : `Saved to AI Memory: ${cleanNote}`
        );
      }
    }
  };

  const handleRecordChatAsk = (query: string, generated?: Recipe, memoryUpdate?: string) => {
    recordInteractionAndConsolidate(
      'chat_ask',
      query,
      {
        cuisine: generated?.cuisine,
        mealType: generated?.mealType,
        ingredients: generated?.ingredients.map((i) => i.name),
      },
      undefined,
      memoryUpdate
    );
  };

  const handleRecordRecipeEdit = (recipe: Recipe, editMessage: string) => {
    recordInteractionAndConsolidate(
      'recipe_edit',
      `${editMessage} (on ${recipe.title})`,
      { cuisine: recipe.cuisine, mealType: recipe.mealType }
    );
  };

  // Save = "I want to make this" (bookmark)
  const handleToggleSave = (recipe: Recipe) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    const alreadySaved = savedIds.includes(recipe.id);
    const next = alreadySaved
      ? savedIds.filter((id) => id !== recipe.id)
      : [recipe.id, ...savedIds];
    setSavedIds(next);
    saveSavedIds(next).catch(() => {});

    if (!alreadySaved) {
      persistRecipeIfNeeded(recipe);
      recordInteractionAndConsolidate('recipe_save', recipe.title, {
        cuisine: recipe.cuisine,
        mealType: recipe.mealType,
        ingredients: recipe.ingredients.map((i) => i.name),
      });
      showToast(t.saveTooltip);
    }
  };

  // Like = "I made it and I like this recipe" -> strongest preference signal!
  const handleToggleLike = (recipe: Recipe) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    const alreadyLiked = likedIds.includes(recipe.id);
    const nextLiked = alreadyLiked
      ? likedIds.filter((id) => id !== recipe.id)
      : [recipe.id, ...likedIds];
    setLikedIds(nextLiked);
    saveLikedIds(nextLiked).catch(() => {});

    const updatedProfile = recordLikeSignal(learnedTaste, recipe, !alreadyLiked);
    if (!alreadyLiked) {
      persistRecipeIfNeeded(recipe);
      recordInteractionAndConsolidate(
        'recipe_like',
        recipe.title,
        {
          cuisine: recipe.cuisine,
          mealType: recipe.mealType,
          ingredients: recipe.ingredients.map((i) => i.name),
        },
        updatedProfile
      );
      showToast(t.likeTooltip);
    } else {
      setLearnedTaste(updatedProfile);
      saveLearnedTaste(updatedProfile).catch(() => {});
    }
  };

  const handleNotForMe = (recipe: Recipe) => {
    const remainingRecs = aiRecommendations.filter((r) => r.id !== recipe.id);
    setAiRecommendations(remainingRecs);
    saveAiRecommendations(remainingRecs).catch(() => {});

    const updatedProfile = recordNotForMeSignal(learnedTaste, recipe);
    recordInteractionAndConsolidate(
      'recipe_dismiss',
      recipe.title,
      { cuisine: recipe.cuisine, mealType: recipe.mealType },
      updatedProfile
    );
    showToast(
      preferences.language === 'zh' ? '已移除该推荐' : 'Removed from For You'
    );
  };

  const handleResetLearnedTaste = () => {
    resetGenRef.current += 1;
    const emptyTaste: LearnedTasteProfile = {
      ...DEFAULT_LEARNED_TASTE,
      events: [],
    };
    const clearedPrefs: UserPreferences = {
      ...preferences,
      tasteNotes: '',
    };
    setLearnedTaste(emptyTaste);
    setPreferences(clearedPrefs);
    setAiRecommendations([]);
    setTasteInsight('');
    saveLearnedTaste(emptyTaste).catch(() => {});
    savePreferences(clearedPrefs).catch(() => {});
    saveAiRecommendations([]).catch(() => {});
    showToast(
      preferences.language === 'zh'
        ? '已清空 AI 口味记忆与推荐 ✓'
        : 'Cleared AI taste memory & recommendations ✓'
    );
  };

  const handleResetEverything = async () => {
    resetGenRef.current += 1;
    const cleanPrefs = await clearAllAppData(preferences);
    const emptyTaste: LearnedTasteProfile = {
      ...DEFAULT_LEARNED_TASTE,
      events: [],
    };
    setPreferences(cleanPrefs);
    setLearnedTaste(emptyTaste);
    setChatMessages([]);
    setAiRecommendations([]);
    setTasteInsight('');
    setSessionWebRecipes([]);
    setUserRecipes([]);
    setSavedIds([]);
    setLikedIds([]);
    setGroceries([]);
    setCookedHistory([]);
    setSelectedRecipe(null);
    setCookModeRecipe(null);
    setShowPrefs(false);
    setActiveTab('chat');
    showToast(
      cleanPrefs.language === 'zh'
        ? '已清空全部对话、记忆与收藏 ✓（已保留 Token）'
        : 'Everything reset! Starting fresh ✓ (HF token kept)'
    );
  };

  // Any recipe edited manually, via Chef Chat, or via Journal feedback gets persisted immediately!
  const handleUpdateRecipe = (updated: Recipe) => {
    persistRecipeIfNeeded(updated);
    setSelectedRecipe((prev) => (prev && prev.id === updated.id ? updated : prev));
    showToast(
      preferences.language === 'zh' ? '菜谱已按反馈优化保存 ✓' : 'Recipe updated & saved ✓'
    );
  };

  const handleSaveKitchenMemory = (note: string) => {
    const clean = note.trim();
    if (!clean) return;
    setPreferences((prev) => {
      const existing = prev.tasteNotes?.trim() || '';
      if (existing.toLowerCase().includes(clean.toLowerCase())) return prev;
      const bullet = clean.startsWith('•') ? clean : `• ${clean}`;
      const updated = {
        ...prev,
        tasteNotes: existing ? `${existing}\n${bullet}` : bullet,
      };
      savePreferences(updated).catch(() => {});
      return updated;
    });
    showToast(
      preferences.language === 'zh'
        ? `已记住厨房偏好：${clean}`
        : `Saved to Kitchen Memory: ${clean}`
    );
  };

  const handleAddDiscoveredRecipes = (recipes: Recipe[]) => {
    setSessionWebRecipes((prev) => {
      const map = new Map(prev.map((r) => [r.id, r]));
      for (const r of recipes) map.set(r.id, r);
      return Array.from(map.values()).slice(0, 60);
    });
  };

  const handleSaveUserRecipe = (recipe: Recipe) => {
    persistRecipeIfNeeded(recipe);
    showToast(
      preferences.language === 'zh'
        ? `已保存「${recipe.title}」到菜谱本`
        : `Saved "${recipe.title}" to Cookbook!`
    );
  };

  const handleAddIngredientsToGroceries = (
    items: IngredientItem[],
    recipeTitle: string
  ) => {
    setGroceries((prev) => {
      const incoming: GroceryItem[] = items.map((ing, idx) => ({
        id: `groc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        name: ing.name,
        amount: ing.amount,
        category:
          ing.category && ing.category !== 'Other'
            ? ing.category
            : categorizeIngredient(ing.name),
        checked: false,
        fromRecipeTitle: recipeTitle,
      }));
      const { merged, addedCount, mergedCount } = mergeGroceryList(prev, incoming);
      saveGroceries(merged).catch(() => {});
      if (addedCount > 0 || mergedCount > 0) {
        showToast(
          preferences.language === 'zh'
            ? mergedCount > 0
              ? `已添加 ${addedCount} 项、合并 ${mergedCount} 项同类食材`
              : `已添加 ${addedCount} 项到购物单`
            : mergedCount > 0
            ? `Added ${addedCount} & merged ${mergedCount} matching items`
            : `Added ${addedCount} items to Groceries`
        );
      }
      return merged;
    });
  };

  const handleAddSingleGrocery = (name: string, category: IngredientCategory) => {
    setGroceries((prev) => {
      const { merged } = mergeGroceryList(prev, [
        { id: `groc-${Date.now()}`, name, category, checked: false },
      ]);
      saveGroceries(merged).catch(() => {});
      return merged;
    });
  };

  const handleToggleGrocery = (id: string) => {
    setGroceries((prev) => {
      const next = prev.map((g) => (g.id === id ? { ...g, checked: !g.checked } : g));
      saveGroceries(next).catch(() => {});
      return next;
    });
  };

  const handleRemoveGrocery = (id: string) => {
    setGroceries((prev) => {
      const next = prev.filter((g) => g.id !== id);
      saveGroceries(next).catch(() => {});
      return next;
    });
  };

  const handleClearCheckedGroceries = () => {
    setGroceries((prev) => {
      const next = prev.filter((g) => !g.checked);
      saveGroceries(next).catch(() => {});
      return next;
    });
  };

  const handleMarkCooked = (recipe: Recipe) => {
    persistRecipeIfNeeded(recipe);
    const entry: CookedEntry = {
      recipeId: recipe.id,
      recipeTitle: recipe.title,
      emoji: recipe.emoji,
      cookedAt: Date.now(),
    };
    setCookedHistory((prev) => {
      const next = [entry, ...prev];
      saveCookedHistory(next).catch(() => {});
      return next;
    });
    showToast(
      preferences.language === 'zh'
        ? '已记入菜谱本「记录」，可上传你的成品照'
        : 'Logged to Cookbook → Journal'
    );
  };

  const handleUpdateJournalEntry = (
    recipeId: string,
    patch: {
      photoUri?: string;
      outcome?: 'succeeded' | 'failed' | null;
      note?: string;
      agentFeedback?: string;
    }
  ) => {
    setCookedHistory((prev) => {
      let updatedOne = false;
      const next = prev.map((entry) => {
        if (!updatedOne && entry.recipeId === recipeId) {
          updatedOne = true;
          const nextEntry: CookedEntry = { ...entry };
          if (patch.photoUri !== undefined) nextEntry.photoUri = patch.photoUri;
          if (patch.outcome !== undefined) {
            nextEntry.outcome = patch.outcome === null ? undefined : patch.outcome;
          }
          if (patch.note !== undefined) nextEntry.note = patch.note;
          if (patch.agentFeedback !== undefined) nextEntry.agentFeedback = patch.agentFeedback;
          return nextEntry;
        }
        return entry;
      });
      saveCookedHistory(next).catch(() => {});
      return next;
    });
    if (patch.photoUri !== undefined) {
      showToast(
        preferences.language === 'zh'
          ? '已更新成品照片！'
          : 'Journal photo updated!'
      );
    }
  };

  const handleUpdateJournalPhoto = (recipeId: string, photoUri: string) => {
    handleUpdateJournalEntry(recipeId, { photoUri });
  };

  const handleStartCookMode = (recipe: Recipe) => {
    setSelectedRecipe(null);
    setCookModeRecipe(recipe);
  };

  const uncheckedGroceryCount = groceries.filter((g) => !g.checked).length;

  const tabs: Array<{
    key: TabKey;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconActive: keyof typeof Ionicons.glyphMap;
  }> = [
    { key: 'chat', label: t.tabChat, icon: 'chatbubble-ellipses-outline', iconActive: 'chatbubble-ellipses' },
    { key: 'foryou', label: t.tabForYou, icon: 'sparkles-outline', iconActive: 'sparkles' },
    { key: 'cookbook', label: t.tabCookbook, icon: 'book-outline', iconActive: 'book' },
    { key: 'groceries', label: t.tabGroceries, icon: 'bag-handle-outline', iconActive: 'bag-handle' },
  ];

  if (!hydrated) {
    return (
      <SafeAreaView style={styles.loadingWrap} edges={['top', 'bottom']}>
        <ActivityIndicator size="large" color={COLORS.terracotta} />
        <Text style={styles.loadingText}>Simmer…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar style="dark" />
      <CafeAwningStripe />

      <View style={styles.screenArea}>
        {activeTab === 'chat' ? (
          <ChatScreen
            messages={chatMessages}
            onSetMessages={handleSetChatMessages}
            preferences={preferences}
            learnedTaste={learnedTaste}
            knownRecipes={userRecipes}
            savedIds={savedIds}
            likedIds={likedIds}
            onToggleLanguage={handleToggleLanguage}
            onOpenPreferences={() => setShowPrefs(true)}
            onQuickSaveOpenAiKey={handleQuickSaveOpenAiKey}
            onRecordChatAsk={handleRecordChatAsk}
            onSelectRecipe={setSelectedRecipe}
            onToggleSave={handleToggleSave}
            onToggleLike={handleToggleLike}
            onAddDiscoveredRecipes={handleAddDiscoveredRecipes}
            onSaveImportedRecipe={handleSaveUserRecipe}
          />
        ) : null}

        {activeTab === 'foryou' ? (
          <ForYouScreen
            recommendations={aiRecommendations}
            likedRecipes={allRecipes.filter((r) => likedIds.includes(r.id))}
            askedAndKnownTitles={Array.from(
              new Set(chatMessages.flatMap((m) => (m.recipes || []).map((r) => r.title)))
            )}
            savedAndCookedTitles={Array.from(
              new Set([
                ...userRecipes
                  .filter((r) => savedIds.includes(r.id) || likedIds.includes(r.id) || r.source === 'custom')
                  .map((r) => r.title),
                ...cookedHistory.map((c) => c.recipeTitle),
              ])
            )}
            tasteInsight={tasteInsight}
            onSetRecommendations={handleSetAiRecommendations}
            preferences={preferences}
            learnedTaste={learnedTaste}
            savedIds={savedIds}
            likedIds={likedIds}
            onToggleLanguage={handleToggleLanguage}
            onOpenPreferences={() => setShowPrefs(true)}
            onGoToAsk={() => setActiveTab('chat')}
            onSelectRecipe={setSelectedRecipe}
            onToggleSave={handleToggleSave}
            onToggleLike={handleToggleLike}
            onNotForMe={handleNotForMe}
            onSaveImportedRecipe={handleSaveUserRecipe}
          />
        ) : null}

        {activeTab === 'cookbook' ? (
          <CookbookScreen
            allRecipes={allRecipes}
            savedIds={savedIds}
            likedIds={likedIds}
            cookedHistory={cookedHistory}
            preferences={preferences}
            onToggleLanguage={handleToggleLanguage}
            onOpenPreferences={() => setShowPrefs(true)}
            onSelectRecipe={setSelectedRecipe}
            onToggleSave={handleToggleSave}
            onToggleLike={handleToggleLike}
            onAddCustomRecipe={handleSaveUserRecipe}
            onUpdateJournalPhoto={handleUpdateJournalPhoto}
            onUpdateJournalEntry={handleUpdateJournalEntry}
            onUpdateRecipe={handleUpdateRecipe}
            onRecordRecipeEdit={handleRecordRecipeEdit}
            onSaveKitchenMemory={handleSaveKitchenMemory}
          />
        ) : null}

        {activeTab === 'groceries' ? (
          <GroceriesScreen
            items={groceries}
            language={preferences.language}
            onToggleLanguage={handleToggleLanguage}
            onOpenPreferences={() => setShowPrefs(true)}
            onAddItem={handleAddSingleGrocery}
            onToggleItem={handleToggleGrocery}
            onRemoveItem={handleRemoveGrocery}
            onClearChecked={handleClearCheckedGroceries}
          />
        ) : null}
      </View>

      {toast ? (
        <View style={styles.toast} pointerEvents="none">
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      {/* Architectural Parisian Brasserie Footer Bar */}
      <SafeAreaView edges={['bottom']} style={styles.tabBarSafe}>
        <View style={styles.tabBrassRule} />
        <View style={styles.tabBar}>
          {tabs.map((tabItem) => {
            const active = activeTab === tabItem.key;
            return (
              <TouchableOpacity
                key={tabItem.key}
                style={[styles.tabItem, active && styles.tabItemActive]}
                onPress={() => {
                  if (Platform.OS !== 'web') {
                    Haptics.selectionAsync().catch(() => {});
                  }
                  setActiveTab(tabItem.key);
                }}
                activeOpacity={0.78}
              >
                <View style={styles.iconWrap}>
                  <Ionicons
                    name={active ? tabItem.iconActive : tabItem.icon}
                    size={19}
                    color={active ? COLORS.terracotta : COLORS.inkMuted}
                  />
                  {tabItem.key === 'groceries' && uncheckedGroceryCount > 0 ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {uncheckedGroceryCount > 9 ? '9+' : uncheckedGroceryCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  style={[styles.tabLabel, active && styles.tabLabelActive]}
                  numberOfLines={1}
                >
                  {tabItem.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>

      <PreferencesModal
        visible={showPrefs}
        preferences={preferences}
        learnedTaste={learnedTaste}
        savedRecipeTitles={allRecipes
          .filter((r) => savedIds.includes(r.id))
          .map((r) => r.title)}
        cookedHistory={cookedHistory}
        onSave={handleSavePreferences}
        onResetLearnedTaste={handleResetLearnedTaste}
        onResetEverything={handleResetEverything}
        onClose={() => setShowPrefs(false)}
      />

      <RecipeDetailModal
        recipe={selectedRecipe}
        preferences={preferences}
        isSaved={selectedRecipe ? savedIds.includes(selectedRecipe.id) : false}
        isLiked={selectedRecipe ? likedIds.includes(selectedRecipe.id) : false}
        isMade={
          selectedRecipe
            ? cookedHistory.some((c) => c.recipeId === selectedRecipe.id)
            : false
        }
        onClose={() => setSelectedRecipe(null)}
        onToggleSave={handleToggleSave}
        onToggleLike={handleToggleLike}
        onMarkMade={handleMarkCooked}
        onUpdateRecipe={handleUpdateRecipe}
        onRecordRecipeEdit={handleRecordRecipeEdit}
        onSaveKitchenMemory={handleSaveKitchenMemory}
        onStartCookMode={handleStartCookMode}
        onAddIngredientsToGroceries={handleAddIngredientsToGroceries}
      />

      <CookModeModal
        recipe={cookModeRecipe}
        preferences={preferences}
        language={preferences.language}
        isLiked={cookModeRecipe ? likedIds.includes(cookModeRecipe.id) : false}
        onClose={() => setCookModeRecipe(null)}
        onMarkCooked={handleMarkCooked}
        onToggleLike={handleToggleLike}
        onUpdateJournalPhoto={handleUpdateJournalPhoto}
        onSaveKitchenMemory={handleSaveKitchenMemory}
        onPatchRecipeStep={(targetRecipe, stepIndex, newInstruction) => {
          const nextSteps = targetRecipe.steps.map((s, idx) =>
            idx === stepIndex ? { ...s, instruction: newInstruction } : s
          );
          const updated: Recipe = {
            ...targetRecipe,
            steps: nextSteps,
            editedByUser: true,
          };
          handleUpdateRecipe(updated);
          setCookModeRecipe(updated);
          showToast(
            preferences.language === 'zh'
              ? '已将补救调整保存到这道食谱！'
              : 'Saved calibration fix to this recipe!'
          );
        }}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  screenArea: { flex: 1 },
  loadingWrap: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: { fontSize: 15, fontWeight: '700', color: COLORS.inkSecondary },
  tabBarSafe: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.ink,
  },
  tabBrassRule: {
    height: 1,
    backgroundColor: COLORS.roseGold,
    marginTop: 2,
  },
  tabBar: {
    flexDirection: 'row',
    paddingTop: 6,
    paddingBottom: 6,
    paddingHorizontal: 8,
    backgroundColor: COLORS.surface,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    borderTopWidth: 2,
    borderTopColor: 'transparent',
    gap: 3,
  },
  tabItemActive: {
    borderTopColor: COLORS.terracotta,
  },
  iconWrap: {
    position: 'relative',
  },
  tabLabel: {
    fontFamily: FONTS.serif,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.0,
    textTransform: 'uppercase',
    color: COLORS.inkMuted,
  },
  tabLabelActive: {
    color: COLORS.terracotta,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 2,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: COLORS.white, fontSize: 9, fontWeight: '900' },
  toast: {
    position: 'absolute',
    bottom: 88,
    left: SPACING.xl,
    right: SPACING.xl,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    paddingVertical: 11,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  toastText: { color: COLORS.white, fontSize: 13, fontWeight: '700' },
});
