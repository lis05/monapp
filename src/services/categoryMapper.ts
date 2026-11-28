interface CategoryRule {
  keywords: string[];
  categoryId: string;
}

const TAG_RULES: CategoryRule[] = [
  // Snacks & Sweets
  {
    keywords: [
      'ice-cream', 'lody', 'gelato', 'sorbet',
      'chocolate', 'czekolad', 'cocoa-confectionery', 'praline', 'candies', 'candy', 'sweets', 'gummies', 'zelki', 'cukierki', 'slodycze', 'baton', 'wafel', 'wafer',
      'crisp', 'chip', 'chipsy', 'salty-snack', 'popcorn', 'pretzel', 'crackers', 'nuts', 'orzechy', 'nachos',
      'biscuit', 'cookie', 'ciastk', 'cake', 'ciasto', 'pastry', 'donut', 'muffin',
    ],
    categoryId: 'snacks',
  },

  // Drinks
  {
    keywords: [
      'energy-drink', 'napoj-energetyczny', 'energetyk',
      'beer', 'piwo', 'wine', 'wino', 'spirit', 'vodka', 'wodka', 'cider', 'cydr', 'alcohol', 'alkohol',
      'coffee', 'kawa', 'tea', 'herbata', 'espresso', 'matcha',
      'water', 'woda', 'mineral-water', 'spring-water',
      'soda', 'cola', 'juice', 'sok', 'nektar', 'lemonade', 'soft-drink', 'napoj', 'beverage', 'smoothie', 'iced-tea',
    ],
    categoryId: 'drinks',
  },

  // Food & Groceries
  {
    keywords: [
      'frozen', 'mrozonk', 'pizza', 'pierogi', 'ready-meal',
      'fruit', 'owoce', 'vegetable', 'warzywa', 'tomato', 'apple', 'banana', 'potato', 'salad', 'salatka',
      'dairy', 'nabial', 'milk', 'mleko', 'cheese', 'ser', 'yogurt', 'jogurt', 'butter', 'maslo', 'egg', 'jajka', 'kefir', 'twarog', 'smietana',
      'meat', 'mieso', 'fish', 'ryba', 'poultry', 'chicken', 'kurczak', 'beef', 'pork', 'sausage', 'kielbasa', 'ham', 'szynka', 'wedliny', 'salmon', 'tuna',
      'bread', 'chleb', 'bakery', 'pieczywo', 'bulka', 'roll', 'croissant', 'baguette', 'toast',
      'sauce', 'sos', 'ketchup', 'mustard', 'musztarda', 'mayonnaise', 'majonez', 'spice', 'przypraw', 'oil', 'olej', 'oliwa', 'vinegar', 'ocet', 'seasoning',
      'pasta', 'makaron', 'rice', 'ryz', 'flour', 'maka', 'cereal', 'platki', 'oat', 'owsian', 'sugar', 'cukier', 'salt', 'sol', 'canned', 'konserw', 'jam', 'dzem', 'honey', 'miod',
    ],
    categoryId: 'food',
  },

  // Household
  {
    keywords: [
      'pet-food', 'dog-food', 'cat-food', 'karma',
      'cleaning', 'detergent', 'laundry', 'pranie', 'dishwash', 'bleach', 'plyn-do-naczyn',
      'toilet-paper', 'papier-toaletowy', 'paper-towel', 'recznik-papierowy', 'napkin', 'tissue', 'chusteczki',
    ],
    categoryId: 'household',
  },

  // Personal Care
  {
    keywords: [
      'toothpaste', 'pasta-do-zebow', 'shampoo', 'szampon', 'shower-gel', 'soap', 'mydlo', 'deodorant', 'dezodorant', 'hygiene',
      'cosmetic', 'makeup', 'cream', 'krem', 'lotion', 'perfume', 'perfum', 'mascara', 'lipstick', 'beauty',
      'vitamin', 'witamin', 'supplement', 'suplement', 'medicine', 'pharmacy', 'bandage',
    ],
    categoryId: 'personal',
  },
];

export function mapExternalCategories(
  tags: string[] = [],
  sourceDb: 'food' | 'beauty' | 'products' = 'food',
  productName = ''
): string {
  const normalizedCorpus = [
    ...tags.map((t) => t.toLowerCase()),
    productName.toLowerCase(),
  ]
    .join(' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l');

  for (const rule of TAG_RULES) {
    if (rule.keywords.some((kw) => normalizedCorpus.includes(kw))) {
      return rule.categoryId;
    }
  }

  if (sourceDb === 'beauty') return 'personal';
  if (sourceDb === 'products') return 'other';
  return 'food';
}
