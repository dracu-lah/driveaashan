/** The three things on the table, seen from above. */
export function Tumbler() {
  return (
    <svg class="piece" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="#cfd8d8" stroke="#5d7274" stroke-width="2" />
      <circle cx="20" cy="20" r="13" fill="#b4733a" stroke="#5d7274" stroke-width="1" />
      <circle cx="16" cy="16" r="4" fill="#d9a066" />
    </svg>
  );
}

export function Pazhampori() {
  return (
    <svg class="piece" viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M8 3 C22 -1 37 6 36 19 C35 33 26 40 17 37 C5 34 2 24 4 14 C5 9 5 5 8 3Z" fill="#e8a425" stroke="#8a4f0c" stroke-width="2" />
      <path d="M13 10 q9 6 3 14 M24 11 q6 8 0 19" fill="none" stroke="#c07c12" stroke-width="2.5" stroke-linecap="round" />
    </svg>
  );
}

export function Spoon() {
  return (
    <svg class="piece spoon" viewBox="0 0 12 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="M5 20 L4 98 Q6 101 8 98 L7 20 Z" fill="#9fb0b2" />
      <ellipse cx="6" cy="11" rx="5" ry="11" fill="#9fb0b2" />
      <ellipse cx="6" cy="11" rx="3" ry="8" fill="#d6dfe0" />
    </svg>
  );
}
