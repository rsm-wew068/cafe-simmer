import { DietaryTag, IngredientCategory } from '../types/recipe';

export const FRIDGE_CATALOG: Record<IngredientCategory, string[]> = {
  Protein: [
    'Chicken Breast',
    'Chicken Thighs',
    'Eggs',
    'Ground Beef',
    'Salmon',
    'Shrimp',
    'Tofu',
    'Bacon',
    'Black Beans',
    'Chickpeas',
    'Canned Tuna',
  ],
  Produce: [
    'Garlic',
    'Onion',
    'Tomatoes',
    'Spinach',
    'Broccoli',
    'Carrots',
    'Bell Pepper',
    'Avocado',
    'Lemon',
    'Lime',
    'Green Onions',
    'Mushrooms',
    'Potatoes',
    'Ginger',
    'Cucumber',
    'Banana',
  ],
  'Dairy & Eggs': [
    'Butter',
    'Milk',
    'Parmesan',
    'Cheddar Cheese',
    'Mozzarella',
    'Greek Yogurt',
    'Heavy Cream',
    'Feta Cheese',
  ],
  Pantry: [
    'Pasta',
    'Rice',
    'Bread',
    'Tortillas',
    'Ramen Noodles',
    'Oats',
    'Chicken Broth',
    'Coconut Milk',
    'Canned Tomatoes',
    'Peanut Butter',
  ],
  'Spices & Sauces': [
    'Olive Oil',
    'Soy Sauce',
    'Honey',
    'Sesame Oil',
    'Sriracha',
    'Red Pepper Flakes',
    'Cumin',
    'Paprika',
    'Italian Seasoning',
    'Gochujang',
  ],
  Other: [],
};

export const CUISINE_OPTIONS = [
  'Any',
  'Italian',
  'Asian',
  'Mexican',
  'American',
  'Mediterranean',
  'Japanese',
  'Thai',
  'Indian',
  'French',
];

export const DIETARY_OPTIONS: DietaryTag[] = [
  'Vegetarian',
  'Vegan',
  'Gluten-Free',
  'Dairy-Free',
  'High-Protein',
  'Low-Carb',
  'Nut-Free',
  'One-Pan',
];

export const MEAL_TYPE_OPTIONS = [
  'Any',
  'Breakfast',
  'Lunch',
  'Dinner',
  'Snack',
  'Dessert',
] as const;

export const MAX_TIME_OPTIONS = [
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '45m', minutes: 45 },
  { label: 'Any', minutes: 90 },
];

export const DEFAULT_FRIDGE_ITEMS = [
  'Eggs',
  'Garlic',
  'Onion',
  'Olive Oil',
  'Butter',
  'Rice',
  'Pasta',
  'Soy Sauce',
];
