import { IngredientCategory, IngredientItem } from '../types/recipe';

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

export interface DetectedTimer {
  timerSeconds: number;
  timerLabel: string;
}

export function detectAllTimersFromText(instruction: string): DetectedTimer[] {
  const text = String(instruction || '');
  if (!text.trim()) return [];
  const isZh = /[\u4e00-\u9fff]/.test(text);
  const found: Array<{ index: number; timerSeconds: number; timerLabel: string }> = [];
  const seenSecs = new Set<number>();

  const pushTimer = (index: number, secs: number, label: string) => {
    const rounded = Math.round(secs);
    if (rounded < 5 || rounded > 24 * 3600 || seenSecs.has(rounded)) return;
    seenSecs.add(rounded);
    found.push({ index, timerSeconds: rounded, timerLabel: label });
  };

  // Chinese "半小时" / "半个小时"
  for (const m of text.matchAll(/半个?小时/g)) {
    pushTimer(m.index ?? 0, 1800, '30 分钟');
  }

  // Hours (EN + ZH): "1-2 hours", "1.5 hrs", "2 小时", "1–2 个小时"
  const hourRegex =
    /(\d+(?:\.\d+)?)\s*(?:(?:to|[-–—~～到至])\s*(\d+(?:\.\d+)?))?\s*(?:(?:hours?|hrs?)\b|个?小时)/gi;
  for (const m of text.matchAll(hourRegex)) {
    const val = parseFloat(m[1]);
    if (val > 0 && val <= 12) {
      pushTimer(
        m.index ?? 0,
        val * 3600,
        isZh ? `${val} 小时` : `${val} hr timer`
      );
    }
  }

  // Minutes (EN + ZH): "8-10 minutes", "30–60 分钟", "15 mins", "20分钟"
  const minRegex =
    /(\d+(?:\.\d+)?)\s*(?:(?:to|[-–—~～到至])\s*(\d+(?:\.\d+)?))?\s*(?:(?:minutes?|mins?)\b|分钟)/gi;
  for (const m of text.matchAll(minRegex)) {
    const val = parseFloat(m[1]);
    if (val > 0 && val <= 240) {
      pushTimer(
        m.index ?? 0,
        val * 60,
        isZh ? `${val} 分钟` : `${val} min timer`
      );
    }
  }

  // Seconds (EN + ZH): "30 seconds", "5–10 秒", "20秒钟"
  const secRegex =
    /(\d+)\s*(?:(?:to|[-–—~～到至])\s*(\d+))?\s*(?:(?:seconds?|secs?)\b|秒钟?)/gi;
  for (const m of text.matchAll(secRegex)) {
    const first = parseInt(m[1], 10);
    const second = m[2] ? parseInt(m[2], 10) : 0;
    const val = first >= 5 ? first : second;
    if (val >= 5 && val <= 600) {
      pushTimer(
        m.index ?? 0,
        val,
        isZh ? `${val} 秒` : `${val} sec timer`
      );
    }
  }

  // Preserve reading order so the primary duration in the step comes first
  found.sort((a, b) => a.index - b.index);
  return found.map(({ timerSeconds, timerLabel }) => ({ timerSeconds, timerLabel }));
}

export function detectTimerFromText(
  instruction: string
): DetectedTimer | undefined {
  return detectAllTimersFromText(instruction)[0];
}

const EN_MODIFIERS = new Set([
  'fresh',
  'unsalted',
  'salted',
  'cold',
  'warm',
  'hot',
  'room',
  'temperature',
  'large',
  'medium',
  'small',
  'fine',
  'granulated',
  'powdered',
  'icing',
  'caster',
  'brown',
  'white',
  'whole',
  'skim',
  'heavy',
  'whipping',
  'organic',
  'extra',
  'virgin',
  'chopped',
  'minced',
  'sliced',
  'diced',
  'melted',
  'softened',
  'sifted',
  'optional',
  'all',
  'purpose',
  'plain',
  'pure',
  'raw',
  'cooked',
  'dry',
  'dried',
  'ground',
]);

/**
 * Matches ingredients from recipe.ingredients that are referenced in a given step instruction
 * (works for both English and Chinese recipes so exact amounts appear right inside every step!).
 */
