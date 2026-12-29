# Where the vehicle numbers come from

The comment beside a number in this folder says how far to trust it.

| Mark | Meaning |
|---|---|
| M | Published by the maker |
| R | From a sales listing or review |
| E | Our estimate, worked out from other figures |
| G | Our guess, a starting value tuned by feel |

A second mark names the group of sources: `C` cars, `T` two-wheelers, `W` three-wheelers,
`B` buses, `G4` lorries and goods carriers. `S17` and the like number one source in that group.
The source notes themselves are not part of this repository. "Rule 96" is rule 96 of the Central
Motor Vehicles Rules, 1989, which sets stopping distances.

No figure has been checked against a real vehicle. Change one only with a source, or mark it `G`.
`tests/sim/vehicle/published.ts` holds the outside figures the data is compared with.
