import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ChatMessage,
  CookedEntry,
  GroceryItem,
  LearnedTasteProfile,
  Recipe,
  UserPreferences,
} from '../types/recipe';

const KEYS = {
  PREFS: 'simmer_prefs_v3',
  LEARNED_TASTE: 'simmer_learned_taste_v3',
  SAVED_IDS: 'simmer_saved_ids_v3',
  LIKED_IDS: 'simmer_liked_ids_v3',
  USER_RECIPES: 'simmer_user_recipes_v3',
  AI_RECS: 'simmer_ai_recs_v1',
  GROCERIES: 'simmer_groceries_v1',
  COOKED: 'simmer_cooked_v1',
  CHAT_HISTORY: 'simmer_chat_history_v1',
};

import { Platform } from 'react-native';

export const PRODUCTION_BACKEND_URL = 'https://cafe-simmer.vercel.app';

function getDefaultBackendUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:3001';
    }
    // Deployed HTTPS site (e.g. Vercel): use same-origin /api/* serverless functions!
    return window.location.origin;
  }
  // Standalone native iOS/Android app: talk to live Vercel backend 24/7 even when Mac is closed!
  return PRODUCTION_BACKEND_URL;
}

export const DEFAULT_BACKEND_URL = getDefaultBackendUrl();

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: 'en',
  tasteNotes: '',
  skillLevel: 'Total Beginner',
  dietary: [],
  favoriteCuisines: [],
  maxCookMinutes: 30,
  avoidIngredients: [],
  geminiApiKey: '',
  geminiModel: 'gemini-4-hydrogen',
  spendingLimitUsd: 1,
  estimatedSpendUsd: 0,
  backendUrl: DEFAULT_BACKEND_URL,
};

export const EMPTY_LEARNED_TASTE: LearnedTasteProfile = {
  topicWeights: {},
  likedRecipeTitles: [],
  mutedRecipeIds: [],
  events: [],
};

export interface PersistedAppState {
  preferences: UserPreferences;
  learnedTaste: LearnedTasteProfile;
  savedIds: string[];
  likedIds: string[];
  userRecipes: Recipe[];
  aiRecommendations: Recipe[];
  groceries: GroceryItem[];
  cookedHistory: CookedEntry[];
  chatHistory: ChatMessage[];
}

export async function loadAppState(): Promise<PersistedAppState> {
  try {
    const entries = await AsyncStorage.multiGet([
      KEYS.PREFS,
      KEYS.LEARNED_TASTE,
      KEYS.SAVED_IDS,
      KEYS.LIKED_IDS,
      KEYS.USER_RECIPES,
      KEYS.AI_RECS,
      KEYS.GROCERIES,
      KEYS.COOKED,
      KEYS.CHAT_HISTORY,
    ]);

    const map = Object.fromEntries(entries);
    const prefsRaw = map[KEYS.PREFS];
    const tasteRaw = map[KEYS.LEARNED_TASTE];
    const savedIdsRaw = map[KEYS.SAVED_IDS];
    const likedIdsRaw = map[KEYS.LIKED_IDS];
    const recipesRaw = map[KEYS.USER_RECIPES];
    const aiRecsRaw = map[KEYS.AI_RECS];
    const grocRaw = map[KEYS.GROCERIES];
    const cookedRaw = map[KEYS.COOKED];
    const chatRaw = map[KEYS.CHAT_HISTORY];

    const parsedPrefs = prefsRaw
      ? { ...DEFAULT_PREFERENCES, ...JSON.parse(prefsRaw) }
      : DEFAULT_PREFERENCES;
    const isLocalDevWeb =
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1');
    if (
      !parsedPrefs.backendUrl ||
      (!isLocalDevWeb && /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.)/i.test(parsedPrefs.backendUrl))
    ) {
      parsedPrefs.backendUrl = DEFAULT_BACKEND_URL;
    }

    if (!parsedPrefs.geminiModel || !String(parsedPrefs.geminiModel).trim()) {
      parsedPrefs.geminiModel = DEFAULT_PREFERENCES.geminiModel;
    }
    if (typeof parsedPrefs.spendingLimitUsd !== 'number' || Number.isNaN(parsedPrefs.spendingLimitUsd)) {
      parsedPrefs.spendingLimitUsd = 1;
    }
    if (typeof parsedPrefs.estimatedSpendUsd !== 'number' || Number.isNaN(parsedPrefs.estimatedSpendUsd)) {
      parsedPrefs.estimatedSpendUsd = 0;
    }

    return {
      preferences: parsedPrefs,
      learnedTaste: tasteRaw
        ? { ...EMPTY_LEARNED_TASTE, ...JSON.parse(tasteRaw) }
        : EMPTY_LEARNED_TASTE,
      savedIds: savedIdsRaw ? JSON.parse(savedIdsRaw) : [],
      likedIds: likedIdsRaw ? JSON.parse(likedIdsRaw) : [],
      userRecipes: recipesRaw ? JSON.parse(recipesRaw) : [],
      aiRecommendations: aiRecsRaw ? JSON.parse(aiRecsRaw) : [],
      groceries: grocRaw ? JSON.parse(grocRaw) : [],
      cookedHistory: cookedRaw ? JSON.parse(cookedRaw) : [],
      chatHistory: chatRaw ? JSON.parse(chatRaw) : [],
    };
  } catch {
    return {
      preferences: DEFAULT_PREFERENCES,
      learnedTaste: EMPTY_LEARNED_TASTE,
      savedIds: [],
      likedIds: [],
      userRecipes: [],
      aiRecommendations: [],
      groceries: [],
      cookedHistory: [],
      chatHistory: [],
    };
  }
}

