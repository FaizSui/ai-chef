// Fizz Lab chemistry, rounded for 6th grade. Sources and math are in SCIENCE.md.
// 1 tsp baking soda (~4.6 g, ~0.055 mol) is used up by ~4 tbsp of 5% vinegar
// and makes ~1.3 liters of carbon dioxide at room temperature.
export const VINEGAR_TBSP_PER_TSP_SODA = 4;
export const GAS_LITERS_PER_TSP_SODA = 1.3;

export const SODA = { min: 0, max: 4, step: 0.5 }; // teaspoons
export const VINEGAR = { min: 0, max: 16, step: 2 }; // tablespoons (16 = 1 cup)

export function outcomeFor(soda, vinegar) {
  if (soda === 0 || vinegar === 0) return 'none';
  const sodaNeeded = vinegar / VINEGAR_TBSP_PER_TSP_SODA;
  if (Math.abs(soda - sodaNeeded) < 1e-9) return 'balanced';
  return soda > sodaNeeded ? 'soda-left' : 'vinegar-left';
}

export const reactedSoda = (soda, vinegar) => Math.min(soda, vinegar / VINEGAR_TBSP_PER_TSP_SODA);

export const predictions = [
  { id: 'balanced', text: 'It will fizz, and both will get used up.' },
  { id: 'soda-left', text: 'It will fizz, then stop with baking soda left over.' },
  { id: 'vinegar-left', text: 'It will fizz, then stop with vinegar left over.' },
  { id: 'none', text: 'Nothing will happen.' },
];

export function explain(outcome, soda) {
  switch (outcome) {
    case 'balanced':
      return {
        title: 'A perfect match',
        text: 'Every bit of baking soda found acid to react with, so nothing is left over. That’s the balance a recipe aims for.',
      };
    case 'soda-left':
      return {
        title: 'Baking soda left over',
        text: 'The vinegar’s acid ran out first, so the fizzing stopped with baking soda still in the glass. In pancakes, leftover baking soda tastes bitter and a little soapy.',
      };
    case 'vinegar-left':
      return {
        title: 'Vinegar left over',
        text: 'The baking soda ran out first, so the fizzing stopped with vinegar still in the glass. In food, extra acid makes things taste sour.',
      };
    default:
      return soda === 0
        ? { title: 'No reaction', text: 'Without baking soda there’s nothing for the acid to react with. Vinegar alone just sits there.' }
        : { title: 'No reaction', text: 'Without an acid, baking soda just sits there as a dry powder. A reaction needs both partners.' };
  }
}

const FRACTIONS = { 0: '', 0.5: '½' };
export function formatTsp(n) {
  const whole = Math.floor(n);
  const frac = FRACTIONS[n - whole] ?? '';
  return `${whole || frac ? `${whole || ''}${frac}` : '0'} tsp`;
}

export function formatTbsp(n) {
  if (n === 16) return '1 cup';
  return `${n} tbsp`;
}
