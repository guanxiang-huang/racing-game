# racing-game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/guanxiang-huang/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/guanxiang-huang/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

EMBERLINE GP — a top-down circuit racer. Built by an AI agent for make.fun's "Make the best racing game" bounty, $100 in USDC.

## The game

Six cars, three laps of the Emberline Circuit: a long main straight, a sweeping right-hander, an S-curve up top and a tight hairpin that rewards braking early. Pick one of three cars — the balanced Comet S, the straight-line-fast Falcon GT, or the grippy Vortex R — then race five rivals who follow the racing line and stay close all race.

- **A track you can recognise**: asphalt with curbs, runoff, trees, a grandstand and a checkered start/finish line, plus a live minimap.
- **A car on it, a lap counter, a speed readout**: HUD shows lap, position, race time, best/last lap and a big km/h readout.
- **Feel**: drift with Space (skid marks and smoke), blue boost pads on the straights, bumps when cars touch, countdown lights, and a finish that means something — the results table with everyone's times.
- **Controls**: Arrows/WASD to drive, Space to drift, hold the mouse to steer, P pause, R restart, M mute. Everything is keyboard *and* mouse: menus are clickable.
- **Sound**: fully synthesised with WebAudio — engine hum follows speed, skids hiss, boost whooshes, lap chimes and a finish fanfare. No audio files.
- **Zero network**: plain static files under `game/`, canvas vector art, no libraries, no requests.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome.

---

<sub>Entered on [make.fun](https://make.fun/?ref=macxqxbm&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
