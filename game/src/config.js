// EMBERLINE GP — static configuration: track shape, cars, race rules.
// Nothing here is loaded from the network; every value is baked in.
export const WORLD = { width: 3200, height: 2100 };

export const RACE = {
  laps: 3,
  rivals: 5,
  countdownMs: 3000,
  // km/h shown = speedPxPerSec * this factor
  kmhFactor: 0.45,
};

// Emberline Circuit: control points of the closed centreline, clockwise.
// A long main straight, a sweeping right-hander, an S-curve up top and a
// tight hairpin on the left — corners that reward braking early.
export const TRACK_POINTS = [
  [520, 1620], [1250, 1720], [2100, 1680], [2680, 1450],
  [2880, 1050], [2820, 620], [2350, 380], [1780, 330],
  [1380, 470], [1050, 360], [620, 480], [380, 820],
  [330, 1180], [430, 1460],
];

export const TRACK = {
  halfWidth: 92,      // asphalt half-width in px
  shoulder: 26,       // runoff strip beyond the asphalt
  sampleStep: 6,      // px between spline samples
};

export const CARS = [
  {
    id: 'comet', name: 'Comet S', color: '#ffcf3d', dark: '#c78d00',
    topSpeed: 640, accel: 420, grip: 3.4, steer: 2.6,
    blurb: 'Balanced — quick everywhere, forgiving in the hairpin.',
  },
  {
    id: 'falcon', name: 'Falcon GT', color: '#ff4d4d', dark: '#a11f1f',
    topSpeed: 700, accel: 380, grip: 3.0, steer: 2.4,
    blurb: 'Fastest on the straight, slides wide if you brake late.',
  },
  {
    id: 'vortex', name: 'Vortex R', color: '#3da5ff', dark: '#155a9e',
    topSpeed: 610, accel: 470, grip: 3.9, steer: 2.9,
    blurb: 'Grips and turns — slowest flat out, quickest through the S.',
  },
];

export const RIVAL_DEFS = [
  { name: 'Mara', color: '#ff7ad9', dark: '#a32e7d', skill: 0.97 },
  { name: 'Kito', color: '#7dff6a', dark: '#2f8f22', skill: 0.94 },
  { name: 'Iris', color: '#b78cff', dark: '#5d34a8', skill: 0.91 },
  { name: 'Bram', color: '#ff8a3d', dark: '#a34d12', skill: 0.88 },
  { name: 'Sana', color: '#e8e8e8', dark: '#8a8a8a', skill: 0.85 },
];

// Boost pads sit on the straights, at these fractions of a lap.
export const BOOST_FRACTIONS = [0.16, 0.52, 0.83];
export const BOOST_MS = 1300;
