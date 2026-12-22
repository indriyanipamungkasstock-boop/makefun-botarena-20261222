// BotArena boot: start the app, or stage one screenshot scene.
// ?shot=arena|replay|leaderboard|compare (with &seed=N) stages that scene
// instead of the interactive app, paints it twice and sets
// window.__shotReady so a screenshot runner knows the frame is settled.
import { initApp } from './app.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

if (shot) {
  initApp();
  stageShot(shot, params);
  let painted = 0;
  (function paint() {
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }());
  requestAnimationFrame(paint);
} else {
  initApp();
}