export async function savePreferences(prefs: UserPreferences) {
  await AsyncStorage.setItem(KEYS.PREFS, JSON.stringify(prefs));
}

export async function saveLearnedTaste(profile: LearnedTasteProfile) {
  await AsyncStorage.setItem(KEYS.LEARNED_TASTE, JSON.stringify(profile));
}

export async function saveSavedIds(ids: string[]) {
  await AsyncStorage.setItem(KEYS.SAVED_IDS, JSON.stringify(ids));
}

export async function saveLikedIds(ids: string[]) {
  await AsyncStorage.setItem(KEYS.LIKED_IDS, JSON.stringify(ids));
}

export async function saveUserRecipes(recipes: Recipe[]) {
  await AsyncStorage.setItem(KEYS.USER_RECIPES, JSON.stringify(recipes));
}

export async function saveGroceries(items: GroceryItem[]) {
  await AsyncStorage.setItem(KEYS.GROCERIES, JSON.stringify(items));
}

export async function saveCookedHistory(history: CookedEntry[]) {
  await AsyncStorage.setItem(KEYS.COOKED, JSON.stringify(history));
}

export async function saveChatHistory(messages: ChatMessage[]) {
  await AsyncStorage.setItem(KEYS.CHAT_HISTORY, JSON.stringify(messages.slice(-40)));
}

export async function saveAiRecommendations(recipes: Recipe[]) {
  await AsyncStorage.setItem(KEYS.AI_RECS, JSON.stringify(recipes.slice(0, 15)));
}

/**
 * Completely wipes all conversations, AI taste memory, event logs, likes,
 * saves, recommendations, custom recipes, cooked history, and groceries,
 * while keeping the user's Gemini API key, model, backend URL, and language.
 */
export async function clearAllAppData(currentPrefs: UserPreferences): Promise<UserPreferences> {
  const cleanPrefs: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    language: currentPrefs.language,
    geminiApiKey: currentPrefs.geminiApiKey,
    geminiModel: currentPrefs.geminiModel,
    spendingLimitUsd: currentPrefs.spendingLimitUsd ?? 1,
    estimatedSpendUsd: currentPrefs.estimatedSpendUsd ?? 0,
    backendUrl: currentPrefs.backendUrl,
    tasteNotes: '',
    avoidIngredients: [],
  };
  await AsyncStorage.multiRemove([
    KEYS.LEARNED_TASTE,
    KEYS.SAVED_IDS,
    KEYS.LIKED_IDS,
    KEYS.USER_RECIPES,
    KEYS.AI_RECS,
    KEYS.GROCERIES,
    KEYS.COOKED,
    KEYS.CHAT_HISTORY,
  ]);
  await savePreferences(cleanPrefs);
  return cleanPrefs;
}
