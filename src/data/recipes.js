// Recipe content. Every science sentence is listed in SCIENCE.md.
// `adult: true` marks steps that use the stove or something hot.
export const recipes = [
  {
    id: 'pancakes',
    name: 'Fizzy fluffy pancakes',
    see: 'Baking soda meets buttermilk and makes carbon dioxide bubbles that puff up the batter.',
    subject: 'Chemistry',
    makes: 'About 8 pancakes',
    time: '25 minutes',
    lab: 'fizz',
    goals: [
      { id: 'cooked', text: 'Cook all 8 steps' },
      { id: 'quiz', text: 'Get the quiz question right' },
      { id: 'lab', text: 'Find the perfect mix in the Fizz Lab' },
    ],
    ingredients: [
      '1 cup all-purpose flour',
      '1 tablespoon sugar',
      '½ teaspoon baking soda',
      '¼ teaspoon salt',
      '1 cup buttermilk',
      '1 egg',
      '2 tablespoons butter, melted, plus a little for the pan',
      'Maple syrup, to serve',
    ],
    steps: [
      {
        text: 'Whisk the flour, sugar, baking soda and salt together in a big bowl.',
        tidbit:
          'Baking soda is a base. As a dry powder it just sits there. It needs water and an acid before it can react.',
        more: 'Its chemical name is sodium bicarbonate. Whisking it into the flour first spreads it out evenly, so every pancake gets the same amount of lift.',
      },
      {
        text: 'In a second bowl, whisk the buttermilk, egg and melted butter.',
        adult: true,
        tidbit:
          'Buttermilk tastes tangy because it contains lactic acid. That acid is the partner the baking soda has been waiting for.',
        more: 'Many tangy foods are acidic: lemon juice, vinegar, yogurt. The acid in buttermilk is made by bacteria that turn the sugar in milk into lactic acid.',
      },
      {
        text: 'Pour the wet bowl into the dry bowl. Stir gently, just until you can’t see dry flour. Lumps are fine.',
        tidbit:
          'Look closely: tiny bubbles appear right away. The acid and the baking soda are reacting and making carbon dioxide, the same gas you breathe out.',
        more: 'Acid + baking soda → carbon dioxide + water + a salt. Stirring too much pops the bubbles and makes the batter stretchy, which gives you tough pancakes.',
      },
      {
        text: 'Let the batter rest for 5 minutes.',
        tidbit:
          'The batter gets thicker as the flour soaks up liquid. Scientists say it becomes more viscous: it flows more slowly, like honey compared to water.',
        more: 'Thick batter holds on to its gas bubbles instead of letting them escape. Cook it soon, though. Baking soda reacts fast, so batter left out too long loses its fizz.',
      },
      {
        text: 'Heat a pan over medium heat and melt a little butter in it.',
        adult: true,
        tidbit:
          'Test the pan with a drop of water. If it sizzles and disappears in a few seconds, the pan is hotter than 212°F, the temperature where water boils.',
        more: 'If the drop just sits there, the pan needs more time. If the butter smokes, the pan is too hot. Turn it down a little.',
      },
      {
        text: 'Pour ¼ cup of batter for each pancake. Cook until bubbles pop on top and the edges look dry, about 2 minutes.',
        adult: true,
        tidbit:
          'Heat makes the carbon dioxide bubbles expand, because gases take up more space when they get hot. They rise, reach the top and pop.',
        more: 'At the same time, the egg and flour firm up around the bubbles. That locks the holes in place, which is why a cooked pancake stays fluffy.',
      },
      {
        text: 'Flip the pancakes and cook 1 to 2 minutes more, until both sides are golden brown.',
        adult: true,
        tidbit:
          'The golden color and toasty smell come from the Maillard reaction. In high heat, proteins and sugars react and make hundreds of new flavor molecules.',
        more: 'The same reaction browns toast, roasted marshmallows and grilled cheese. It needs a hot, dry surface, which is why the inside of the pancake stays pale.',
      },
      {
        text: 'Warm the syrup for a few seconds, then pour it over your stack.',
        tidbit: 'Warm syrup pours faster than cold syrup. Heat makes it less viscous, so it flows more easily.',
        more: 'Try it: put a spoon of cold syrup and a spoon of warm syrup on a tilted plate and race them.',
      },
    ],
    quiz: {
      question: 'Why did tiny bubbles appear when you mixed the two bowls?',
      options: [
        {
          text: 'The egg let out air that was trapped inside it.',
          feedback: 'Not quite. The egg didn’t add the bubbles. They came from a reaction between two other ingredients.',
        },
        {
          text: 'The acid in the buttermilk reacted with the baking soda and made carbon dioxide.',
          correct: true,
          feedback: 'Exactly. An acid and a base reacted and made a gas. That gas is what makes the pancakes fluffy.',
        },
        {
          text: 'The flour was dissolving in the buttermilk.',
          feedback: 'Not quite. Flour soaks up liquid, but it doesn’t make gas. The bubbles came from a reaction.',
        },
      ],
    },
  },
  {
    id: 'dressing',
    name: 'Shake-it salad dressing',
    see: 'Oil and vinegar refuse to stay mixed, until a spoon of mustard keeps the oil in tiny droplets.',
    subject: 'Chemistry',
  },
  {
    id: 'eggs',
    name: 'Perfect boiled eggs',
    see: 'Heat moves from the outside in, so the yolk is always the last part to cook.',
    subject: 'Physics',
  },
  {
    id: 'brown-butter',
    name: 'Brown-butter crispy rice treats',
    see: 'Butter sizzles until its water is gone, then its milk solids turn golden brown and smell nutty.',
    subject: 'Chemistry',
  },
];

export const findRecipe = (id) => recipes.find((r) => r.id === id && r.steps);
