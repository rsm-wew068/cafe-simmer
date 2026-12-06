import {
  DietaryTag,
  Difficulty,
  IngredientItem,
  LearnedTasteProfile,
  MealType,
  Recipe,
  RecipeStep,
  UserPreferences,
} from '../types/recipe';
import {
  categorizeIngredient,
  detectBeginnerTip,
  detectTimerFromText,
  parseIsoDurationMinutes,
} from '../data/cookingGlossary';

const MEALDB_BASE = 'https://www.themealdb.com/api/json/v1/1';

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

interface MealDbRaw {
  idMeal: string;
  strMeal: string;
  strCategory?: string;
  strArea?: string;
  strInstructions?: string;
  strMealThumb?: string;
  strYoutube?: string;
  strSource?: string;
  [key: string]: string | null | undefined;
}

const CUISINE_EMOJI: Record<string, string> = {
  Italian: '🍝',
  Mexican: '🌮',
  Japanese: '🍣',
  Chinese: '🥢',
  Asian: '🍜',
  Thai: '🍜',
  Indian: '🍛',
  American: '🍔',
  French: '🥐',
  Mediterranean: '🫒',
  Café: '🍵',
};

function inferDietaryTags(
  category: string | undefined,
  ingredients: IngredientItem[]
): DietaryTag[] {
  const tags: DietaryTag[] = [];
  const lowerCat = (category || '').toLowerCase();
  const ingJoined = ingredients.map((i) => i.name.toLowerCase()).join(' ');
  const hasMeat = /(chicken|beef|pork|lamb|turkey|bacon|sausage|ham|fish|salmon|shrimp|prawn|tuna|anchovy|meat|duck)/.test(
    ingJoined
  );
  const hasDairyOrEgg = /(milk|butter|cheese|cream|yogurt|egg|parmesan|mozzarella|cheddar|mascarpone|honey)/.test(
    ingJoined
  );
  const hasGluten = /(flour|pasta|spaghetti|noodle|bread|tortilla|soy sauce|panko|ramen)/.test(
    ingJoined
  );
  const hasNuts = /(peanut|almond|walnut|cashew|pecan|pistachio|hazelnut)/.test(ingJoined);

  if (lowerCat === 'vegan' || (!hasMeat && !hasDairyOrEgg)) {
    tags.push('Vegan', 'Vegetarian', 'Dairy-Free');
  } else if (lowerCat === 'vegetarian' || !hasMeat) {
    tags.push('Vegetarian');
  }
  if (!hasDairyOrEgg && !tags.includes('Dairy-Free')) tags.push('Dairy-Free');
  if (!hasGluten) tags.push('Gluten-Free');
  if (!hasNuts) tags.push('Nut-Free');
  if (/(chicken|salmon|tuna|beef|tofu|egg|shrimp|chickpea|greek yogurt)/.test(ingJoined)) {
    tags.push('High-Protein');
  }
  return tags;
}

function splitInstructionsToSteps(rawInstructions: string): RecipeStep[] {
  const cleaned = rawInstructions.replace(/\r\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
  let parts = cleaned
    .split(/\n+/)
    .map((line) => line.replace(/^(?:step\s*\d+[:.)\-]?\s*|\d+[:.)]\s*)/i, '').trim())
    .filter((line) => line.length > 8);

  if (parts.length <= 2 && cleaned.length > 220) {
    const sentences = cleaned
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 10);
    parts = [];
    for (let i = 0; i < sentences.length; i += 2) {
      parts.push(sentences.slice(i, i + 2).join(' '));
    }
  }
  if (parts.length === 0) parts = ['Combine ingredients and prepare until ready.'];

  return parts.map((instruction) => {
    const timer = detectTimerFromText(instruction);
    const tip = detectBeginnerTip(instruction);
    return {
      instruction,
      timerSeconds: timer?.timerSeconds,
      timerLabel: timer?.timerLabel,
      beginnerTip: tip,
    };
  });
}

