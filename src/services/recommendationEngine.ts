import {
  LearnedTasteProfile,
  Recipe,
  RecipeRecommendationReason,
  UserPreferences,
} from '../types/recipe';
import {
  DEFAULT_LEARNED_TASTE,
  extractTopicsFromRecipe,
} from './tasteLearningEngine';

/**
 * Honest recommendation ranker — zero fabricated percentage match badges.
 * Ranks new recipes using ONLY:
 * 1. Topics learned from recipes the user actually Liked ("I made it & liked it")
 * 2. Explicit user preferences (dietary, cuisines, avoided ingredients, time)
 * Returns a plain-English/Chinese `reason` ONLY when genuinely earned.
 */
export function evaluateRecommendation(
  recipe: Recipe,
  prefs: UserPreferences,
  learnedTaste: LearnedTasteProfile = DEFAULT_LEARNED_TASTE
): RecipeRecommendationReason {
  const isZh = prefs.language === 'zh';
  let rankScore = 0;
  let reason: string | undefined;

  if (learnedTaste.mutedRecipeIds.includes(recipe.id)) {
    rankScore -= 100;
  }

  // Avoided ingredients
  const avoidList = prefs.avoidIngredients.map((s) => s.trim().toLowerCase()).filter(Boolean);
  let hasAvoidedIngredient = false;
  for (const avoid of avoidList) {
    const found =
      recipe.title.toLowerCase().includes(avoid) ||
      recipe.ingredients.some((i) => i.name.toLowerCase().includes(avoid));
    if (found) {
      hasAvoidedIngredient = true;
      rankScore -= 80;
      break;
    }
  }

  // Learned affinity from Liked recipes
  const topics = extractTopicsFromRecipe(recipe);
  let topMatchedTopic: { topic: string; weight: number } | null = null;
  for (const topic of topics) {
    const w = learnedTaste.topicWeights[topic] ?? 0;
    rankScore += w;
    if (w > 0 && (!topMatchedTopic || w > topMatchedTopic.weight)) {
      topMatchedTopic = { topic, weight: w };
    }
  }

  if (topMatchedTopic && topMatchedTopic.weight >= 4) {
    reason = isZh
      ? `因为你喜欢 · ${topMatchedTopic.topic}`
      : `Based on your ❤️ Likes: ${topMatchedTopic.topic}`;
  }

  // Explicit dietary alignment
  if (prefs.dietary.length > 0) {
    const matchedDiet = prefs.dietary.filter((d) => recipe.dietaryTags.includes(d));
    if (matchedDiet.length === prefs.dietary.length) {
      rankScore += 12;
      if (!reason) {
        reason = isZh ? `符合饮食：${matchedDiet[0]}` : `Fits ${matchedDiet[0]}`;
      }
    } else if (
      (prefs.dietary.includes('Vegetarian') || prefs.dietary.includes('Vegan')) &&
      recipe.ingredients.some((i) =>
        /(chicken|beef|pork|bacon|lamb|steak|fish|salmon|shrimp|tuna)/i.test(i.name)
      )
    ) {
      rankScore -= 60;
    }
  }

  // Explicit favorite cuisines
  if (
    prefs.favoriteCuisines.some(
      (c) => c.toLowerCase() === recipe.cuisine.toLowerCase()
    )
  ) {
    rankScore += 10;
    if (!reason) {
      reason = isZh ? `你偏好的菜系：${recipe.cuisine}` : `Your favorite: ${recipe.cuisine}`;
    }
  }

  // Time fit
  const totalTime = recipe.prepMinutes + recipe.cookMinutes;
  if (totalTime <= prefs.maxCookMinutes) {
    rankScore += 4;
  }

  return { rankScore, reason, hasAvoidedIngredient };
}

export function getRecommendedNewRecipes(
  allRecipes: Recipe[],
  likedIds: string[],
  prefs: UserPreferences,
  learnedTaste: LearnedTasteProfile = DEFAULT_LEARNED_TASTE
): Array<{ recipe: Recipe; rec: RecipeRecommendationReason }> {
  return allRecipes
    .filter(
      (r) =>
        !likedIds.includes(r.id) &&
        !learnedTaste.mutedRecipeIds.includes(r.id)
    )
    .map((recipe) => ({
      recipe,
      rec: evaluateRecommendation(recipe, prefs, learnedTaste),
    }))
    .filter((x) => !x.rec.hasAvoidedIngredient)
    .sort((a, b) => b.rec.rankScore - a.rec.rankScore);
}
