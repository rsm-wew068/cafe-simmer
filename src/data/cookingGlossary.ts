import { IngredientCategory } from '../types/recipe';

export interface TechniqueTip {
  term: string;
  title: string;
  explanation: string;
}

export const COOKING_TECHNIQUES: TechniqueTip[] = [
  {
    term: 'simmer',
    title: 'What is a simmer?',
    explanation:
      'Lower the heat until you see gentle, tiny bubbles rising around the edges—not a violent rolling boil. Simmering blends flavors without toughening ingredients.',
  },
  {
    term: 'sauté',
    title: 'How to sauté properly',
    explanation:
      'Heat the pan first, then add oil until it shimmers. Cook food quickly over medium-high heat while tossing or stirring so it browns instead of steaming.',
  },
  {
    term: 'saute',
    title: 'How to sauté properly',
    explanation:
      'Heat the pan first, then add oil until it shimmers. Cook food quickly over medium-high heat while tossing or stirring so it browns instead of steaming.',
  },
  {
    term: 'al dente',
    title: 'Cooking pasta al dente',
    explanation:
      'Taste a piece of pasta 1–2 minutes before the package time. It should be tender on the outside with a tiny firm bite at the center—not mushy.',
  },
  {
    term: 'sear',
    title: 'Getting a great sear',
    explanation:
      'Pat meat or tofu dry with a paper towel first! Let it sit undisturbed in a hot oiled pan for 2–3 minutes so a golden-brown crust forms.',
  },
  {
    term: 'mince',
    title: 'Quick tip for mincing',
    explanation:
      'Finely chop into tiny pieces (smaller than a dice). For garlic, smash the clove flat with the side of your knife first so the skin slips right off.',
  },
  {
    term: 'dice',
    title: 'Even dicing = even cooking',
    explanation:
      'Cut ingredients into roughly equal-sized cubes so everything finishes cooking at the same time.',
  },
  {
    term: 'deglaze',
    title: 'Deglazing the pan',
    explanation:
      'Pour a splash of broth, water, or vinegar into a hot pan and scrape up the flavorful browned bits stuck to the bottom with a wooden spoon.',
  },
  {
    term: 'whisk',
    title: 'Whisking smoothly',
    explanation:
      'Beat briskly in a circular or figure-eight motion to blend liquids evenly and add a little air—great for eggs, sauces, and dressings.',
  },
  {
    term: 'fold',
    title: 'Gentle folding',
    explanation:
      'Use a spatula to scoop from the bottom and turn ingredients over gently instead of stirring fast, keeping delicate foods fluffy.',
  },
  {
    term: 'preheat',
    title: 'Why preheating matters',
    explanation:
      'Giving your oven or skillet 2–5 minutes to warm up prevents sticking and ensures food cooks in the expected time.',
  },
  {
    term: 'pasta water',
    title: 'Liquid gold: pasta water',
    explanation:
      'Scoop out a mug of starchy pasta water before draining. Adding a splash to your sauce makes it glossy and helps it cling to every noodle.',
  },
  {
    term: 'scramble',
    title: 'Soft, creamy scrambled eggs',
    explanation:
      'Use medium-low heat and pull the pan off the burner right before the eggs look 100% set—residual heat finishes them silky, never rubbery.',
  },
  {
    term: 'toast',
    title: 'Toasting spices or nuts',
    explanation:
      'Warm dry spices or nuts in a pan for 30–60 seconds until fragrant. Watch closely—they go from golden to burnt fast!',
  },
  {
    term: 'caramelize',
    title: 'Caramelizing onions',
    explanation:
      'Cook sliced onions over medium-low heat with a pinch of salt and patience. Don’t rush with high heat or they’ll scorch before turning sweet.',
  },
  {
    term: 'marinade',
    title: 'Marinating smart',
    explanation:
      'Even 15 minutes of marinating adds tons of flavor. Pat excess wet marinade off before searing so the surface browns cleanly.',
  },
];

