// Small random helpers used wherever the garden should look hand-made.

/** A random number from min (inclusive) to max (exclusive). @param {number} min @param {number} max */
export const randomBetween = (min, max) => min + Math.random() * (max - min);

/** A random element of a list. @template Item @param {Item[]} list @returns {Item} */
export const pickOne = (list) => list[(Math.random() * list.length) | 0];

/** One of the numbered variants of a model: randomVariant('Pine', 5) gives 'Pine_1' to 'Pine_5'. @param {string} baseName @param {number} count */
export const randomVariant = (baseName, count) => `${baseName}_${1 + ((Math.random() * count) | 0)}`;
