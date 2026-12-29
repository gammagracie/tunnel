// ─────────────────────────────────────────────────────────────────────────
// THE RIDE. This array *is* the experience — an ordered loop of segments.
//
// To add a new room/path/experience:
//   1. Create js/segments/your-room.js exporting a factory like the others:
//        export default function yourRoom(opts) {
//          return { id, name, length, env: {...}, audio: {...},
//                   build() { return { group, update(t, dt, camZ) {...} } } }
//        }
//   2. Import it below and splice it into the array anywhere.
// The engine handles placement, fog/sky/audio crossfades and looping.
// (See README.md for the full segment contract.)
// ─────────────────────────────────────────────────────────────────────────
import openAir from './openair.js';
import neon from './neon.js';
import mirror from './mirror.js';
import liquid from './liquid.js';
import cathedral from './cathedral.js';
import cosmos from './cosmos.js';
import jungle from './jungle.js';
import stargate from './stargate.js';
import gallery from './gallery.js';
import mars from './mars.js';
import marsvista from './marsvista.js';
import paradise from './paradise.js';
import sagrada from './sagrada.js';
import wtc from './wtc.js';
import thames from './thames.js';
import costabrava from './costabrava.js';

export const ride = [
  openAir({ length: 240, variant: 'coast', seed: 7 }),
  neon({ length: 210 }),
  openAir({ length: 150, variant: 'forest', seed: 19 }),
  jungle({ length: 230 }),
  mirror({ length: 200 }),
  liquid({ length: 220 }),
  cosmos({ length: 230 }),
  stargate({ length: 240 }),
  mars({ length: 250 }),
  openAir({ length: 150, variant: 'coast', seed: 31 }),
  gallery(),                       // length auto-sizes to the artwork list
  cathedral({ length: 240 }),
];

// ─────────────────────────────────────────────────────────────────────────
// SPURS — arteries branching off the main loop. Approaching the end of the
// `after` segment (index into `ride`), a hint appears; LOOK toward `side`
// as you cross the boundary to take the branch. The spur plays its line of
// segments, then rejoins the loop at the start of the `rejoin` segment.
// Add a new artery: build its segment(s), add one entry here.
// (A wayfinding map is planned — these labels will become its stations.)
// ─────────────────────────────────────────────────────────────────────────
export const spurs = [
  { after: 1, rejoin: 2, side: 'right', label: 'One World Observatory',
    line: [wtc({ length: 300 })] },                     // off the neon tunnel
  { after: 3, rejoin: 4, side: 'left', label: 'Pastel Paradise',
    line: [paradise({ length: 320 })] },                // off the jungle
  { after: 5, rejoin: 6, side: 'right', label: 'Sagrada Família',
    line: [sagrada({ length: 240 })] },                 // off the liquid hall
  { after: 8, rejoin: 9, side: 'left', label: 'Polar Mars',
    line: [marsvista({ length: 240 })] },               // off Mars Overlook
  { after: 9, rejoin: 10, side: 'left', label: 'Costa Brava',
    line: [costabrava({ length: 780 })] },              // off the second Coast
  { after: 10, rejoin: 11, side: 'right', label: 'The Thames',
    line: [thames({ length: 700 })] },                  // off the Night Gallery
];
