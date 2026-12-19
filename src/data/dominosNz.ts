/**
 * Domino's Pizza New Zealand nutrition data, extracted BY SCRIPT (no hand edits) from the official page
 *   https://www.dominos.co.nz/menu/nutritional-information
 * fetched 2026-12-19. Values are per SLICE as the page prints them, for each crust it lists.
 * Row order: [serving g, kcal, kJ, protein g, fat g, carbs g, sugars g (-1 = not given)].
 * Every row was checked: kJ within 4% of kcal x 4.184 and macros within 25% of kcal. Rows that failed
 * (Domino's own page contradicting itself) are LEFT OUT rather than corrected:
 *   - BBQ Sausage and Onion, Classic Crust: inconsistent kJ/kcal=0.60 atwater=0.58
 *   - Hot Honey Pepperoni, Gluten Free: inconsistent kJ/kcal=0.82 atwater=0.96
 * Sides, desserts and rows with blank values are not included. Re-fetch when Domino's changes its menu.
 */

export const DOMINOS_NZ_SOURCE = { db: 'Domino\'s NZ nutrition page', url: 'https://www.dominos.co.nz/menu/nutritional-information', fetched: '2026-12-19' } as const

export type DominosCrust = 'Classic Crust' | 'Extra Large' | 'Deep Pan' | 'Thin N Crispy' | 'Gluten Free' | 'Mini'

export interface DominosPizza {
  name: string
  /** Slices per whole pizza (Classic Crust), as the page states it. */
  slices: number
  crusts: Partial<Record<DominosCrust, [number, number, number, number, number, number, number]>>
}

