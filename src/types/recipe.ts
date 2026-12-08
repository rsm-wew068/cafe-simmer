export type Language = 'en' | 'zh';

export type Difficulty = 'Beginner' | 'Easy' | 'Intermediate';

export type MealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack' | 'Dessert' | 'Drink';

export type DietaryTag =
  | 'Vegetarian'
  | 'Vegan'
  | 'Gluten-Free'
  | 'Dairy-Free'
  | 'High-Protein'
  | 'Low-Carb'
  | 'Nut-Free'
  | 'One-Pan';

export type IngredientCategory =
  | 'Produce'
  | 'Protein'
  | 'Dairy & Eggs'
  | 'Pantry'
  | 'Spices & Sauces'
  | 'Other';

export interface IngredientItem {
  name: string;
  amount: string;
  category?: IngredientCategory;
}

export interface RecipeStep {
  instruction: string;
  timerSeconds?: number;
  timerLabel?: string;
  beginnerTip?: string;
}

export interface Recipe {
  id: string;
  title: string;
  subtitle?: string;
  recommendationReason?: string;
  cuisine: string;
  mealType: MealType;
  difficulty: Difficulty;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  imageUrl?: string;
  emoji: string;
  accentColor?: string;
  dietaryTags: DietaryTag[];
  ingredients: IngredientItem[];
  steps: RecipeStep[];
  source: 'curated' | 'themealdb' | 'web-import' | 'ai-web' | 'web-chat' | 'custom';
  sourceUrl?: string;
  sourceName?: string;
  youtubeUrl?: string;
  createdAt?: number;
  editedByUser?: boolean;
  verification?: {
    verdict: 'pass' | 'revised' | 'warning';
    note?: string;
    chemistryProb?: number;
    equipmentProb?: number;
  };
}

export interface CookCoachMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
  status?: 'needs_more_time' | 'adjust_now' | 'looks_ready';
  suggestedTimer?: { seconds: number; label: string };
  recipeStepPatch?: string;
  timestamp: number;
}

export type SkillLevel = 'Total Beginner' | 'Learning Basics' | 'Comfortable';

/**
 * Learned taste profile driven by Liked recipes ("I made it & liked it")
 * plus optional manual tuning (like Instagram's Suggested Content controls).
 */
export type TasteEventKind =
  | 'chat_ask'
  | 'recipe_edit'
  | 'recipe_save'
  | 'recipe_like'
  | 'recipe_dismiss';

export interface TasteEvent {
  id: string;
  kind: TasteEventKind;
  summary: string;
  cuisine?: string;
  mealType?: string;
  ingredients?: string[];
  timestamp: number;
}

export interface LearnedTasteProfile {
  topicWeights: Record<string, number>;
  likedRecipeTitles: string[];
  mutedRecipeIds: string[];
  events?: TasteEvent[];
}

export interface UserPreferences {
  language: Language;
  tasteNotes?: string; // Free-form natural taste description (not rigid!)
  dietary: DietaryTag[];
  favoriteCuisines: string[];
  skillLevel: SkillLevel;
  maxCookMinutes: number;
  avoidIngredients: string[];
  openaiApiKey?: string;
  openaiModel?: string;
  spendingLimitUsd?: number;
  estimatedSpendUsd?: number;
  backendUrl?: string;
}

export interface GroceryItem {
  id: string;
  name: string;
  amount?: string;
  category: IngredientCategory;
  checked: boolean;
  fromRecipeTitle?: string;
}

export interface CookedEntry {
  recipeId: string;
  recipeTitle: string;
  emoji: string;
  cookedAt: number;
  photoUri?: string;
  outcome?: 'succeeded' | 'failed';
  note?: string;
  agentFeedback?: string;
}

export interface RecipeRecommendationReason {
  rankScore: number;
  reason?: string; // Only populated when genuinely learned from user Likes or preferences!
  hasAvoidedIngredient: boolean;
}

export interface WebSearchHit {
  title: string;
  url: string;
  snippet: string;
  domain: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  recipes?: Recipe[];
  webHits?: WebSearchHit[];
  suggestions?: string[];
}

export type TabKey = 'chat' | 'foryou' | 'cookbook' | 'groceries';
