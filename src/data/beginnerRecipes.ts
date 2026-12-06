import { Recipe } from '../types/recipe';

export const BEGINNER_RECIPES: Recipe[] = [
  {
    id: 'curated-garlic-butter-pasta',
    title: '15-Minute Garlic Butter Parmesan Pasta',
    subtitle: 'Silky, restaurant-style noodles using only pantry staples',
    cuisine: 'Italian',
    mealType: 'Dinner',
    difficulty: 'Beginner',
    prepMinutes: 5,
    cookMinutes: 10,
    servings: 2,
    emoji: '🍝',
    accentColor: '#E8A848',
    imageUrl: 'https://www.themealdb.com/images/media/meals/wvqpwt1468339226.jpg',
    dietaryTags: ['Vegetarian', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Pasta', amount: '200g (spaghetti or linguine)', category: 'Pantry' },
      { name: 'Butter', amount: '3 tbsp', category: 'Dairy & Eggs' },
      { name: 'Garlic', amount: '4 cloves, minced', category: 'Produce' },
      { name: 'Parmesan', amount: '1/2 cup, finely grated', category: 'Dairy & Eggs' },
      { name: 'Olive Oil', amount: '1 tbsp', category: 'Spices & Sauces' },
      { name: 'Red Pepper Flakes', amount: '1/4 tsp (optional)', category: 'Spices & Sauces' },
      { name: 'Lemon', amount: '1/2 lemon, juice & zest', category: 'Produce' },
    ],
    steps: [
      {
        instruction:
          'Bring a large pot of generously salted water to a boil. Add the pasta and cook until al dente (about 8 minutes).',
        timerSeconds: 480,
        timerLabel: 'Boil pasta',
        beginnerTip:
          'Salted pasta water should taste slightly salty like soup—it seasons the noodles from the inside out.',
      },
      {
        instruction:
          'Before draining, scoop out 1 cup of the starchy pasta water and set it aside. Then drain the pasta.',
        beginnerTip:
          'Starchy pasta water is the secret to turning butter and cheese into a glossy sauce that sticks to noodles.',
      },
      {
        instruction:
          'Over medium-low heat, melt the butter with olive oil in a large skillet. Add minced garlic and red pepper flakes; sauté gently for 1 minute until fragrant (do not brown!).',
        timerSeconds: 60,
        timerLabel: 'Sauté garlic',
        beginnerTip:
          'Burnt garlic turns bitter fast. Keep heat medium-low and smell for that sweet garlicky aroma.',
      },
      {
        instruction:
          'Toss the drained pasta into the skillet along with 1/3 cup pasta water and grated Parmesan. Stir vigorously for 1 minute until creamy, adding a splash more water if needed.',
        timerSeconds: 60,
        timerLabel: 'Emulsify sauce',
      },
      {
        instruction:
          'Turn off the heat, squeeze fresh lemon juice over top, crack black pepper, and serve warm immediately.',
      },
    ],
  },
  {
    id: 'curated-crispy-egg-fried-rice',
    title: 'Golden Egg & Scallion Fried Rice',
    subtitle: 'Fast weeknight skillet magic—great for leftover rice',
    cuisine: 'Asian',
    mealType: 'Dinner',
    difficulty: 'Beginner',
    prepMinutes: 5,
    cookMinutes: 10,
    servings: 2,
    emoji: '🍚',
    accentColor: '#D97B39',
    imageUrl: 'https://www.themealdb.com/images/media/meals/1529444830.jpg',
    dietaryTags: ['Vegetarian', 'Dairy-Free', 'One-Pan', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Rice', amount: '2 cups cooked (chilled is best)', category: 'Pantry' },
      { name: 'Eggs', amount: '3 large, lightly beaten', category: 'Dairy & Eggs' },
      { name: 'Green Onions', amount: '3 stalks, thinly sliced', category: 'Produce' },
      { name: 'Garlic', amount: '2 cloves, minced', category: 'Produce' },
      { name: 'Soy Sauce', amount: '2 tbsp', category: 'Spices & Sauces' },
      { name: 'Sesame Oil', amount: '1 tsp', category: 'Spices & Sauces' },
      { name: 'Carrots', amount: '1/2 cup, finely diced (or frozen peas)', category: 'Produce' },
    ],
    steps: [
      {
        instruction:
          'Prep everything before turning on the stove: whisk the eggs with a pinch of salt, slice green onions (separate white & green parts), and crumble cold rice with your fingers.',
        beginnerTip:
          'This is called "mise en place" (everything in its place). Stir-fries cook fast, so prepping first keeps it stress-free!',
      },
      {
        instruction:
          'Heat 1 tbsp oil in a large skillet over medium-high heat. Pour in the beaten eggs and scramble softly for 1 minute until just set, then scoop onto a plate.',
        timerSeconds: 60,
        timerLabel: 'Scramble eggs',
      },
      {
        instruction:
          'Add another splash of oil to the pan. Sauté garlic, diced carrots, and the white parts of the green onions for 2 minutes.',
        timerSeconds: 120,
        timerLabel: 'Sauté aromatics',
      },
      {
        instruction:
          'Add the rice and press it flat against the hot pan. Let it sizzle untouched for 1 minute, toss, and repeat for 3 minutes total so grains get lightly toasty.',
        timerSeconds: 180,
        timerLabel: 'Crisp the rice',
      },
      {
        instruction:
          'Pour soy sauce around the hot edges of the pan (it smells amazing!), toss in the cooked eggs, drizzle sesame oil, and top with green scallion tops.',
      },
    ],
  },
  {
    id: 'curated-sheet-pan-honey-garlic-chicken',
    title: 'One-Pan Honey Garlic Chicken & Broccoli',
    subtitle: 'Sweet-savory sticky glaze with minimal dishes to wash',
    cuisine: 'Asian',
    mealType: 'Dinner',
    difficulty: 'Beginner',
    prepMinutes: 10,
    cookMinutes: 15,
    servings: 2,
    emoji: '🍗',
    accentColor: '#C9633B',
    imageUrl: 'https://www.themealdb.com/images/media/meals/1529446352.jpg',
    dietaryTags: ['High-Protein', 'Dairy-Free', 'One-Pan', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Chicken Breast', amount: '1 lb, cut into bite-size cubes', category: 'Protein' },
      { name: 'Broccoli', amount: '2 cups florets', category: 'Produce' },
      { name: 'Honey', amount: '3 tbsp', category: 'Spices & Sauces' },
      { name: 'Soy Sauce', amount: '3 tbsp', category: 'Spices & Sauces' },
      { name: 'Garlic', amount: '3 cloves, minced', category: 'Produce' },
      { name: 'Olive Oil', amount: '1 tbsp', category: 'Spices & Sauces' },
      { name: 'Rice', amount: '1 cup, for serving', category: 'Pantry' },
    ],
    steps: [
      {
        instruction:
          'In a small bowl, whisk together honey, soy sauce, minced garlic, and 2 tbsp water so your glaze is ready.',
      },
      {
        instruction:
          'Pat the chicken cubes dry with a paper towel and season lightly with salt and pepper. Heat olive oil in a large skillet over medium-high heat.',
        beginnerTip:
          'Patting chicken dry is a chef trick: wet meat steams grey, dry meat sears golden brown!',
      },
      {
        instruction:
          'Sear the chicken in a single layer for 5 minutes, flipping halfway until golden and cooked through.',
        timerSeconds: 300,
        timerLabel: 'Sear chicken',
      },
      {
        instruction:
          'Add broccoli florets and 2 tbsp water, cover the pan, and steam for 3 minutes until bright vibrant green.',
        timerSeconds: 180,
        timerLabel: 'Steam broccoli',
      },
      {
        instruction:
          'Uncover, pour in the honey-garlic sauce, and simmer for 2–3 minutes while stirring until the glaze thickens and coats every piece.',
        timerSeconds: 150,
        timerLabel: 'Thicken glaze',
      },
    ],
  },
  {
    id: 'curated-crispy-black-bean-tacos',
    title: 'Crispy Smashed Black Bean & Avocado Tacos',
    subtitle: 'Crunchy pan-toasted tortillas with creamy spiced beans',
    cuisine: 'Mexican',
    mealType: 'Dinner',
    difficulty: 'Beginner',
    prepMinutes: 5,
    cookMinutes: 12,
    servings: 2,
    emoji: '🌮',
    accentColor: '#2E7D5B',
    imageUrl: 'https://www.themealdb.com/images/media/meals/ypxvwv1505333929.jpg',
    dietaryTags: ['Vegetarian', 'One-Pan', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Tortillas', amount: '4 small corn or flour tortillas', category: 'Pantry' },
      { name: 'Black Beans', amount: '1 can (15 oz), drained & rinsed', category: 'Protein' },
      { name: 'Cheddar Cheese', amount: '3/4 cup shredded', category: 'Dairy & Eggs' },
      { name: 'Avocado', amount: '1 ripe, sliced', category: 'Produce' },
      { name: 'Lime', amount: '1 lime, cut into wedges', category: 'Produce' },
      { name: 'Cumin', amount: '1 tsp', category: 'Spices & Sauces' },
      { name: 'Onion', amount: '1/4 cup finely diced', category: 'Produce' },
    ],
    steps: [
      {
        instruction:
          'Warm 1 tsp oil in a skillet over medium heat. Add diced onion and cook 2 minutes, then add rinsed black beans, cumin, a pinch of salt, and 2 tbsp water.',
        timerSeconds: 120,
        timerLabel: 'Warm aromatics',
      },
      {
        instruction:
          'Simmer the beans for 3 minutes and gently mash half of them with the back of a fork so the filling becomes creamy and holds together.',
        timerSeconds: 180,
        timerLabel: 'Simmer & mash beans',
      },
      {
        instruction:
          'Scoop the beans into a bowl and wipe the skillet clean. Spread beans and shredded cheese onto half of each tortilla and fold them closed.',
      },
      {
        instruction:
          'Brush a light film of oil in the skillet over medium heat. Toast the folded tacos for 2 minutes per side until golden, crisp, and melty.',
        timerSeconds: 120,
        timerLabel: 'Crisp taco side 1',
        beginnerTip:
          'Press down gently with a spatula while toasting so the melted cheese acts like glue and keeps the taco crispy.',
      },
      {
        instruction:
          'Open gently, tuck in fresh avocado slices, squeeze lime juice over top, and enjoy crunchy!',
      },
    ],
  },
  {
    id: 'curated-creamy-tomato-shakshuka',
    title: 'Cozy One-Pan Shakshuka (Spiced Eggs in Tomato Sauce)',
    subtitle: 'Dip crusty bread into jammy eggs simmered in garlicky tomatoes',
    cuisine: 'Mediterranean',
    mealType: 'Breakfast',
    difficulty: 'Beginner',
    prepMinutes: 5,
    cookMinutes: 15,
    servings: 2,
    emoji: '🍳',
    accentColor: '#D95D39',
    imageUrl: 'https://www.themealdb.com/images/media/meals/g373701551450225.jpg',
    dietaryTags: ['Vegetarian', 'Gluten-Free', 'High-Protein', 'One-Pan', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Eggs', amount: '4 large', category: 'Dairy & Eggs' },
      { name: 'Canned Tomatoes', amount: '1 can (14 oz) crushed tomatoes', category: 'Pantry' },
      { name: 'Onion', amount: '1/2 medium, diced', category: 'Produce' },
      { name: 'Bell Pepper', amount: '1/2 red pepper, diced', category: 'Produce' },
      { name: 'Garlic', amount: '2 cloves, minced', category: 'Produce' },
      { name: 'Paprika', amount: '1 tsp', category: 'Spices & Sauces' },
      { name: 'Cumin', amount: '1/2 tsp', category: 'Spices & Sauces' },
      { name: 'Feta Cheese', amount: '1/4 cup crumbled (optional)', category: 'Dairy & Eggs' },
    ],
    steps: [
      {
        instruction:
          'Heat 1 tbsp olive oil in a skillet over medium heat. Sauté diced onion and bell pepper for 5 minutes until soft.',
        timerSeconds: 300,
        timerLabel: 'Soften veggies',
      },
      {
        instruction:
          'Stir in garlic, paprika, and cumin and toast for 30 seconds until super fragrant.',
        timerSeconds: 30,
        timerLabel: 'Bloom spices',
      },
      {
        instruction:
          'Pour in the crushed tomatoes and season with salt and pepper. Simmer gently for 5 minutes until slightly thickened.',
        timerSeconds: 300,
        timerLabel: 'Simmer tomato sauce',
      },
      {
        instruction:
          'Use a spoon to make 4 little wells in the sauce and crack an egg into each well. Cover the pan and cook 4–5 minutes until whites are set and yolks are still runny.',
        timerSeconds: 270,
        timerLabel: 'Poach eggs',
        beginnerTip:
          'Jiggle the pan gently to check doneness: the egg whites should be solid opaque white while the center yolks still wobble slightly.',
      },
      {
        instruction:
          'Crumble feta over the top and serve right from the pan with toasted bread for scooping.',
      },
    ],
  },
  {
    id: 'curated-salmon-avocado-rice-bowl',
    title: 'Crispy Pan-Seared Salmon & Avocado Rice Bowl',
    subtitle: 'Flaky glazed salmon over warm rice with cool crunchy cucumber',
    cuisine: 'Japanese',
    mealType: 'Dinner',
    difficulty: 'Easy',
    prepMinutes: 8,
    cookMinutes: 12,
    servings: 2,
    emoji: '🐟',
    accentColor: '#E07A5F',
    imageUrl: 'https://www.themealdb.com/images/media/meals/xxyupu1468262513.jpg',
    dietaryTags: ['High-Protein', 'Dairy-Free', 'Gluten-Free', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Salmon', amount: '2 fillets (about 6 oz each)', category: 'Protein' },
      { name: 'Rice', amount: '2 cups cooked warm rice', category: 'Pantry' },
      { name: 'Avocado', amount: '1 ripe, sliced', category: 'Produce' },
      { name: 'Cucumber', amount: '1/2 cucumber, thinly sliced', category: 'Produce' },
      { name: 'Soy Sauce', amount: '2 tbsp', category: 'Spices & Sauces' },
      { name: 'Honey', amount: '1 tbsp', category: 'Spices & Sauces' },
      { name: 'Sesame Oil', amount: '1 tsp', category: 'Spices & Sauces' },
    ],
    steps: [
      {
        instruction:
          'Pat salmon fillets completely dry with paper towels and season both sides with a pinch of salt.',
      },
      {
        instruction:
          'Heat 1 tbsp oil in a nonstick skillet over medium-high heat. Place salmon skin-side down and sear untouched for 4 minutes so the skin gets super crispy.',
        timerSeconds: 240,
        timerLabel: 'Sear salmon skin-side',
        beginnerTip:
          'Watch the side of the salmon fillet: when the pink color turns opaque about halfway up, it is ready to flip!',
      },
      {
        instruction:
          'Flip the salmon gently, pour in mixed soy sauce and honey, and cook 3 more minutes while spooning the bubbly glaze over the fish.',
        timerSeconds: 180,
        timerLabel: 'Glaze & finish salmon',
      },
      {
        instruction:
          'Divide warm rice into bowls, arrange cucumber and avocado slices, place glazed salmon on top, and drizzle with sesame oil.',
      },
    ],
  },
  {
    id: 'curated-creamy-peanut-noodles',
    title: '10-Minute Spicy Peanut Sesame Noodles',
    subtitle: 'Silky, nutty ramen upgrade ready faster than delivery',
    cuisine: 'Thai',
    mealType: 'Lunch',
    difficulty: 'Beginner',
    prepMinutes: 3,
    cookMinutes: 7,
    servings: 2,
    emoji: '🍜',
    accentColor: '#C67D3B',
    imageUrl: 'https://www.themealdb.com/images/media/meals/1529446137.jpg',
    dietaryTags: ['Vegan', 'Vegetarian', 'Dairy-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Ramen Noodles', amount: '2 packs (discard seasoning packet)', category: 'Pantry' },
      { name: 'Peanut Butter', amount: '3 tbsp creamy', category: 'Pantry' },
      { name: 'Soy Sauce', amount: '2 tbsp', category: 'Spices & Sauces' },
      { name: 'Honey', amount: '1 tbsp (or maple syrup)', category: 'Spices & Sauces' },
      { name: 'Sriracha', amount: '1 tsp (adjust to taste)', category: 'Spices & Sauces' },
      { name: 'Lime', amount: '1/2 lime, juiced', category: 'Produce' },
      { name: 'Cucumber', amount: '1/2 cup, matchsticks', category: 'Produce' },
      { name: 'Green Onions', amount: '2 stalks, sliced', category: 'Produce' },
    ],
    steps: [
      {
        instruction:
          'Boil ramen noodles according to package directions (about 3 minutes). Save 1/2 cup of the hot noodle water before draining!',
        timerSeconds: 180,
        timerLabel: 'Boil noodles',
      },
      {
        instruction:
          'In a serving bowl, whisk peanut butter, soy sauce, honey, sriracha, and lime juice. Slowly whisk in 3–4 tbsp hot noodle water until silky smooth.',
        beginnerTip:
          'Peanut butter looks clumpy at first when liquid hits it—keep whisking with warm noodle water and it magically turns velvety!',
      },
      {
        instruction:
          'Toss hot drained noodles into the peanut sauce until fully coated. Top with crunchy cucumber and green onions.',
      },
    ],
  },
  {
    id: 'curated-mediterranean-chickpea-skillet',
    title: 'Lemon Garlic Chickpea & Spinach Skillet',
    subtitle: 'Hearty plant-based protein dinner with bright lemony herbs',
    cuisine: 'Mediterranean',
    mealType: 'Lunch',
    difficulty: 'Beginner',
    prepMinutes: 5,
    cookMinutes: 12,
    servings: 2,
    emoji: '🥗',
    accentColor: '#2E7D5B',
    imageUrl: 'https://www.themealdb.com/images/media/meals/xvrrux1511783685.jpg',
    dietaryTags: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free', 'One-Pan', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Chickpeas', amount: '1 can (15 oz), drained & rinsed', category: 'Protein' },
      { name: 'Spinach', amount: '3 big handfuls fresh baby spinach', category: 'Produce' },
      { name: 'Tomatoes', amount: '1 cup cherry tomatoes, halved', category: 'Produce' },
      { name: 'Garlic', amount: '3 cloves, sliced', category: 'Produce' },
      { name: 'Olive Oil', amount: '2 tbsp', category: 'Spices & Sauces' },
      { name: 'Lemon', amount: '1 lemon, zest & juice', category: 'Produce' },
      { name: 'Italian Seasoning', amount: '1 tsp', category: 'Spices & Sauces' },
    ],
    steps: [
      {
        instruction:
          'Heat olive oil in a skillet over medium heat. Add chickpeas and Italian seasoning and sauté for 5 minutes until slightly crispy and golden.',
        timerSeconds: 300,
        timerLabel: 'Crisp chickpeas',
      },
      {
        instruction:
          'Toss in sliced garlic and halved cherry tomatoes. Cook 3 minutes until tomatoes burst and get juicy.',
        timerSeconds: 180,
        timerLabel: 'Blister tomatoes',
      },
      {
        instruction:
          'Add all the spinach (it looks huge, don’t worry!) and stir for 2 minutes until wilted into the pan.',
        timerSeconds: 120,
        timerLabel: 'Wilt spinach',
        beginnerTip:
          'Fresh spinach shrinks down to about a quarter of its volume as soon as heat hits it.',
      },
      {
        instruction:
          'Finish with lemon zest, lemon juice, salt, and pepper. Serve over warm bread, rice, or straight from a bowl!',
      },
    ],
  },
  {
    id: 'curated-crispy-tofu-stir-fry',
    title: 'Crispy Golden Tofu & Veggie Stir-Fry',
    subtitle: 'Learn the secret to crunchy restaurant-style tofu at home',
    cuisine: 'Asian',
    mealType: 'Dinner',
    difficulty: 'Easy',
    prepMinutes: 10,
    cookMinutes: 15,
    servings: 2,
    emoji: '🥢',
    accentColor: '#D9822B',
    imageUrl: 'https://www.themealdb.com/images/media/meals/1529445434.jpg',
    dietaryTags: ['Vegan', 'Vegetarian', 'High-Protein', 'Dairy-Free', 'One-Pan'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Tofu', amount: '1 block (14 oz) extra-firm, cubed', category: 'Protein' },
      { name: 'Broccoli', amount: '1.5 cups florets', category: 'Produce' },
      { name: 'Bell Pepper', amount: '1 bell pepper, sliced', category: 'Produce' },
      { name: 'Soy Sauce', amount: '3 tbsp', category: 'Spices & Sauces' },
      { name: 'Ginger', amount: '1 tsp freshly grated', category: 'Produce' },
      { name: 'Garlic', amount: '2 cloves, minced', category: 'Produce' },
      { name: 'Sesame Oil', amount: '1 tsp', category: 'Spices & Sauces' },
    ],
    steps: [
      {
        instruction:
          'Wrap tofu in clean kitchen towels and gently press for 5 minutes to squeeze out extra water, then cut into 1-inch cubes.',
        timerSeconds: 300,
        timerLabel: 'Press tofu',
        beginnerTip:
          'Pressing water out of tofu is the #1 secret to getting golden crispy edges instead of soggy cubes.',
      },
      {
        instruction:
          'Sear tofu cubes in 1.5 tbsp oil over medium-high heat for 6 minutes, turning occasionally until crisp and golden on multiple sides. Remove to a plate.',
        timerSeconds: 360,
        timerLabel: 'Crisp tofu',
      },
      {
        instruction:
          'In the same skillet, stir-fry broccoli and bell pepper with 2 tbsp water for 4 minutes until crisp-tender.',
        timerSeconds: 240,
        timerLabel: 'Stir-fry veggies',
      },
      {
        instruction:
          'Add garlic, ginger, soy sauce, and sesame oil. Return crispy tofu to the pan and toss 1 minute to soak up the sauce!',
        timerSeconds: 60,
        timerLabel: 'Glaze stir-fry',
      },
    ],
  },
  {
    id: 'curated-fluffy-banana-oat-pancakes',
    title: '3-Ingredient Fluffy Banana Oat Pancakes',
    subtitle: 'Naturally sweet, zero-flour breakfast ready in 10 minutes',
    cuisine: 'American',
    mealType: 'Breakfast',
    difficulty: 'Beginner',
    prepMinutes: 3,
    cookMinutes: 8,
    servings: 1,
    emoji: '🥞',
    accentColor: '#D99626',
    imageUrl: 'https://www.themealdb.com/images/media/meals/rwuyqx1511383174.jpg',
    dietaryTags: ['Vegetarian', 'Gluten-Free', 'Dairy-Free', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Banana', amount: '1 ripe speckled banana', category: 'Produce' },
      { name: 'Eggs', amount: '2 large', category: 'Dairy & Eggs' },
      { name: 'Oats', amount: '1/2 cup rolled oats', category: 'Pantry' },
      { name: 'Butter', amount: '1 tsp (or oil for pan)', category: 'Dairy & Eggs' },
      { name: 'Honey', amount: '1 tbsp, for drizzling', category: 'Spices & Sauces' },
    ],
    steps: [
      {
        instruction:
          'Mash the ripe banana thoroughly in a bowl with a fork until smooth (or blend banana, eggs, and oats together for extra fluffy batter).',
      },
      {
        instruction:
          'Whisk in the eggs and rolled oats with a tiny pinch of salt. Let batter rest 2 minutes so the oats soften.',
        timerSeconds: 120,
        timerLabel: 'Rest batter',
      },
      {
        instruction:
          'Preheat a nonstick skillet over medium-low heat with butter. Spoon small silver-dollar pancakes (they flip much easier!) and cook 2 minutes until tiny bubbles form on top.',
        timerSeconds: 120,
        timerLabel: 'Cook first side',
        beginnerTip:
          'Keep the heat medium-low! Banana caramelizes fast, so lower heat ensures the centers cook before the outside darkens.',
      },
      {
        instruction:
          'Flip carefully and cook 1–2 minutes more until golden. Serve with Greek yogurt, berries, or honey.',
        timerSeconds: 90,
        timerLabel: 'Cook second side',
      },
    ],
  },
  {
    id: 'curated-creamy-coconut-chickpea-curry',
    title: '20-Minute Creamy Coconut Chickpea Curry',
    subtitle: 'Warm, velvety, forgiving curry that tastes even better tomorrow',
    cuisine: 'Indian',
    mealType: 'Dinner',
    difficulty: 'Beginner',
    prepMinutes: 5,
    cookMinutes: 15,
    servings: 3,
    emoji: '🍛',
    accentColor: '#D97B26',
    imageUrl: 'https://www.themealdb.com/images/media/meals/xxpqsy1511452222.jpg',
    dietaryTags: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free', 'One-Pan', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Chickpeas', amount: '1 can (15 oz), drained', category: 'Protein' },
      { name: 'Coconut Milk', amount: '1 can (14 oz) full-fat', category: 'Pantry' },
      { name: 'Canned Tomatoes', amount: '1 cup crushed or diced', category: 'Pantry' },
      { name: 'Onion', amount: '1 medium, diced', category: 'Produce' },
      { name: 'Garlic', amount: '3 cloves, minced', category: 'Produce' },
      { name: 'Ginger', amount: '1 tsp grated', category: 'Produce' },
      { name: 'Cumin', amount: '1 tsp (+ 1 tbsp curry powder)', category: 'Spices & Sauces' },
      { name: 'Spinach', amount: '2 handfuls', category: 'Produce' },
    ],
    steps: [
      {
        instruction:
          'Heat 1 tbsp oil in a pot over medium heat. Sauté diced onion for 4 minutes until translucent and soft.',
        timerSeconds: 240,
        timerLabel: 'Soften onions',
      },
      {
        instruction:
          'Add garlic, ginger, cumin, and curry powder. Stir continuously for 1 minute until your kitchen smells incredible.',
        timerSeconds: 60,
        timerLabel: 'Toast spices',
      },
      {
        instruction:
          'Pour in canned tomatoes, coconut milk, and chickpeas. Bring to a gentle simmer and cook uncovered for 10 minutes until rich and thick.',
        timerSeconds: 600,
        timerLabel: 'Simmer curry',
      },
      {
        instruction:
          'Stir in spinach until wilted, taste and add salt or a squeeze of lime, and ladle over warm rice.',
      },
    ],
  },
  {
    id: 'curated-caprese-melted-toast',
    title: 'Crispy Skillet Caprese Melt & Garlic Toast',
    subtitle: 'Golden crunchy bread with melty mozzarella and sweet burst tomatoes',
    cuisine: 'Italian',
    mealType: 'Lunch',
    difficulty: 'Beginner',
    prepMinutes: 5,
    cookMinutes: 8,
    servings: 1,
    emoji: '🥪',
    accentColor: '#C94B3B',
    imageUrl: 'https://www.themealdb.com/images/media/meals/1550441275.jpg',
    dietaryTags: ['Vegetarian', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Bread', amount: '2 thick slices sourdough or country bread', category: 'Pantry' },
      { name: 'Mozzarella', amount: '4 slices fresh mozzarella', category: 'Dairy & Eggs' },
      { name: 'Tomatoes', amount: '4 slices ripe tomato', category: 'Produce' },
      { name: 'Butter', amount: '1 tbsp', category: 'Dairy & Eggs' },
      { name: 'Garlic', amount: '1 clove, halved', category: 'Produce' },
      { name: 'Italian Seasoning', amount: '1/2 tsp', category: 'Spices & Sauces' },
    ],
    steps: [
      {
        instruction:
          'Spread a thin layer of butter on the outside of both bread slices. Layer mozzarella, tomato slices, a pinch of salt, and Italian seasoning inside.',
      },
      {
        instruction:
          'Place in a skillet over medium-low heat and cook covered for 3 minutes until the bottom is deep golden brown.',
        timerSeconds: 180,
        timerLabel: 'Toast side 1',
        beginnerTip:
          'Covering the skillet traps a little gentle heat so the cheese melts gooey before the bread burns.',
      },
      {
        instruction:
          'Flip carefully and toast 2–3 more minutes until crispy and bubbly. Rub the raw cut garlic clove lightly across the hot crust for instant garlic-bread magic!',
        timerSeconds: 150,
        timerLabel: 'Toast side 2',
      },
    ],
  },
  {
    id: 'curated-beef-broccoli-skillet',
    title: '20-Minute Savory Beef & Broccoli Bowl',
    subtitle: 'Tender seared beef in a glossy ginger-garlic sauce',
    cuisine: 'Asian',
    mealType: 'Dinner',
    difficulty: 'Easy',
    prepMinutes: 8,
    cookMinutes: 12,
    servings: 2,
    emoji: '🥩',
    accentColor: '#8B4513',
    imageUrl: 'https://www.themealdb.com/images/media/meals/1529443236.jpg',
    dietaryTags: ['High-Protein', 'Dairy-Free', 'One-Pan', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Ground Beef', amount: '1/2 lb lean ground beef (or sliced steak)', category: 'Protein' },
      { name: 'Broccoli', amount: '2 cups small florets', category: 'Produce' },
      { name: 'Soy Sauce', amount: '3 tbsp', category: 'Spices & Sauces' },
      { name: 'Honey', amount: '1 tbsp', category: 'Spices & Sauces' },
      { name: 'Garlic', amount: '2 cloves, minced', category: 'Produce' },
      { name: 'Ginger', amount: '1 tsp grated', category: 'Produce' },
      { name: 'Rice', amount: '2 cups cooked', category: 'Pantry' },
    ],
    steps: [
      {
        instruction:
          'Whisk soy sauce, honey, 2 tbsp water, garlic, and ginger in a small cup.',
      },
      {
        instruction:
          'Heat a skillet over medium-high heat. Brown the beef for 5 minutes, breaking it up only after letting it get crispy brown spots on the bottom.',
        timerSeconds: 300,
        timerLabel: 'Brown beef',
      },
      {
        instruction:
          'Add broccoli florets and 2 tbsp water, cover for 3 minutes until bright green and tender.',
        timerSeconds: 180,
        timerLabel: 'Steam broccoli',
      },
      {
        instruction:
          'Pour in the sauce and bubble uncovered for 2 minutes until glossy. Serve over warm steamed rice.',
        timerSeconds: 120,
        timerLabel: 'Reduce sauce',
      },
    ],
  },
  {
    id: 'curated-greek-yogurt-berry-parfait',
    title: 'Honey Cinnamon Crunch Yogurt Bowl',
    subtitle: 'Zero-stove 3-minute snack or breakfast packed with protein',
    cuisine: 'Mediterranean',
    mealType: 'Snack',
    difficulty: 'Beginner',
    prepMinutes: 3,
    cookMinutes: 0,
    servings: 1,
    emoji: '🥣',
    accentColor: '#6E4A7E',
    imageUrl: 'https://www.themealdb.com/images/media/meals/1550440197.jpg',
    dietaryTags: ['Vegetarian', 'Gluten-Free', 'High-Protein', 'Nut-Free'],
    source: 'curated',
    sourceName: 'Simmer Starter Kit',
    ingredients: [
      { name: 'Greek Yogurt', amount: '1 cup', category: 'Dairy & Eggs' },
      { name: 'Banana', amount: '1/2 sliced', category: 'Produce' },
      { name: 'Oats', amount: '3 tbsp toasted oats or granola', category: 'Pantry' },
      { name: 'Honey', amount: '1 tbsp', category: 'Spices & Sauces' },
    ],
    steps: [
      {
        instruction:
          'Optional pro move: toast dry rolled oats in a dry pan for 2 minutes with a pinch of cinnamon until golden and nutty.',
        timerSeconds: 120,
        timerLabel: 'Toast oats',
      },
      {
        instruction:
          'Swirl Greek yogurt into a bowl, top with sliced banana, warm toasted oats, and a glossy drizzle of honey.',
      },
    ],
  },
];
