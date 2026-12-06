import { LearnedTasteProfile, Recipe, TasteEvent, TasteEventKind } from '../types/recipe';

export const DEFAULT_LEARNED_TASTE: LearnedTasteProfile = {
  topicWeights: {},
  likedRecipeTitles: [],
  mutedRecipeIds: [],
  events: [],
};

export function appendTasteEvent(
  profile: LearnedTasteProfile,
  kind: TasteEventKind,
  summary: string,
  meta?: { cuisine?: string; mealType?: string; ingredients?: string[] }
): LearnedTasteProfile {
  const clean = summary.trim();
  if (!clean) return profile;
  const event: TasteEvent = {
    id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    summary: clean,
    cuisine: meta?.cuisine,
    mealType: meta?.mealType,
    ingredients: meta?.ingredients?.slice(0, 6),
    timestamp: Date.now(),
  };
  const existing = profile.events || [];
  // Keep latest 30 structured interaction events for the agentic recommender & memory consolidator
  return {
    ...profile,
    events: [event, ...existing].slice(0, 30),
  };
}

const TOPIC_KEYWORDS: Array<{ topic: string; pattern: RegExp }> = [
  {
    topic: 'Café Drinks & Matcha',
    pattern: /(\bmatcha\b|\blatte\b|\bcoffee\b|\bstarbucks\b|\bespresso\b|\bvelvet\b|\bboba\b|\btea\b|\bguava\b|\bcold foam\b|\bchai\b|\bdrink\b|拿铁|抹茶|咖啡|星巴克|番石榴|奶茶)/i,
  },
  {
    topic: 'Quick Meals (≤20m)',
    pattern: /(\bquick\b|\bfast\b|10\s*min|15\s*min|\bsimple\b|快手|15分钟|10分钟)/i,
  },
  {
    topic: 'Asian & Stir-Fry',
    pattern: /(\basian\b|\bchinese\b|stir.?fry|fried rice|\bramen\b|\bnoodles?\b|\bsoy sauce\b|\bsesame\b|\bteriyaki\b|\bkimchi\b|\btofu\b|中餐|炒饭|拉面|面条|豆腐|照烧)/i,
  },
  {
    topic: 'Italian & Pasta',
    pattern: /(\bitalian\b|\bpasta\b|\bspaghetti\b|\bparmesan\b|\bcaprese\b|\bpesto\b|\brisotto\b|意面|意大利)/i,
  },
  {
    topic: 'Healthy & High-Protein',
    pattern: /(\bsalmon\b|\bchicken\b|\bavocado\b|high.?protein|\bsalad\b|\byogurt\b|\bchickpeas?\b|三文鱼|鸡胸|牛油果|高蛋白|健康|沙拉)/i,
  },
  {
    topic: 'Cozy Comfort & Curry',
    pattern: /(\bcurry\b|\bsoup\b|\bstew\b|\bshakshuka\b|咖喱|浓汤|暖胃)/i,
  },
  {
    topic: 'Sweet & Dessert',
    pattern: /(\bpancakes?\b|\bdessert\b|\btiramisu\b|\bcake\b|\bcookie\b|\bbrownie\b|\bpudding\b|甜品|松饼|提拉米苏|蛋糕)/i,
  },
  {
    topic: 'Mexican & Tacos',
    pattern: /(\btacos?\b|\bburrito\b|\bmexican\b|\bsalsa\b|\bquesadilla\b|black beans?|墨西哥|塔可)/i,
  },
];

export function extractTopicsFromText(text: string): string[] {
  const found: string[] = [];
  for (const { topic, pattern } of TOPIC_KEYWORDS) {
    if (pattern.test(text)) found.push(topic);
  }
  return found;
}

export function extractTopicsFromRecipe(recipe: Recipe): string[] {
  const combined = `${recipe.title} ${recipe.subtitle || ''} ${recipe.cuisine} ${recipe.mealType} ${recipe.dietaryTags.join(' ')} ${recipe.ingredients.map((i) => i.name).join(' ')}`;
  const topics = new Set(extractTopicsFromText(combined));
  if (
    recipe.cuisine &&
    recipe.cuisine !== 'International' &&
    recipe.cuisine !== 'Homemade'
  ) {
    topics.add(recipe.cuisine);
  }
  if (recipe.prepMinutes + recipe.cookMinutes <= 20) {
    topics.add('Quick Meals (≤20m)');
  }
  if (recipe.mealType === 'Drink') {
    topics.add('Café Drinks & Matcha');
  }
  return Array.from(topics);
}

/**
 * Primary preference learning trigger:
 * When the user taps "Like" ("I made it and I like this recipe!"),
 * record positive topic affinities and remember the liked recipe title.
 */
export function recordLikeSignal(
  profile: LearnedTasteProfile,
  recipe: Recipe,
  isNowLiked: boolean
): LearnedTasteProfile {
  const topics = extractTopicsFromRecipe(recipe);
  const delta = isNowLiked ? 8 : -6;
  const nextWeights = { ...profile.topicWeights };

  for (const topic of topics) {
    const updated = Math.max(-25, Math.min(40, (nextWeights[topic] ?? 0) + delta));
    if (updated === 0) delete nextWeights[topic];
    else nextWeights[topic] = updated;
  }

  let likedRecipeTitles = [...profile.likedRecipeTitles];
  if (isNowLiked) {
    likedRecipeTitles = [
      recipe.title,
      ...likedRecipeTitles.filter((t) => t !== recipe.title),
    ].slice(0, 12);
  } else {
    likedRecipeTitles = likedRecipeTitles.filter((t) => t !== recipe.title);
  }

  return {
    ...profile,
    topicWeights: nextWeights,
    likedRecipeTitles,
    mutedRecipeIds: isNowLiked
      ? profile.mutedRecipeIds.filter((id) => id !== recipe.id)
      : profile.mutedRecipeIds,
  };
}

export function recordNotForMeSignal(
  profile: LearnedTasteProfile,
  recipe: Recipe
): LearnedTasteProfile {
  const topics = extractTopicsFromRecipe(recipe);
  const nextWeights = { ...profile.topicWeights };
  for (const topic of topics) {
    const updated = Math.max(-25, (nextWeights[topic] ?? 0) - 5);
    if (updated === 0) delete nextWeights[topic];
    else nextWeights[topic] = updated;
  }
  const mutedRecipeIds = profile.mutedRecipeIds.includes(recipe.id)
    ? profile.mutedRecipeIds
    : [recipe.id, ...profile.mutedRecipeIds].slice(0, 50);

  return {
    ...profile,
    topicWeights: nextWeights,
    mutedRecipeIds,
  };
}

export function adjustTopicWeightManually(
  profile: LearnedTasteProfile,
  topic: string,
  delta: number
): LearnedTasteProfile {
  const nextWeights = { ...profile.topicWeights };
  const updated = Math.max(-25, Math.min(40, (nextWeights[topic] ?? 0) + delta));
  if (updated === 0) delete nextWeights[topic];
  else nextWeights[topic] = updated;
  return { ...profile, topicWeights: nextWeights };
}

export function getSortedLearnedTopics(
  profile: LearnedTasteProfile
): Array<{ topic: string; weight: number; pct: number }> {
  return Object.entries(profile.topicWeights)
    .filter(([, w]) => w !== 0)
    .sort((a, b) => b[1] - a[1])
    .map(([topic, weight]) => ({
      topic,
      weight,
      pct: Math.max(8, Math.min(100, Math.round(((weight + 12) / 48) * 100))),
    }));
}