export function matchIngredientsForStep(
  instruction: string,
  ingredients: IngredientItem[] = []
): IngredientItem[] {
  const stepText = String(instruction || '');
  if (!stepText.trim() || !ingredients.length) return [];
  const stepLower = stepText.toLowerCase();
  const matched: Array<{ index: number; item: IngredientItem }> = [];
  const seen = new Set<string>();

  for (const ing of ingredients) {
    if (!ing?.name || !ing.amount?.trim()) continue;
    const key = ing.name.trim().toLowerCase();
    if (seen.has(key)) continue;

    // Strip parenthetical prep notes like "奶油奶酪（室温软化）" or "Butter (melted)"
    const cleaned = ing.name
      .replace(/[（(][^）)]*[）)]/g, '')
      .replace(/[,，].*$/, '')
      .trim();
    if (!cleaned) continue;

    const isCjk = /[\u4e00-\u9fff]/.test(cleaned);
    let matchIdx = -1;

    if (isCjk) {
      matchIdx = stepText.indexOf(cleaned);
      if (matchIdx === -1 && cleaned.length >= 3) {
        // Check meaningful 2-char core endings (e.g. 低筋面粉->面粉, 无盐黄油->黄油, 细砂糖->砂糖, 蛋黄->蛋黄)
        const tail2 = cleaned.slice(-2);
        const head2 = cleaned.slice(0, 2);
        // Avoid ambiguous "奶油" matching "奶油奶酪" if cleaned is "淡奶油"
        if (tail2 === '奶油' && stepText.includes('奶油奶酪') && !stepText.replace(/奶油奶酪/g, '').includes('奶油')) {
          matchIdx = -1;
        } else {
          matchIdx = stepText.indexOf(tail2);
          if (matchIdx === -1 && head2 !== '无盐' && head2 !== '低筋' && head2 !== '高筋' && head2 !== '全脂') {
            matchIdx = stepText.indexOf(head2);
          }
        }
      }
      if (matchIdx === -1 && cleaned.includes('蛋') && (stepText.includes('鸡蛋') || stepText.includes('蛋液') || stepText.includes('全蛋'))) {
        if (cleaned.includes('黄')) {
          matchIdx = stepText.indexOf('蛋黄');
        } else if (cleaned.includes('白') || cleaned.includes('清')) {
          matchIdx = stepText.indexOf('蛋白');
        } else {
          matchIdx = stepText.indexOf('蛋');
        }
      }
    } else {
      const cleanedLower = cleaned.toLowerCase();
      matchIdx = stepLower.indexOf(cleanedLower);
      if (matchIdx === -1) {
        // Try singular/plural core words
        const words = cleanedLower
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 3 && !EN_MODIFIERS.has(w));
        for (const w of words) {
          const stem = w.endsWith('es') && w.length > 4 ? w.slice(0, -2) : w.endsWith('s') && w.length > 3 ? w.slice(0, -1) : w;
          const re = new RegExp(`\\b${stem}e?s?\\b`, 'i');
          const m = stepLower.match(re);
          if (m && m.index !== undefined) {
            matchIdx = m.index;
            break;
          }
        }
      }
    }

    if (matchIdx !== -1) {
      seen.add(key);
      matched.push({ index: matchIdx, item: ing });
    }
  }

  matched.sort((a, b) => a.index - b.index);
  return matched.map((m) => m.item);
}

export interface InlineStepSegment {
  text: string;
  isAmount?: boolean;
}

/**
 * Injects exact ingredient amounts directly inline inside the step sentence itself
 * (e.g. "加入酱油、老抽..." -> "加入3汤匙酱油、1汤匙老抽...", "Beat cream cheese with sugar" -> "Beat 200g cream cheese with 45g sugar")
 * while skipping any ingredient that already has a quantity right next to it in the text.
 */
