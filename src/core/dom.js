// Access to the elements that index.html provides.

/**
 * The element with this id. Throws when the page has none: a missing element is a mistake in index.html,
 * better found at start-up than as a silent null later.
 * @param {string} id
 * @returns {HTMLElement}
 */
export function elementById(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`index.html has no element with id "${id}"`);
  return element;
}