export const DOMINOS_NZ_PIZZAS: readonly DominosPizza[] = [
 {
  "name": "Simply Cheese",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    51.0,
    119.0,
    497.0,
    5.8,
    3.4,
    15.1,
    1.1
   ],
   "Extra Large": [
    77.0,
    179.0,
    750.0,
    8.7,
    5.2,
    22.7,
    1.7
   ],
   "Deep Pan": [
    62.0,
    155.0,
    648.0,
    6.6,
    4.7,
    20.2,
    1.3
   ],
   "Thin N Crispy": [
    36.0,
    100.0,
    418.0,
    4.9,
    4.2,
    10.0,
    1.1
   ],
   "Gluten Free": [
    46.0,
    119.0,
    498.0,
    5.1,
    4.2,
    13.9,
    0.9
   ],
   "Mini": [
    50.0,
    130.0,
    544.0,
    5.4,
    5.2,
    14.3,
    1.1
   ]
  }
 },
 {
  "name": "Beef and Onion",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    52.0,
    121.0,
    505.0,
    5.1,
    2.9,
    17.6,
    2.5
   ],
   "Extra Large": [
    78.0,
    181.0,
    759.0,
    7.5,
    4.5,
    26.4,
    3.8
   ],
   "Deep Pan": [
    63.0,
    157.0,
    656.0,
    5.9,
    4.3,
    22.6,
    2.7
   ],
   "Thin N Crispy": [
    38.0,
    102.0,
    425.0,
    4.1,
    3.8,
    12.4,
    2.5
   ],
   "Gluten Free": [
    48.0,
    121.0,
    505.0,
    4.4,
    3.7,
    16.4,
    2.3
   ],
   "Mini": [
    51.0,
    135.0,
    564.0,
    5.0,
    5.1,
    16.4,
    2.3
   ]
  }
 },
 {
  "name": "Veg Trio",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    52.0,
    103.0,
    429.0,
    4.4,
    2.2,
    15.3,
    1.2
   ],
   "Extra Large": [
    79.0,
    154.0,
    646.0,
    6.6,
    3.3,
    22.9,
    1.8
   ],
   "Deep Pan": [
    63.0,
    139.0,
    580.0,
    5.3,
    3.5,
    20.3,
    1.4
   ],
   "Thin N Crispy": [
    38.0,
    84.0,
    350.0,
    3.5,
    3.0,
    10.1,
    1.2
   ],
   "Gluten Free": [
    48.0,
    103.0,
    430.0,
    3.9,
    3.0,
    14.1,
    1.0
   ],
   "Mini": [
    52.0,
    118.0,
    492.0,
    4.4,
    4.3,
    14.4,
    1.2
   ]
  }
 },
 {
  "name": "Cheesy Garlic",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    46.0,
    112.0,
    471.0,
    4.8,
    3.3,
    15.0,
    0.7
   ],
   "Extra Large": [
    69.0,
    170.0,
    712.0,
    7.2,
    5.2,
    22.4,
    1.1
   ],
   "Deep Pan": [
    55.0,
    149.0,
    622.0,
    5.6,
    4.7,
    20.0,
    0.9
   ],
   "Thin N Crispy": [
    31.0,
    94.0,
    392.0,
    3.8,
    4.2,
    9.8,
    0.7
   ],
   "Gluten Free": [
    41.0,
    113.0,
    471.0,
    4.1,
    4.1,
    13.8,
    0.6
   ],
   "Mini": [
    45.0,
    125.0,
    523.0,
    4.6,
    5.3,
    14.0,
    0.7
   ]
  }
 },
 {
  "name": "Pepperoni",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    50.0,
    129.0,
    540.0,
    5.4,
    4.7,
    15.2,
    1.1
   ],
   "Extra Large": [
    75.0,
    194.0,
    812.0,
    8.1,
    7.2,
    22.7,
    1.7
   ],
   "Deep Pan": [
    61.0,
    165.0,
    691.0,
    6.2,
    6.1,
    20.2,
    1.3
   ],
   "Thin N Crispy": [
    35.0,
    110.0,
    461.0,
    4.5,
    5.6,
    10.0,
    1.1
   ],
   "Gluten Free": [
    46.0,
    129.0,
    541.0,
    4.8,
    5.5,
    14.0,
    0.9
   ],
   "Mini": [
    51.0,
    143.0,
    597.0,
    5.4,
    6.7,
    14.3,
    1.1
   ]
  }
 },
 {
  "name": "Hawaiian",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    60.0,
    118.0,
    494.0,
    5.6,
    2.7,
    17.1,
    2.6
   ],
   "Extra Large": [
    75.0,
    138.0,
    579.0,
    7.1,
    3.7,
    18.5,
    3.6
   ],
   "Deep Pan": [
    71.0,
    154.0,
    645.0,
    6.4,
    4.1,
    22.2,
    2.8
   ],
   "Thin N Crispy": [
    46.0,
    99.0,
    415.0,
    4.7,
    3.6,
    12.0,
    2.6
   ],
   "Gluten Free": [
    56.0,
    118.0,
    494.0,
    4.9,
    3.5,
    15.9,
    2.4
   ],
   "Mini": [
    62.0,
    135.0,
    563.0,
    5.7,
    4.9,
    16.4,
    2.7
   ]
  }
 },
 {
  "name": "Ham and Cheese",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    52.0,
    112.0,
    468.0,
    5.5,
    2.6,
    15.6,
    1.2
   ],
   "Extra Large": [
    78.0,
    168.0,
    701.0,
    8.1,
    4.0,
    23.4,
    1.8
   ],
   "Deep Pan": [
    63.0,
    148.0,
    619.0,
    6.3,
    4.0,
    20.7,
    1.4
   ],
   "Thin N Crispy": [
    38.0,
    93.0,
    389.0,
    4.6,
    3.5,
    10.5,
    1.2
   ],
   "Gluten Free": [
    48.0,
    112.0,
    468.0,
    4.8,
    3.4,
    14.4,
    1.0
   ],
   "Mini": [
    54.0,
    128.0,
    536.0,
    5.6,
    4.8,
    14.8,
    1.2
   ]
  }
 },
 {
  "name": "BBQ Sausage and Onion",
  "slices": 8,
  "crusts": {
   "Extra Large": [
    78.0,
    179.0,
    751.0,
    7.5,
    4.7,
    25.5,
    3.7
   ],
   "Deep Pan": [
    63.0,
    155.0,
    650.0,
    5.8,
    4.4,
    22.0,
    2.6
   ],
   "Thin N Crispy": [
    38.0,
    100.0,
    420.0,
    4.1,
    3.9,
    11.8,
    2.4
   ],
   "Gluten Free": [
    48.0,
    119.0,
    500.0,
    4.4,
    3.9,
    15.7,
    2.3
   ],
   "Mini": [
    53.0,
    135.0,
    565.0,
    5.0,
    5.2,
    16.2,
    2.6
   ]
  }
 },
 {
  "name": "Spicy Masala Magherita",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    46.0,
    116.0,
    485.0,
    4.3,
    3.7,
    15.5,
    1.2
   ],
   "Extra Large": [
    69.0,
    176.0,
    737.0,
    6.4,
    5.8,
    23.3,
    1.8
   ],
   "Deep Pan": [
    56.0,
    152.0,
    636.0,
    5.1,
    5.0,
    20.6,
    1.4
   ],
   "Thin N Crispy": [
    31.0,
    97.0,
    406.0,
    3.4,
    4.5,
    10.4,
    1.2
   ],
   "Gluten Free": [
    41.0,
    116.0,
    485.0,
    3.6,
    4.5,
    14.3,
    1.1
   ],
   "Mini": [
    46.0,
    135.0,
    565.0,
    4.3,
    6.3,
    14.6,
    1.2
   ]
  }
 },
 {
  "name": "Vegorama",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    60.0,
    110.0,
    460.0,
    4.5,
    2.7,
    15.6,
    1.2
   ],
   "Extra Large": [
    92.0,
    166.0,
    695.0,
    6.8,
    4.2,
    23.4,
    1.9
   ],
   "Deep Pan": [
    71.0,
    146.0,
    611.0,
    5.3,
    4.1,
    20.6,
    1.4
   ],
   "Thin N Crispy": [
    46.0,
    91.0,
    381.0,
    3.6,
    3.6,
    10.4,
    1.2
   ],
   "Gluten Free": [
    56.0,
    110.0,
    461.0,
    3.9,
    3.5,
    14.4,
    1.1
   ],
   "Mini": [
    58.0,
    124.0,
    517.0,
    4.5,
    4.7,
    14.6,
    1.2
   ]
  }
 },
 {
  "name": "Mega Pepperoni",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    55.0,
    154.0,
    646.0,
    6.5,
    7.0,
    15.3,
    1.1
   ],
   "Extra Large": [
    83.0,
    232.0,
    970.0,
    9.7,
    10.6,
    22.9,
    1.7
   ],
   "Deep Pan": [
    66.0,
    190.0,
    797.0,
    7.3,
    8.4,
    20.3,
    1.3
   ],
   "Thin N Crispy": [
    41.0,
    135.0,
    567.0,
    5.5,
    7.9,
    10.1,
    1.1
   ],
   "Gluten Free": [
    51.0,
    154.0,
    646.0,
    5.8,
    7.8,
    17.1,
    0.9
   ],
   "Mini": [
    56.0,
    170.0,
    710.0,
    6.5,
    9.2,
    14.4,
    1.1
   ]
  }
 },
 {
  "name": "3 Meats",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    57.0,
    140.0,
    585.0,
    6.4,
    5.0,
    16.3,
    1.3
   ],
   "Extra Large": [
    85.0,
    210.0,
    879.0,
    9.5,
    7.6,
    24.4,
    1.9
   ],
   "Deep Pan": [
    68.0,
    176.0,
    736.0,
    7.2,
    6.4,
    21.3,
    1.4
   ],
   "Thin N Crispy": [
    43.0,
    121.0,
    506.0,
    5.5,
    5.9,
    11.2,
    1.2
   ],
   "Gluten Free": [
    53.0,
    140.0,
    568.0,
    5.7,
    5.8,
    15.1,
    1.1
   ],
   "Mini": [
    58.0,
    155.0,
    650.0,
    6.4,
    7.2,
    15.4,
    1.3
   ]
  }
 },
 {
  "name": "Hot Honey Pepperoni",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    52.0,
    136.0,
    568.0,
    5.2,
    4.2,
    18.2,
    4.1
   ],
   "Extra Large": [
    78.0,
    204.0,
    855.0,
    7.8,
    6.4,
    27.3,
    6.2
   ],
   "Deep Pan": [
    63.0,
    172.0,
    719.0,
    6.0,
    5.5,
    23.3,
    4.3
   ],
   "Thin N Crispy": [
    37.0,
    117.0,
    489.0,
    4.3,
    5.0,
    13.1,
    4.1
   ],
   "Mini": [
    54.0,
    156.0,
    651.0,
    5.4,
    6.7,
    17.4,
    4.1
   ]
  }
 },
 {
  "name": "BBQ Meatlovers",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    59.0,
    141.0,
    589.0,
    6.6,
    4.7,
    17.1,
    2.6
   ],
   "Extra Large": [
    88.0,
    208.0,
    872.0,
    9.8,
    6.8,
    25.7,
    4.0
   ],
   "Deep Pan": [
    70.0,
    177.0,
    740.0,
    7.4,
    6.0,
    22.2,
    2.8
   ],
   "Thin N Crispy": [
    45.0,
    122.0,
    509.0,
    5.6,
    5.5,
    12.0,
    2.6
   ],
   "Gluten Free": [
    55.0,
    141.0,
    589.0,
    5.9,
    5.5,
    15.9,
    2.4
   ],
   "Mini": [
    58.0,
    155.0,
    647.0,
    6.1,
    6.3,
    17.6,
    2.7
   ]
  }
 },
 {
  "name": "Double Bacon Cheeseburger",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    63.0,
    148.0,
    621.0,
    6.9,
    5.1,
    17.8,
    3.3
   ],
   "Extra Large": [
    95.0,
    222.0,
    929.0,
    10.2,
    7.6,
    26.8,
    5.0
   ],
   "Deep Pan": [
    74.0,
    184.0,
    772.0,
    7.7,
    6.4,
    22.9,
    3.5
   ],
   "Thin N Crispy": [
    49.0,
    129.0,
    542.0,
    6.0,
    5.9,
    12.7,
    3.3
   ],
   "Gluten Free": [
    59.0,
    148.0,
    621.0,
    6.2,
    5.9,
    16.6,
    3.1
   ],
   "Mini": [
    66.0,
    167.0,
    697.0,
    7.1,
    7.4,
    17.1,
    3.4
   ]
  }
 },
 {
  "name": "Mr Wedge",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    68.0,
    149.0,
    623.0,
    5.2,
    4.6,
    20.7,
    3.2
   ],
   "Extra Large": [
    102.0,
    224.0,
    939.0,
    7.8,
    7.0,
    31.1,
    4.9
   ],
   "Deep Pan": [
    79.0,
    185.0,
    774.0,
    6.0,
    5.9,
    25.7,
    3.4
   ],
   "Thin N Crispy": [
    53.0,
    130.0,
    544.0,
    4.3,
    5.4,
    15.5,
    3.2
   ],
   "Gluten Free": [
    64.0,
    149.0,
    623.0,
    4.6,
    5.4,
    19.5,
    3.0
   ],
   "Mini": [
    69.0,
    166.0,
    693.0,
    5.2,
    6.8,
    19.9,
    3.3
   ]
  }
 },
 {
  "name": "Supreme",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    65.0,
    135.0,
    566.0,
    6.4,
    4.5,
    16.1,
    1.8
   ],
   "Extra Large": [
    101.0,
    209.0,
    876.0,
    9.8,
    7.1,
    24.6,
    2.8
   ],
   "Deep Pan": [
    76.0,
    171.0,
    717.0,
    7.9,
    5.9,
    21.1,
    2.0
   ],
   "Thin N Crispy": [
    51.0,
    116.0,
    487.0,
    5.5,
    5.4,
    10.9,
    1.8
   ],
   "Gluten Free": [
    61.0,
    135.0,
    567.0,
    5.7,
    5.3,
    14.9,
    1.6
   ],
   "Mini": [
    64.0,
    147.0,
    617.0,
    6.2,
    6.5,
    15.0,
    1.7
   ]
  }
 },
 {
  "name": "Godfather",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    65.0,
    134.0,
    559.0,
    5.5,
    4.7,
    15.8,
    1.4
   ],
   "Extra Large": [
    98.0,
    202.0,
    845.0,
    8.2,
    7.3,
    23.7,
    2.2
   ],
   "Deep Pan": [
    75.0,
    170.0,
    710.0,
    6.3,
    6.1,
    20.8,
    1.6
   ],
   "Thin N Crispy": [
    50.0,
    115.0,
    480.0,
    4.6,
    5.6,
    10.6,
    1.4
   ],
   "Gluten Free": [
    60.0,
    134.0,
    560.0,
    4.8,
    5.5,
    14.6,
    1.3
   ],
   "Mini": [
    62.0,
    168.0,
    703.0,
    6.1,
    6.8,
    19.8,
    1.9
   ]
  }
 },
 {
  "name": "Chicken Supreme",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    63.0,
    119.0,
    500.0,
    6.0,
    2.9,
    16.2,
    1.6
   ],
   "Extra Large": [
    96.0,
    179.0,
    751.0,
    8.9,
    4.4,
    24.3,
    2.5
   ],
   "Deep Pan": [
    74.0,
    155.0,
    651.0,
    6.8,
    4.2,
    21.2,
    1.8
   ],
   "Thin N Crispy": [
    49.0,
    100.0,
    420.0,
    5.1,
    3.7,
    11.1,
    1.6
   ],
   "Gluten Free": [
    59.0,
    119.0,
    500.0,
    5.4,
    3.7,
    15.0,
    1.5
   ],
   "Mini": [
    63.0,
    135.0,
    564.0,
    6.1,
    5.0,
    15.2,
    1.6
   ]
  }
 },
 {
  "name": "Butter Chicken",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    67.0,
    130.0,
    544.0,
    6.3,
    3.5,
    17.1,
    2.4
   ],
   "Extra Large": [
    101.0,
    195.0,
    817.0,
    9.4,
    5.2,
    25.7,
    3.6
   ],
   "Deep Pan": [
    78.0,
    166.0,
    695.0,
    7.1,
    4.8,
    22.2,
    2.6
   ],
   "Thin N Crispy": [
    52.0,
    111.0,
    465.0,
    5.4,
    4.3,
    12.0,
    2.4
   ],
   "Gluten Free": [
    62.0,
    130.0,
    545.0,
    5.6,
    4.3,
    15.9,
    2.2
   ],
   "Mini": [
    65.0,
    145.0,
    608.0,
    6.4,
    5.6,
    16.2,
    2.3
   ]
  }
 },
 {
  "name": "Spicy Peppy Paneer",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    63.0,
    138.0,
    578.0,
    5.6,
    5.3,
    16.8,
    2.3
   ],
   "Extra Large": [
    96.0,
    208.0,
    869.0,
    8.3,
    8.0,
    25.2,
    3.4
   ],
   "Deep Pan": [
    74.0,
    174.0,
    729.0,
    6.4,
    6.6,
    21.8,
    2.5
   ],
   "Thin N Crispy": [
    49.0,
    119.0,
    499.0,
    4.7,
    6.1,
    11.7,
    2.3
   ],
   "Gluten Free": [
    59.0,
    138.0,
    578.0,
    4.9,
    6.1,
    15.6,
    2.1
   ],
   "Mini": [
    62.0,
    152.0,
    638.0,
    5.5,
    7.4,
    15.8,
    2.2
   ]
  }
 },
 {
  "name": "Creamy Chicken and Cranberry",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    56.0,
    128.0,
    535.0,
    6.2,
    3.6,
    16.8,
    2.4
   ],
   "Extra Large": [
    84.0,
    192.0,
    803.0,
    9.2,
    5.5,
    25.1,
    3.6
   ],
   "Deep Pan": [
    67.0,
    164.0,
    686.0,
    7.0,
    5.0,
    21.8,
    2.6
   ],
   "Thin N Crispy": [
    41.0,
    109.0,
    455.0,
    5.2,
    4.4,
    11.6,
    2.4
   ],
   "Gluten Free": [
    51.0,
    128.0,
    535.0,
    5.5,
    4.4,
    15.6,
    2.3
   ],
   "Mini": [
    56.0,
    143.0,
    597.0,
    6.1,
    5.7,
    15.8,
    2.4
   ]
  }
 },
 {
  "name": "Mega Meatlovers",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    70.0,
    162.0,
    680.0,
    8.0,
    5.5,
    19.2,
    4.2
   ],
   "Extra Large": [
    106.0,
    245.0,
    1030.0,
    12.0,
    8.4,
    28.9,
    6.4
   ],
   "Deep Pan": [
    81.0,
    198.0,
    831.0,
    8.8,
    6.9,
    24.3,
    4.4
   ],
   "Thin N Crispy": [
    56.0,
    144.0,
    601.0,
    7.1,
    6.4,
    14.1,
    4.2
   ],
   "Gluten Free": [
    66.0,
    163.0,
    680.0,
    7.3,
    6.3,
    18.0,
    4.0
   ],
   "Mini": [
    70.0,
    176.0,
    737.0,
    7.8,
    7.5,
    18.5,
    4.3
   ]
  }
 },
 {
  "name": "Garlic Prawn",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    61.0,
    114.0,
    477.0,
    5.8,
    3.0,
    15.1,
    0.9
   ],
   "Extra Large": [
    91.0,
    172.0,
    718.0,
    8.7,
    4.6,
    22.7,
    1.4
   ],
   "Deep Pan": [
    72.0,
    150.0,
    628.0,
    6.6,
    4.3,
    20.2,
    1.1
   ],
   "Thin N Crispy": [
    46.0,
    95.0,
    398.0,
    4.9,
    3.8,
    10.0,
    0.9
   ],
   "Gluten Free": [
    46.0,
    114.0,
    477.0,
    5.1,
    3.8,
    13.9,
    0.7
   ],
   "Mini": [
    60.0,
    128.0,
    535.0,
    5.8,
    5.0,
    14.2,
    0.8
   ]
  }
 },
 {
  "name": "Chicken and Camembert",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    74.0,
    161.0,
    674.0,
    7.4,
    7.0,
    16.0,
    1.5
   ],
   "Extra Large": [
    112.0,
    242.0,
    1010.0,
    11.1,
    10.6,
    24.0,
    2.2
   ],
   "Deep Pan": [
    85.0,
    197.0,
    825.0,
    8.2,
    8.4,
    21.0,
    1.7
   ],
   "Thin N Crispy": [
    60.0,
    142.0,
    595.0,
    6.5,
    7.9,
    10.9,
    1.5
   ],
   "Gluten Free": [
    70.0,
    161.0,
    674.0,
    6.8,
    7.9,
    14.8,
    1.3
   ],
   "Mini": [
    74.0,
    176.0,
    737.0,
    7.4,
    9.2,
    15.1,
    1.5
   ]
  }
 },
 {
  "name": "Peri Peri Chicken",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    66.0,
    131.0,
    548.0,
    6.1,
    4.2,
    16.3,
    1.7
   ],
   "Extra Large": [
    100.0,
    196.0,
    821.0,
    9.0,
    6.3,
    24.4,
    2.6
   ],
   "Deep Pan": [
    77.0,
    167.0,
    699.0,
    6.9,
    5.5,
    21.3,
    1.9
   ],
   "Thin N Crispy": [
    52.0,
    112.0,
    469.0,
    5.1,
    5.0,
    11.2,
    1.7
   ],
   "Gluten Free": [
    62.0,
    131.0,
    548.0,
    5.4,
    5.0,
    15.1,
    1.6
   ],
   "Mini": [
    67.0,
    147.0,
    615.0,
    6.1,
    6.3,
    15.4,
    1.7
   ]
  }
 },
 {
  "name": "Apricot Chicken",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    66.0,
    127.0,
    530.0,
    6.0,
    2.9,
    17.8,
    3.0
   ],
   "Extra Large": [
    99.0,
    190.0,
    795.0,
    8.9,
    4.3,
    26.6,
    4.4
   ],
   "Deep Pan": [
    77.0,
    163.0,
    681.0,
    6.8,
    4.2,
    22.8,
    3.1
   ],
   "Thin N Crispy": [
    52.0,
    108.0,
    451.0,
    5.1,
    3.7,
    12.6,
    2.9
   ],
   "Gluten Free": [
    62.0,
    127.0,
    531.0,
    5.3,
    3.7,
    16.6,
    2.8
   ],
   "Mini": [
    68.0,
    143.0,
    599.0,
    6.1,
    5.0,
    16.9,
    3.0
   ]
  }
 },
 {
  "name": "The Lot",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    77.0,
    178.0,
    745.0,
    7.6,
    8.5,
    16.7,
    1.9
   ],
   "Extra Large": [
    118.0,
    270.0,
    1130.0,
    11.6,
    13.0,
    25.1,
    2.9
   ],
   "Deep Pan": [
    88.0,
    214.0,
    896.0,
    8.4,
    9.8,
    21.7,
    2.1
   ],
   "Thin N Crispy": [
    62.0,
    159.0,
    666.0,
    6.7,
    9.3,
    11.5,
    1.9
   ],
   "Gluten Free": [
    73.0,
    178.0,
    746.0,
    7.0,
    9.3,
    15.5,
    1.7
   ],
   "Mini": [
    52.0,
    124.0,
    518.0,
    5.6,
    7.4,
    8.2,
    1.1
   ]
  }
 },
 {
  "name": "Chicken Cranberry and Camembert",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    64.0,
    144.0,
    605.0,
    7.2,
    4.9,
    17.0,
    2.4
   ],
   "Extra Large": [
    96.0,
    217.0,
    908.0,
    10.7,
    7.5,
    25.5,
    3.5
   ],
   "Deep Pan": [
    75.0,
    181.0,
    756.0,
    8.0,
    6.3,
    22.1,
    2.5
   ],
   "Thin N Crispy": [
    50.0,
    126.0,
    526.0,
    6.2,
    5.8,
    11.9,
    2.3
   ],
   "Gluten Free": [
    60.0,
    145.0,
    605.0,
    6.5,
    5.7,
    15.8,
    2.2
   ],
   "Mini": [
    63.0,
    159.0,
    667.0,
    7.1,
    7.1,
    16.1,
    2.3
   ]
  }
 },
 {
  "name": "Chicken Bacon and Aioli",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    63.0,
    138.0,
    577.0,
    6.7,
    4.8,
    16.0,
    1.4
   ],
   "Extra Large": [
    95.0,
    207.0,
    866.0,
    9.9,
    7.3,
    23.9,
    2.2
   ],
   "Deep Pan": [
    74.0,
    174.0,
    728.0,
    7.5,
    6.2,
    21.0,
    1.6
   ],
   "Thin N Crispy": [
    49.0,
    119.0,
    498.0,
    5.8,
    5.7,
    10.8,
    1.4
   ],
   "Gluten Free": [
    59.0,
    138.0,
    578.0,
    6.0,
    5.6,
    14.8,
    1.3
   ],
   "Mini": [
    65.0,
    154.0,
    645.0,
    6.8,
    7.0,
    15.1,
    1.4
   ]
  }
 },
 {
  "name": "Wagyu Pepperoni",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    63.0,
    184.0,
    768.0,
    7.0,
    10.0,
    15.5,
    1.3
   ],
   "Extra Large": [
    96.0,
    278.0,
    1160.0,
    10.6,
    15.3,
    23.2,
    2.0
   ],
   "Deep Pan": [
    74.0,
    220.0,
    919.0,
    7.8,
    11.4,
    20.5,
    1.5
   ],
   "Thin N Crispy": [
    49.0,
    165.0,
    689.0,
    6.1,
    10.9,
    10.4,
    1.3
   ],
   "Gluten Free": [
    59.0,
    184.0,
    769.0,
    6.3,
    10.8,
    14.3,
    1.1
   ],
   "Mini": [
    63.0,
    196.0,
    819.0,
    6.8,
    11.9,
    14.6,
    1.3
   ]
  }
 },
 {
  "name": "Vegan Veg Trio",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    52.0,
    106.0,
    443.0,
    2.7,
    2.3,
    17.6,
    1.4
   ],
   "Extra Large": [
    79.0,
    159.0,
    665.0,
    4.0,
    3.5,
    26.4,
    2.2
   ],
   "Deep Pan": [
    63.0,
    142.0,
    594.0,
    3.6,
    3.6,
    22.7,
    1.6
   ],
   "Thin N Crispy": [
    38.0,
    84.0,
    350.0,
    3.5,
    3.0,
    10.1,
    1.2
   ],
   "Gluten Free": [
    48.0,
    106.0,
    443.0,
    2.0,
    3.1,
    16.4,
    1.3
   ],
   "Mini": [
    52.0,
    121.0,
    506.0,
    2.5,
    4.4,
    16.9,
    1.4
   ]
  }
 },
 {
  "name": "Vegan Vegorama",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    60.0,
    116.0,
    486.0,
    2.7,
    2.8,
    18.7,
    1.5
   ],
   "Extra Large": [
    92.0,
    176.0,
    735.0,
    4.1,
    4.3,
    28.0,
    2.3
   ],
   "Deep Pan": [
    71.0,
    152.0,
    637.0,
    3.5,
    4.2,
    23.7,
    1.7
   ],
   "Thin N Crispy": [
    46.0,
    97.0,
    407.0,
    1.8,
    3.7,
    13.6,
    1.5
   ],
   "Gluten Free": [
    56.0,
    116.0,
    487.0,
    2.1,
    3.6,
    17.5,
    1.3
   ],
   "Mini": [
    58.0,
    129.0,
    541.0,
    2.5,
    4.9,
    17.7,
    1.5
   ]
  }
 },
 {
  "name": "Mega Topped Ham and Cheese",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    78.0,
    251.0,
    1050.0,
    9.8,
    5.6,
    39.7,
    3.7
   ],
   "Deep Pan": [
    72.0,
    239.0,
    999.0,
    8.9,
    7.6,
    33.1,
    3.2
   ],
   "Thin N Crispy": [
    47.0,
    127.0,
    530.0,
    5.9,
    6.0,
    12.3,
    1.4
   ],
   "Gluten Free": [
    56.0,
    141.0,
    591.0,
    6.1,
    5.8,
    15.5,
    1.2
   ]
  }
 },
 {
  "name": "Mega Topped Hawaiian",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    90.0,
    261.0,
    1090.0,
    9.9,
    5.6,
    41.7,
    5.4
   ],
   "Deep Pan": [
    84.0,
    249.0,
    1040.0,
    8.9,
    7.6,
    35.2,
    4.9
   ],
   "Thin N Crispy": [
    60.0,
    137.0,
    571.0,
    6.0,
    6.0,
    14.3,
    3.1
   ],
   "Gluten Free": [
    69.0,
    151.0,
    633.0,
    6.1,
    5.8,
    17.5,
    2.9
   ]
  }
 },
 {
  "name": "Mega Topped BBQ Sausage and Onion",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    78.0,
    251.0,
    1050.0,
    9.2,
    5.3,
    41.0,
    5.0
   ],
   "Deep Pan": [
    72.0,
    239.0,
    999.0,
    8.3,
    7.3,
    34.4,
    4.5
   ],
   "Thin N Crispy": [
    47.0,
    126.0,
    529.0,
    5.3,
    5.7,
    13.5,
    2.7
   ],
   "Gluten Free": [
    56.0,
    141.0,
    591.0,
    5.5,
    5.5,
    16.8,
    2.5
   ]
  }
 },
 {
  "name": "Mega Topped Beef and Onion",
  "slices": 8,
  "crusts": {
   "Classic Crust": [
    61.0,
    138.0,
    580.0,
    6.7,
    4.3,
    17.1,
    2.5
   ],
   "Deep Pan": [
    72.0,
    175.0,
    731.0,
    7.5,
    5.7,
    22.1,
    2.7
   ],
   "Thin N Crispy": [
    46.0,
    120.0,
    500.0,
    5.8,
    5.2,
    11.9,
    2.5
   ],
   "Gluten Free": [
    56.0,
    139.0,
    580.0,
    6.0,
    5.1,
    15.9,
    2.3
   ]
  }
 }
]