export function buildInlineStepSegments(
  instruction: string,
  ingredients: IngredientItem[] = [],
  formatAmount?: (amount: string) => string
): InlineStepSegment[] {
  const stepText = String(instruction || '');
  if (!stepText.trim() || !ingredients.length) {
    return stepText ? [{ text: stepText }] : [];
  }

  const stepLower = stepText.toLowerCase();

  // Build candidate list sorted longest cleaned name first so "奶油奶酪" / "dark soy sauce" match before shorter substrings
  const candidates = ingredients
    .filter((ing) => Boolean(ing?.name?.trim()) && Boolean(ing?.amount?.trim()))
    .map((ing) => {
      const cleaned = ing.name
        .replace(/[（(][^）)]*[）)]/g, '')
        .replace(/[,，].*$/, '')
        .trim();
      return { ing, cleaned, isCjk: /[\u4e00-\u9fff]/.test(cleaned) };
    })
    .filter((c) => c.cleaned.length > 0)
    .sort((a, b) => b.cleaned.length - a.cleaned.length);

  const occupied: Array<{ start: number; end: number }> = [];
  const isOccupied = (start: number, end: number) =>
    occupied.some((span) => start < span.end && end > span.start);

  const insertions: Array<{ pos: number; amountText: string; isCjk: boolean }> = [];
  const seenNames = new Set<string>();

  const findNonOverlappingIndex = (haystack: string, needle: string): number => {
    if (!needle) return -1;
    let from = 0;
    while (from < haystack.length) {
      const idx = haystack.indexOf(needle, from);
      if (idx === -1) return -1;
      if (!isOccupied(idx, idx + needle.length)) return idx;
      from = idx + 1;
    }
    return -1;
  };

  for (const { ing, cleaned, isCjk } of candidates) {
    const dedupeKey = cleaned.toLowerCase();
    if (seenNames.has(dedupeKey)) continue;

    let matchStart = -1;
    let matchEnd = -1;

    if (isCjk) {
      let idx = findNonOverlappingIndex(stepText, cleaned);
      let len = cleaned.length;
      if (idx === -1 && cleaned.length >= 3) {
        const tail2 = cleaned.slice(-2);
        const head2 = cleaned.slice(0, 2);
        if (
          tail2 === '奶油' &&
          stepText.includes('奶油奶酪') &&
          !stepText.replace(/奶油奶酪/g, '').includes('奶油')
        ) {
          idx = -1;
        } else {
          idx = findNonOverlappingIndex(stepText, tail2);
          len = 2;
          if (
            idx === -1 &&
            head2 !== '无盐' &&
            head2 !== '低筋' &&
            head2 !== '高筋' &&
            head2 !== '全脂'
          ) {
            idx = findNonOverlappingIndex(stepText, head2);
            len = 2;
          }
        }
      }
      if (
        idx === -1 &&
        cleaned.includes('蛋') &&
        (stepText.includes('鸡蛋') || stepText.includes('蛋液') || stepText.includes('全蛋'))
      ) {
        const target = cleaned.includes('黄')
          ? '蛋黄'
          : cleaned.includes('白') || cleaned.includes('清')
          ? '蛋白'
          : stepText.includes('鸡蛋')
          ? '鸡蛋'
          : stepText.includes('蛋液')
          ? '蛋液'
          : '全蛋';
        idx = findNonOverlappingIndex(stepText, target);
        len = target.length;
      }
      if (idx !== -1) {
        matchStart = idx;
        matchEnd = idx + len;
      }
    } else {
      const cleanedLower = cleaned.toLowerCase();
      const directIdx = findNonOverlappingIndex(stepLower, cleanedLower);
      if (directIdx !== -1) {
        matchStart = directIdx;
        matchEnd = directIdx + cleanedLower.length;
      } else {
        const words = cleanedLower
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 3 && !EN_MODIFIERS.has(w));
        for (const w of words) {
          const stem =
            w.endsWith('es') && w.length > 4
              ? w.slice(0, -2)
              : w.endsWith('s') && w.length > 3
              ? w.slice(0, -1)
              : w;
          const re = new RegExp(`\\b${stem}e?s?\\b`, 'gi');
          let m: RegExpExecArray | null;
          while ((m = re.exec(stepLower)) !== null) {
            const s = m.index;
            const e = s + m[0].length;
            if (!isOccupied(s, e)) {
              matchStart = s;
              matchEnd = e;
              break;
            }
          }
          if (matchStart !== -1) break;
        }
      }
    }

    if (matchStart === -1 || matchEnd === -1) continue;
    occupied.push({ start: matchStart, end: matchEnd });
    seenNames.add(dedupeKey);

    // Check if an amount is ALREADY written immediately before or after this ingredient mention
    const before = stepText.slice(Math.max(0, matchStart - 16), matchStart);
    const after = stepText.slice(matchEnd, Math.min(stepText.length, matchEnd + 16));

    const hasAmountBefore = isCjk
      ? /(\d[\d./–—~-]*\s*(?:毫升|汤匙|湯匙|茶匙|大勺|小勺|汤勺|茶勺|盎司|克|升|勺|杯|个|顆|颗|只|片|瓣|根|把|块|段|滴|两|斤|[a-zA-Z]+)?|半[个勺杯碗根块]|适量|少许)\s*的?$/.test(
          before
        )
      : /(\d[\d./–—~-]*\s*(?:[a-zA-Z]+\.?\s+)?|half\s+(?:a|an)\s+|pinch\s+of\s+)$/i.test(before);

    const hasAmountAfter = /^\s*[（(]?\s*\d[\d./–—~-]*\s*(?:g|kg|ml|l|oz|lb|tbsp|tsp|cup|cups|克|毫升|升|汤匙|湯匙|茶匙|勺|大勺|小勺|个|颗|片|瓣|根|把|块)/i.test(
      after
    );

    if (hasAmountBefore || hasAmountAfter) continue;

    const rawAmt = ing.amount.trim();
    const formattedAmt = (formatAmount ? formatAmount(rawAmt) : rawAmt).trim();
    if (!formattedAmt) continue;

    insertions.push({
      pos: matchStart,
      amountText: isCjk ? formattedAmt : `${formattedAmt} `,
      isCjk,
    });
  }

  if (insertions.length === 0) {
    return [{ text: stepText }];
  }

  insertions.sort((a, b) => a.pos - b.pos);

  const segments: InlineStepSegment[] = [];
  let cursor = 0;
  for (const ins of insertions) {
    if (ins.pos > cursor) {
      segments.push({ text: stepText.slice(cursor, ins.pos) });
    }
    segments.push({ text: ins.amountText, isAmount: true });
    cursor = ins.pos;
  }
  if (cursor < stepText.length) {
    segments.push({ text: stepText.slice(cursor) });
  }
  return segments;
}

export function injectIngredientAmountsIntoStep(
  instruction: string,
  ingredients: IngredientItem[] = [],
  formatAmount?: (amount: string) => string
): string {
  return buildInlineStepSegments(instruction, ingredients, formatAmount)
    .map((s) => s.text)
    .join('');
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
