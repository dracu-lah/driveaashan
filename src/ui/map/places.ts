/** Where each stop's stone stands on the drawn land, in percent: lying and upright. */
export const PLACES: readonly { wide: [number, number]; tall: [number, number] }[] = [
  { wide: [15, 27], tall: [26, 17] },
  { wide: [39, 20], tall: [74, 26] },
  { wide: [63, 27], tall: [28, 43] },
  { wide: [88, 36], tall: [73, 49] },
  { wide: [64, 62], tall: [28, 62] },
  { wide: [41, 62], tall: [72, 72] },
  { wide: [18, 62], tall: [27, 82] },
  { wide: [88, 72], tall: [73, 90] },
];

/** The town page's ten places, along its own streets. */
export const TOWN_PLACES: typeof PLACES = [
  { wide: [13, 30], tall: [27, 18] },
  { wide: [32, 30], tall: [73, 24] },
  { wide: [51, 30], tall: [27, 33] },
  { wide: [70, 30], tall: [73, 39] },
  { wide: [88, 30], tall: [27, 48] },
  { wide: [88, 68], tall: [73, 54] },
  { wide: [70, 68], tall: [27, 63] },
  { wide: [51, 68], tall: [73, 69] },
  { wide: [32, 68], tall: [27, 78] },
  { wide: [13, 68], tall: [73, 84] },
];
