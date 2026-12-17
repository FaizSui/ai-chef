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
    labName: 'Fizz Lab',
    labPitch: 'mix baking soda and vinegar yourself and find the perfect amounts.',
    summary:
      'Along the way you saw an acid and a base react to make a gas, bubbles grow in the heat, and the Maillard reaction turn the outside golden brown.',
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
    makes: 'Enough for a big salad',
    time: '10 minutes',
    lab: 'shaker',
    labName: 'Shaker Lab',
    labPitch: 'shake two jars side by side and make a dressing that stays mixed for 10 minutes.',
    summary:
      'Along the way you saw oil float on vinegar, shaking break it into tiny droplets, and mustard stop those droplets from joining back together.',
    goals: [
      { id: 'cooked', text: 'Make all 8 steps' },
      { id: 'quiz', text: 'Get the quiz question right' },
      { id: 'lab', text: 'Keep a jar mixed for 10 minutes in the Shaker Lab' },
    ],
    ingredients: [
      'A clean jar with a tight lid',
      '1 tablespoon vinegar or lemon juice',
      'A pinch of salt',
      '3 tablespoons olive oil',
      '1 teaspoon mustard (Dijon works best)',
      '1 teaspoon honey',
      'Black pepper',
      'Salad leaves, to serve',
    ],
    steps: [
      {
        text: 'Pour the vinegar into the jar and add a pinch of salt. Swirl until the salt disappears.',
        tidbit:
          'Vinegar is about 95% water. Water pulls salt apart into pieces far too small to see, so the salt dissolves.',
        more: 'Salt won’t dissolve in oil at all. That’s why cooks add the salt to the vinegar first, before any oil goes in.',
      },
      {
        text: 'Add the olive oil. Don’t shake yet. Hold the jar up and look at it from the side.',
        tidbit:
          'The oil floats on top in its own layer. A spoonful of oil weighs a little less than a spoonful of vinegar, so oil is less dense and rises.',
        more: 'The same thing happens with oil spills at sea: the oil floats on the water instead of mixing in.',
      },
      {
        text: 'Put the lid on tight and shake the jar hard for 10 seconds.',
        tidbit:
          'Shaking smashes the oil into thousands of tiny droplets and spreads them through the vinegar. The dressing turns cloudy because light bounces off all those droplets.',
        more: 'Tiny droplets of one liquid spread through another liquid make an emulsion. Milk is an emulsion too: tiny droplets of butterfat spread through water.',
      },
      {
        text: 'Set the jar down and watch it closely for one minute.',
        tidbit:
          'The droplets float up, bump into each other and merge into bigger drops. Soon the oil is back in its own layer on top.',
        more: 'Oil and water don’t push each other away. Water molecules just stick to each other much more strongly than they stick to oil, so the water squeezes the oil out.',
      },
      {
        text: 'Add the mustard and the honey to the jar.',
        tidbit:
          'Mustard is an emulsifier, a helper that keeps an emulsion from coming apart. Stuff from the outer coat of mustard seeds wraps around each oil droplet.',
        more: 'Honey helps in a different way: it makes the vinegar thicker, so the oil droplets float up more slowly. Egg yolk is another emulsifier. It’s what holds mayonnaise together.',
      },
      {
        text: 'Put the lid back on and shake hard for 20 seconds.',
        tidbit:
          'Longer, harder shaking makes smaller droplets, and smaller droplets float up much more slowly. A droplet half as wide rises about four times slower.',
        more: 'Shaking also spreads the mustard around, so it can coat every droplet.',
      },
      {
        text: 'Set the jar down and watch for another minute. Compare it with last time.',
        tidbit:
          'This time the dressing stays cloudy and creamy. The coated droplets bounce off each other instead of merging, so the oil can’t gather back into a layer.',
        more: 'A shaken dressing like this still separates after a while, so give it another shake before you pour. Mayonnaise is a much stronger emulsion and stays mixed for weeks.',
      },
      {
        text: 'Taste a drop on a salad leaf, add a little pepper, then pour it over your salad and toss.',
        tidbit:
          'A mixed dressing clings to the leaves and coats them evenly. A separated one slides off and puddles at the bottom of the bowl.',
        more: 'Wet leaves make it worse: oil can’t stick to a leaf that’s coated in water. Dry your leaves first and the dressing sticks better.',
      },
    ],
    quiz: {
      question: 'Why did the dressing stay mixed longer after you added the mustard?',
      options: [
        {
          text: 'The mustard made the oil heavier, so it sank into the vinegar.',
          feedback: 'Not quite. The oil didn’t sink. It stayed spread out in tiny droplets, and something kept those droplets apart.',
        },
        {
          text: 'The mustard dissolved the oil into the vinegar.',
          feedback: 'Not quite. Oil never dissolves in vinegar, even with mustard. It’s still there as tiny droplets.',
        },
        {
          text: 'The mustard coated the tiny oil droplets and stopped them from joining back together.',
          correct: true,
          feedback: 'Exactly. Mustard is an emulsifier. Coated droplets bounce apart instead of merging, so the oil can’t form a layer again.',
        },
      ],
    },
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