function mealDbToRecipe(meal: MealDbRaw): Recipe {
  const ingredients: IngredientItem[] = [];
  for (let i = 1; i <= 20; i++) {
    const name = meal[`strIngredient${i}`]?.trim();
    const measure = meal[`strMeasure${i}`]?.trim();
    if (name) {
      ingredients.push({
        name,
        amount: measure || 'to taste',
        category: categorizeIngredient(name),
      });
    }
  }
  const steps = splitInstructionsToSteps(meal.strInstructions || '');
  const cuisine = meal.strArea || 'International';
  const dietaryTags = inferDietaryTags(meal.strCategory, ingredients);
  const difficulty: Difficulty =
    ingredients.length <= 8 && steps.length <= 6
      ? 'Beginner'
      : ingredients.length > 13
      ? 'Intermediate'
      : 'Easy';

  return {
    id: `themealdb-${meal.idMeal}`,
    title: meal.strMeal,
    subtitle: `${meal.strArea || 'World'} ${meal.strCategory || 'Recipe'}`,
    cuisine,
    mealType:
      meal.strCategory?.toLowerCase().includes('breakfast')
        ? 'Breakfast'
        : meal.strCategory?.toLowerCase().includes('dessert')
        ? 'Dessert'
        : 'Dinner',
    difficulty,
    prepMinutes: Math.min(20, Math.max(5, Math.round(ingredients.length * 1.2))),
    cookMinutes: Math.min(45, Math.max(12, steps.length * 4)),
    servings: 2,
    imageUrl: meal.strMealThumb || undefined,
    emoji: CUISINE_EMOJI[cuisine] || '🍽️',
    dietaryTags,
    ingredients,
    steps,
    source: 'themealdb',
    sourceName: 'TheMealDB',
    sourceUrl: meal.strSource || undefined,
    youtubeUrl: meal.strYoutube || undefined,
  };
}

/**
 * Extracts structured Schema.org JSON-LD Recipe metadata from any recipe webpage URL.
 */
export async function importRecipeFromUrl(url: string): Promise<Recipe> {
  const normalizedUrl = url.trim().startsWith('http')
    ? url.trim()
    : `https://${url.trim()}`;

  const res = await fetchWithTimeout(
    normalizedUrl,
    {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      },
    },
    6000
  );

  if (!res.ok) throw new Error(`Could not fetch URL (status ${res.status})`);
  const html = await res.text();
  const ldMatches = [
    ...html.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    ),
  ];

  const findRecipeNode = (node: unknown): Record<string, unknown> | null => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findRecipeNode(item);
        if (found) return found;
      }
      return null;
    }
    const obj = node as Record<string, unknown>;
    const typeVal = obj['@type'];
    if (typeVal === 'Recipe' || (Array.isArray(typeVal) && typeVal.includes('Recipe'))) {
      return obj;
    }
    if (obj['@graph']) return findRecipeNode(obj['@graph']);
    return null;
  };

  let recipeObj: Record<string, unknown> | null = null;
  for (const match of ldMatches) {
    try {
      const found = findRecipeNode(JSON.parse(match[1].trim()));
      if (found) {
        recipeObj = found;
        break;
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }

  if (!recipeObj) {
    throw new Error('No structured recipe data found on that page.');
  }

  const title = String(recipeObj.name || 'Imported Web Recipe').trim();
  const description =
    typeof recipeObj.description === 'string'
      ? recipeObj.description.slice(0, 120)
      : 'Imported from the web';

  let imageUrl: string | undefined;
  const img = recipeObj.image;
  if (typeof img === 'string') imageUrl = img;
  else if (Array.isArray(img)) {
    const first = img[0];
    imageUrl =
      typeof first === 'string'
        ? first
        : typeof first === 'object' && first && 'url' in first
        ? String((first as { url: string }).url)
        : undefined;
  } else if (img && typeof img === 'object' && 'url' in img) {
    imageUrl = String((img as { url: string }).url);
  }

  const rawIngredients = Array.isArray(recipeObj.recipeIngredient)
    ? recipeObj.recipeIngredient
    : [];
  const ingredients: IngredientItem[] = rawIngredients
    .map((line) => String(line).trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(
        /^([\d/.\s¼½¾⅓⅔⅛-]+(?:cups?|tbsp|tsp|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|cloves?|cans?|slices?|pinch|pieces?|medium|large|small)?)\s+(.+)$/i
      );
      if (m) {
        return {
          amount: m[1].trim(),
          name: m[2].trim(),
          category: categorizeIngredient(m[2].trim()),
        };
      }
      return { amount: '', name: line, category: categorizeIngredient(line) };
    });

  const rawSteps: string[] = [];
  const extractSteps = (inst: unknown) => {
    if (!inst) return;
    if (typeof inst === 'string') {
      rawSteps.push(...inst.split(/\n+/).map((s) => s.trim()).filter(Boolean));
    } else if (Array.isArray(inst)) {
      inst.forEach(extractSteps);
    } else if (typeof inst === 'object') {
      const obj = inst as Record<string, unknown>;
      if (typeof obj.text === 'string') rawSteps.push(obj.text.trim());
      else if (obj.itemListElement) extractSteps(obj.itemListElement);
    }
  };
  extractSteps(recipeObj.recipeInstructions);

  const steps: RecipeStep[] = (
    rawSteps.length > 0 ? rawSteps : ['Follow the recipe directions on the source page.']
  ).map((instruction) => {
    const cleanText = instruction.replace(/<[^>]+>/g, '').trim();
    const timer = detectTimerFromText(cleanText);
    const tip = detectBeginnerTip(cleanText);
    return {
      instruction: cleanText,
      timerSeconds: timer?.timerSeconds,
      timerLabel: timer?.timerLabel,
      beginnerTip: tip,
    };
  });

  let hostname = 'Web';
  try {
    hostname = new URL(normalizedUrl).hostname.replace(/^www\./, '');
  } catch {
    // ignore
  }

  return {
    id: `web-import-${Date.now()}`,
    title,
    subtitle: description,
    cuisine: typeof recipeObj.recipeCuisine === 'string' ? recipeObj.recipeCuisine : 'International',
    mealType: /(latte|matcha|tea|coffee|smoothie|drink)/i.test(title) ? 'Drink' : ('Dinner' as MealType),
    difficulty: ingredients.length <= 9 ? 'Beginner' : 'Easy',
    prepMinutes: parseIsoDurationMinutes(String(recipeObj.prepTime || '')) ?? 10,
    cookMinutes: parseIsoDurationMinutes(String(recipeObj.cookTime || '')) ?? 15,
    servings: parseInt(String(recipeObj.recipeYield || '2'), 10) || 2,
    imageUrl,
    emoji: /(matcha|latte|coffee|tea)/i.test(title) ? '🧋' : '🌐',
    dietaryTags: inferDietaryTags(undefined, ingredients),
    ingredients,
    steps,
    source: 'web-import',
    sourceName: hostname,
    sourceUrl: normalizedUrl,
    createdAt: Date.now(),
  };
}