export function detectBeginnerTip(instruction: string): string | undefined {
  const lower = instruction.toLowerCase();
  for (const tech of COOKING_TECHNIQUES) {
    if (lower.includes(tech.term)) {
      return `${tech.title}: ${tech.explanation}`;
    }
  }
  return undefined;
}

export function detectTimerFromText(
  instruction: string
): { timerSeconds: number; timerLabel: string } | undefined {
  // Match ranges like "8-10 minutes", "15 mins", "2 hours", "30 seconds"
  const hourMatch = instruction.match(/(\d+(?:\.\d+)?)\s*(?:to|-|–)?\s*(\d+(?:\.\d+)?)?\s*(?:hours?|hrs?)\b/i);
  if (hourMatch) {
    const val = parseFloat(hourMatch[1]);
    if (val > 0 && val <= 6) {
      const secs = Math.round(val * 3600);
      return { timerSeconds: secs, timerLabel: `${val} hr timer` };
    }
  }

  const minMatch = instruction.match(/(\d+)\s*(?:to|-|–)?\s*(\d+)?\s*(?:minutes?|mins?)\b/i);
  if (minMatch) {
    const val = parseInt(minMatch[1], 10);
    if (val > 0 && val <= 180) {
      return { timerSeconds: val * 60, timerLabel: `${val} min timer` };
    }
  }

  const secMatch = instruction.match(/(\d+)\s*(?:to|-|–)?\s*(\d+)?\s*(?:seconds?|secs?)\b/i);
  if (secMatch) {
    const val = parseInt(secMatch[1], 10);
    if (val >= 15 && val <= 180) {
      return { timerSeconds: val, timerLabel: `${val} sec timer` };
    }
  }

  return undefined;
}

export function categorizeIngredient(name: string): IngredientCategory {
  const lower = name.toLowerCase();
  if (
    /(chicken|beef|pork|salmon|shrimp|tuna|tofu|turkey|bacon|sausage|steak|lamb|fish|ham|tempeh|chickpea|lentil|black bean)/.test(
      lower
    )
  ) {
    return 'Protein';
  }
  if (
    /(egg|milk|butter|cheese|parmesan|cheddar|mozzarella|yogurt|cream|feta|ricotta|sour cream)/.test(
      lower
    )
  ) {
    return 'Dairy & Eggs';
  }
  if (
    /(tomato|onion|garlic|spinach|broccoli|carrot|pepper|avocado|lemon|lime|cilantro|basil|parsley|scallion|green onion|mushroom|zucchini|potato|lettuce|cucumber|ginger|cabbage|corn|pea|berry|banana|apple|jalapeno|kale|celery)/.test(
      lower
    )
  ) {
    return 'Produce';
  }
  if (
    /(salt|pepper|paprika|cumin|oregano|thyme|chili|soy sauce|vinegar|sesame oil|olive oil|honey|maple|mustard|sriracha|mayo|ketchup|curry|cinnamon|garam|fish sauce|oyster sauce|sauce|spice|herb|red pepper flake)/.test(
      lower
    )
  ) {
    return 'Spices & Sauces';
  }
  if (
    /(pasta|spaghetti|noodle|rice|bread|tortilla|flour|oat|quinoa|broth|stock|coconut milk|bean|sugar|oil|panko|breadcrumb|peanut butter|almond|walnut|ramen)/.test(
      lower
    )
  ) {
    return 'Pantry';
  }
  return 'Other';
}

export function parseIsoDurationMinutes(iso?: string): number | undefined {
  if (!iso || typeof iso !== 'string') return undefined;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!match) return undefined;
  const hours = match[1] ? parseInt(match[1], 10) : 0;
  const mins = match[2] ? parseInt(match[2], 10) : 0;
  const total = hours * 60 + mins;
  return total > 0 ? total : undefined;
}
