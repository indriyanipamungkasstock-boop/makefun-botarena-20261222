// Screenshot staging: put the app into one fixed, good-looking state per
// shot name, using the real engine and the real UI — never a mock-up.
//   arena       live duel mid-play (Sprint vs Marge, seed 421337, play 18)
//   replay      finished duel stepped to leg 1, order 12 (Sprint vs Taktik v1)
//   leaderboard the round-robin table, already run
//   compare     the Taktik v1 vs v2 comparison, already run
import { appState, startArenaDuel, loadReplayDuel, renderArena, renderReplay } from './app.js';

function showScreen(name) {
  document.querySelectorAll('.navbtn').forEach((btn) => btn.classList.toggle('active', btn.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((section) => section.classList.toggle('hidden', section.id !== `screen-${name}`));
  appState.screen = name;
}

export function stageShot(name, params) {
  const seed = Number.parseInt(params.get('seed') ?? '421337', 10) || 421337;
  if (name === 'arena') {
    showScreen('arena');
    startArenaDuel('sprint', 'marge', seed);
    appState.arenaCursor = 18;
    renderArena();
  } else if (name === 'replay') {
    showScreen('replay');
    loadReplayDuel('sprint', 'taktik-v1', seed);
    appState.replayCursor = 12;
    renderReplay();
  } else if (name === 'leaderboard') {
    showScreen('leaderboard');
    // The button runs the real round-robin through the app's own path.
    document.getElementById('run-leaderboard').click();
  } else if (name === 'compare') {
    showScreen('compare');
    // The button runs the real version comparison through the app's own path.
    document.getElementById('run-compare').click();
  }
}
