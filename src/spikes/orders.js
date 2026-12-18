// The game: customers order eggs, and you decide when to take them out.

const RANK = ['runny-white', 'jammy', 'fudgy', 'hard', 'green'];
export const ORDERS = {
  jammy: { name: 'Soft-boiled', want: 'Firm white, runny yolk', yolk: '#f08a00', shine: true },
  fudgy: { name: 'Medium', want: 'Firm white, thick yolk', yolk: '#f2a52a', shine: false },
  hard: { name: 'Hard-boiled', want: 'Yolk firm to the middle', yolk: '#f3cf78', shine: false },
};
const WHY = {
  'runny-white': 'The white next to the yolk never got hot enough to turn firm.',
  jammy: 'The white is firm, but the heat hadn’t reached the middle of the yolk yet.',
  fudgy: 'The middle got hot enough to thicken, but not to turn firm.',
  hard: 'The heat made it all the way to the middle, so the whole yolk is firm.',
  green: 'It was very hot for too long. Iron from the yolk and sulfur from the white made a green ring. Safe to eat, just not pretty.',
};

export const firstOrder = { number: 1, kind: 'jammy' };
export function nextOrder(order) {
  const others = Object.keys(ORDERS).filter((k) => k !== order.kind);
  return { number: order.number + 1, kind: others[Math.floor(Math.random() * others.length)] };
}

/** Did this egg match the order? Says what happened and why. */
export function serve(order, result) {
  const off = RANK.indexOf(result) - RANK.indexOf(order.kind);
  return { right: off === 0, title: off === 0 ? 'Order up!' : off < 0 ? 'Too soon' : 'Too long', why: WHY[result] };
}