/**
 * Fallback non-LLM online recipe fetcher for For You tab when Gemini is not connected yet.
 */
export async function fetchFreshWebRecommendations(
  prefs: UserPreferences,
  learnedTaste: LearnedTasteProfile
): Promise<Recipe[]> {
  const topTopic = Object.entries(learnedTaste.topicWeights)
    .filter(([, w]) => w > 0)
    .sort((a, b) => b[1] - a[1])[0]?.[0];

  const topicToQuery: Record<string, string> = {
    'Italian & Pasta': 'pasta',
    Italian: 'pasta',
    'Asian & Stir-Fry': 'noodles',
    Asian: 'teriyaki',
    'Healthy & High-Protein': 'salmon',
    'Cozy Comfort & Curry': 'curry',
    'Mexican & Tacos': 'taco',
    'Sweet & Dessert': 'pancake',
  };

  const query =
    (topTopic && topicToQuery[topTopic]) ||
    prefs.favoriteCuisines[0] ||
    ['chicken', 'pasta', 'salmon', 'curry', 'soup'][Math.floor(Math.random() * 5)];

  const combined: Recipe[] = [];
  try {
    const res = await fetchWithTimeout(
      `${MEALDB_BASE}/search.php?s=${encodeURIComponent(query)}`
    );
    if (res.ok) {
      const data = (await res.json()) as { meals: MealDbRaw[] | null };
      if (data.meals) {
        combined.push(...data.meals.slice(0, 4).map(mealDbToRecipe));
      }
    }
  } catch {
    // ignore
  }

  if (combined.length < 3) {
    const randoms = await Promise.all(
      [1, 2, 3].map(async () => {
        try {
          const r = await fetchWithTimeout(`${MEALDB_BASE}/random.php`);
          if (!r.ok) return null;
          const d = (await r.json()) as { meals: MealDbRaw[] | null };
          return d.meals?.[0] ? mealDbToRecipe(d.meals[0]) : null;
        } catch {
          return null;
        }
      })
    );
    for (const item of randoms) {
      if (item && !combined.some((x) => x.id === item.id)) combined.push(item);
    }
  }

  return combined.slice(0, 5);
}
