// BotArena app: five screens driven by the real duel engine — Arena (live
// duel), Replay (step through a finished duel), Leaderboard (round-robin),
// Compare (two bot versions, same tasks) and Developer (bot interface,
// duel-log JSON export and import). No network requests, no storage writes
// beyond a download the user asks for.
import { simulateDuel, runLeaderboard, compareVersions, allPlays, ORDER_COUNT, CAPACITY_START, COST_PER_UNIT } from './engine.js';
import { BOTS, ALL_BOTS, botById, TaktikV1, TaktikV2 } from './bots.js';

const $ = (id) => document.getElementById(id);
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const state = {
  screen: 'arena',
  arenaDuel: null,
  arenaCursor: 0,
  arenaTimer: null,
  arenaSpeed: 650,
  replayDuel: null,
  replayCursor: 0,
  leaderboard: null,
  comparison: null,
};

function botOptions(selectedId) {
  return BOTS.map((bot) => `<option value="${bot.id}"${bot.id === selectedId ? ' selected' : ''}>${esc(bot.name)}</option>`).join('');
}

function switchScreen(name) {
  state.screen = name;
  document.querySelectorAll('.navbtn').forEach((btn) => btn.classList.toggle('active', btn.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((section) => section.classList.toggle('hidden', section.id !== `screen-${name}`));
}

function capacityBar(capacity) {
  const pct = Math.max(0, Math.round((capacity / CAPACITY_START) * 100));
  return `<div class="capbar"><div class="capfill" style="width:${pct}%"></div><span>${capacity} / ${CAPACITY_START}</span></div>`;
}

function scoreboardHTML(duel, cursor) {
  const plays = duel ? allPlays(duel) : [];
  const shown = cursor === 0 ? null : plays[cursor - 1];
  const capA = shown ? (shown.leg === 1 ? shown.capSeat0 : shown.capSeat1) : CAPACITY_START;
  const capB = shown ? (shown.leg === 1 ? shown.capSeat1 : shown.capSeat0) : CAPACITY_START;
  // Scores after `cursor` plays: leg 1 counts toward the named bots directly,
  // leg 2 is swapped, so track totals from the plays themselves.
  let scoreA = 0;
  let scoreB = 0;
  for (let i = 0; i < cursor; i += 1) {
    const p = plays[i];
    if (p.winnerSeat === null) continue;
    const winnerIsA = (p.leg === 1 && p.winnerSeat === 0) || (p.leg === 2 && p.winnerSeat === 1);
    if (winnerIsA) scoreA += p.profit; else scoreB += p.profit;
  }
  const botA = botById(duel.botA);
  const botB = botById(duel.botB);
  return `
    <div class="botcard" style="--bot:${botA.color}">
      <div class="botname"><span class="dot"></span>${esc(botA.name)}</div>
      <div class="botscore">${scoreA}</div>
      <div class="botcap">capacity ${capacityBar(capA)}</div>
      <div class="bottag">${esc(botA.tagline)}</div>
    </div>
    <div class="vs">VS</div>
    <div class="botcard" style="--bot:${botB.color}">
      <div class="botname"><span class="dot"></span>${esc(botB.name)}</div>
      <div class="botscore">${scoreB}</div>
      <div class="botcap">capacity ${capacityBar(capB)}</div>
      <div class="bottag">${esc(botB.tagline)}</div>
    </div>`;
}

function orderTableHTML(duel, cursor, seatNames) {
  if (!duel) return '<p class="hint">Start a duel to see its orders.</p>';
  const plays = allPlays(duel);
  const rows = plays.map((play, i) => {
    const cls = i === cursor ? 'current' : i < cursor ? 'done' : 'future';
    const winner = play.winnerSeat === null ? '— nobody' : esc(seatNames[play.leg - 1][play.winnerSeat]);
    return `<tr class="${cls}">
      <td>L${play.leg}</td><td>#${play.order}</td><td>${play.size}u</td><td>${play.ceiling}</td>
      <td>${play.bidSeat0 ?? 'pass'}</td><td>${play.bidSeat1 ?? 'pass'}</td>
      <td>${winner}</td><td>${play.winnerSeat === null ? '—' : `+${play.profit}`}</td>
      <td>${play.capSeat0}</td><td>${play.capSeat1}</td>
      <td>${play.scoreSeat0}</td><td>${play.scoreSeat1}</td>
    </tr>`;
  }).join('');
  return `<p class="hint">Bids, capacity and scores are per seat: seat A is ${esc(seatNames[0][0])} in leg 1 and ${esc(seatNames[1][0])} in leg 2 (seats swap).</p>
  <table class="orders">
    <thead><tr><th>Leg</th><th>Order</th><th>Size</th><th>Ceil</th><th>Bid seat A</th><th>Bid seat B</th><th>Winner</th><th>Profit</th><th>Cap A</th><th>Cap B</th><th>Score A</th><th>Score B</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function seatNamesFor(duel) {
  return [
    [duel.botAName, duel.botBName],
    [duel.botBName, duel.botAName],
  ];
}

function currentOrderHTML(duel, cursor) {
  if (!duel) return '<p class="hint">Pick two bots and a seed, then start a duel.</p>';
  const plays = allPlays(duel);
  if (cursor >= plays.length) {
    const result = duel.winner === 'draw'
      ? `Draw — ${duel.totalA} : ${duel.totalB}`
      : `${esc(duel.winnerName)} wins the duel — ${duel.totalA} : ${duel.totalB}`;
    return `<div class="result">${result}</div>
      <p class="hint">Both legs are done. Open the Replay screen to step through any order again, or start a new duel.</p>`;
  }
  const play = plays[cursor];
  const names = seatNamesFor(duel)[play.leg - 1];
  const winner = play.winnerSeat === null ? 'Nobody' : names[play.winnerSeat];
  return `<div class="ordercard">
    <div class="orderhead">Leg ${play.leg} · Order #${play.order} of ${ORDER_COUNT}</div>
    <div class="ordergrid">
      <div><span>Size</span><b>${play.size} capacity units</b></div>
      <div><span>Price ceiling</span><b>${play.ceiling} points</b></div>
      <div><span>Cost</span><b>${play.cost} points (${COST_PER_UNIT}/unit)</b></div>
      <div><span>${esc(names[0])} bids</span><b>${play.bidSeat0 ?? 'pass'}${play.validSeat0 ? '' : ' (invalid)'}</b></div>
      <div><span>${esc(names[1])} bids</span><b>${play.bidSeat1 ?? 'pass'}${play.validSeat1 ? '' : ' (invalid)'}</b></div>
      <div><span>Winner</span><b>${esc(winner)}${play.winnerSeat === null ? '' : ` (+${play.profit})`}</b></div>
    </div>
    <div class="why"><b>Why:</b> ${esc(play.reason)}</div>
  </div>`;
}

function seedBannerHTML(duel) {
  if (!duel) return '';
  return `<div class="seedbanner">SEED ${duel.seed} &nbsp;·&nbsp; LOG #${duel.hash}</div>`;
}

// ---- Arena ----

function renderArena() {
  const duel = state.arenaDuel;
  $('arena-seedline').innerHTML = seedBannerHTML(duel);
  $('arena-scoreboard').innerHTML = duel ? scoreboardHTML(duel, state.arenaCursor) : '<p class="hint">No duel yet — pick two bots and press Start duel.</p>';
  $('arena-current').innerHTML = currentOrderHTML(duel, state.arenaCursor);
  $('arena-table').innerHTML = duel ? orderTableHTML(duel, state.arenaCursor, seatNamesFor(duel)) : '';
  $('arena-progress').textContent = duel ? `Play ${Math.min(state.arenaCursor, 60)} / 60` : 'No duel';
  $('arena-playbtn').textContent = state.arenaTimer ? '⏸ Pause' : '▶ Play';
  const currentRow = document.querySelector('#arena-table tr.current');
  // Scroll the table's own container, never the page: the seed banner and
  // scoreboard must stay visible at the top of the screen.
  if (currentRow) {
    const wrap = currentRow.closest('.tablewrap');
    if (wrap) wrap.scrollTop = Math.max(0, currentRow.offsetTop - wrap.clientHeight / 2);
  }
}

function stopArenaTimer() {
  if (state.arenaTimer) { clearInterval(state.arenaTimer); state.arenaTimer = null; }
}

function startArenaDuel(botAId, botBId, seed) {
  stopArenaTimer();
  state.arenaDuel = simulateDuel(botById(botAId), botById(botBId), seed);
  state.arenaCursor = 0;
  renderArena();
}

function arenaStep(delta) {
  const duel = state.arenaDuel;
  if (!duel) return;
  state.arenaCursor = Math.max(0, Math.min(60, state.arenaCursor + delta));
  if (state.arenaCursor >= 60) stopArenaTimer();
  renderArena();
}

// ---- Replay ----

function renderReplay() {
  const duel = state.replayDuel;
  $('replay-seedline').innerHTML = seedBannerHTML(duel);
  $('replay-scoreboard').innerHTML = duel ? scoreboardHTML(duel, state.replayCursor) : '<p class="hint">Load a duel to replay it order by order.</p>';
  $('replay-current').innerHTML = currentOrderHTML(duel, state.replayCursor);
  $('replay-table').innerHTML = duel ? orderTableHTML(duel, state.replayCursor, seatNamesFor(duel)) : '';
  $('replay-progress').textContent = duel ? `Order ${Math.min(state.replayCursor, 60)} / 60` : 'No duel loaded';
  const currentRow = document.querySelector('#replay-table tr.current');
  // Scroll the table's own container, never the page: the seed banner and
  // scoreboard must stay visible at the top of the screen.
  if (currentRow) {
    const wrap = currentRow.closest('.tablewrap');
    if (wrap) wrap.scrollTop = Math.max(0, currentRow.offsetTop - wrap.clientHeight / 2);
  }
}

function loadReplayDuel(botAId, botBId, seed) {
  state.replayDuel = simulateDuel(botById(botAId), botById(botBId), seed);
  state.replayCursor = 0;
  renderReplay();
}

function replayStep(delta) {
  if (!state.replayDuel) return;
  state.replayCursor = Math.max(0, Math.min(60, state.replayCursor + delta));
  renderReplay();
}

// ---- Leaderboard ----

function renderLeaderboard() {
  const board = state.leaderboard;
  if (!board) {
    $('leaderboard-table').innerHTML = '<p class="hint">Press “Run round-robin” — every pair of bots plays both seat orders on fixed seeds.</p>';
    return;
  }
  const rows = board.table.map((row, i) => `<tr>
    <td>${i + 1}</td><td><span class="dot" style="background:${row.bot.color}"></span> ${esc(row.bot.name)}</td>
    <td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td><td><b>${row.points}</b></td>
    <td>${row.avgScore.toFixed(1)}</td><td>${row.scoreFor} : ${row.scoreAgainst}</td>
  </tr>`).join('');
  const duels = board.duels.map((duel) => `<tr>
    <td>${esc(duel.botAName)} vs ${esc(duel.botBName)}</td><td>seed ${duel.seed}</td>
    <td>${duel.totalA} : ${duel.totalB}</td><td>${duel.winner === 'draw' ? 'Draw' : esc(duel.winnerName)}</td>
  </tr>`).join('');
  $('leaderboard-table').innerHTML = `
    <table class="board"><thead><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>For : Against</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p class="hint">3 points per win, 1 per draw. ${board.duels.length} duels, every pair in both seat orders, seeds fixed so the table is reproducible.</p>
    <h3>All duels</h3>
    <table class="board"><thead><tr><th>Duel</th><th>Seed</th><th>Score</th><th>Winner</th></tr></thead><tbody>${duels}</tbody></table>`;
}

// ---- Compare ----

function renderComparison() {
  const comp = state.comparison;
  if (!comp) {
    $('compare-table').innerHTML = '<p class="hint">Press “Run comparison” — Taktik v1 and v2 each face Sprint, Marge and Zufall-fix on seeds 101, 202 and 303, in both seat orders.</p>';
    return;
  }
  const summary = comp.perOpponent.map((row) => {
    const winsX = row.duelsX.filter((d) => (d.botA === comp.versionX.id ? d.winner === 'A' : d.winner === 'B')).length;
    const winsY = row.duelsY.filter((d) => (d.botA === comp.versionY.id ? d.winner === 'A' : d.winner === 'B')).length;
    const diff = row.totalY - row.totalX;
    return `<tr><td>${esc(row.opponent.name)}</td><td>${row.totalX}</td><td>${row.totalY}</td>
      <td><b>${diff >= 0 ? '+' : ''}${diff}</b></td><td>${winsX} : ${winsY}</td></tr>`;
  }).join('');
  const totalX = comp.perOpponent.reduce((s, r) => s + r.totalX, 0);
  const totalY = comp.perOpponent.reduce((s, r) => s + r.totalY, 0);
  const changed = comp.changedOrders.slice(0, 20).map((c) => `<tr>
    <td>${esc(c.opponent)} · seed ${c.seed} · ${esc(c.seatOrder)}</td>
    <td>Leg ${c.leg} · Order #${c.order} (${c.size}u, ceiling ${c.ceiling})</td>
    <td>${esc(c.winnerX)} (bid ${c.bidX ?? 'pass'})</td><td>${esc(c.winnerY)} (bid ${c.bidY ?? 'pass'})</td>
  </tr>`).join('');
  $('compare-table').innerHTML = `
    <h3>${esc(comp.versionX.name)} vs ${esc(comp.versionY.name)} — total score across ${comp.perOpponent.length * comp.seeds.length * 2} duels each</h3>
    <table class="board"><thead><tr><th>Opponent</th><th>${esc(comp.versionX.name)} total</th><th>${esc(comp.versionY.name)} total</th><th>Difference</th><th>Duels won (X : Y, of 6 each)</th></tr></thead>
    <tbody>${summary}
    <tr class="totalrow"><td>All opponents</td><td>${totalX}</td><td>${totalY}</td><td><b>${totalY - totalX >= 0 ? '+' : ''}${totalY - totalX}</b></td><td></td></tr>
    </tbody></table>
    <p class="hint">${totalY > totalX ? `${esc(comp.versionY.name)} scores ${totalY - totalX} points more than ${esc(comp.versionX.name)} on identical tasks.` : totalX > totalY ? `${esc(comp.versionX.name)} scores ${totalX - totalY} points more than ${esc(comp.versionY.name)} on identical tasks.` : 'The two versions tie on identical tasks.'}</p>
    <h3>Orders where the result changed (${comp.changedOrders.length}${comp.changedOrders.length > 20 ? ` — showing the first 20` : ''})</h3>
    ${comp.changedOrders.length === 0
      ? '<p class="hint">No order changed winner between the two versions.</p>'
      : `<table class="board"><thead><tr><th>Duel</th><th>Order</th><th>Winner under ${esc(comp.versionX.name)}</th><th>Winner under ${esc(comp.versionY.name)}</th></tr></thead><tbody>${changed}</tbody></table>`}`;
}

// ---- Developer: duel-log export / import ----

/** The bot interface, shown on the Developer screen and used by every bot. */
export const BOT_INTERFACE = `// A bot is a function: bid(state, rng) -> integer bid or null (pass)
//   state = { seed, leg, orderIndex, size, ceiling, cost, capacity,
//             ordersLeft, myScore, oppScore, seat }
//   rng   = a seeded random stream (deterministic per duel)
// A bid is valid only when it is above cost (3 points per capacity unit),
// not above the price ceiling, and the bot has enough capacity left.
// The lowest valid bid wins the order; on equal bids seat A has priority.
function myBot(state, rng) {
  if (state.ceiling <= state.cost) return null; // cannot profit
  if (state.size > state.capacity) return null; // cannot carry it
  return state.cost + 1; // lowest valid bid — the Sprint play
}`;

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCurrentLog() {
  const duel = state.replayDuel ?? state.arenaDuel;
  if (!duel) { $('dev-status').textContent = 'No duel to export yet — start or load one first.'; return; }
  downloadJson(`botarena-duel-seed-${duel.seed}.json`, duel);
  $('dev-status').textContent = `Exported the full duel log for seed ${duel.seed} (hash #${duel.hash}).`;
  $('dev-log').value = JSON.stringify(duel, null, 2);
}

function importLogFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const duel = JSON.parse(String(reader.result));
      if (!duel || !Array.isArray(duel.legs) || duel.legs.length !== 2 || typeof duel.seed !== 'number') {
        throw new Error('not a BotArena duel log');
      }
      state.replayDuel = duel;
      state.replayCursor = 0;
      $('dev-status').textContent = `Imported duel log: seed ${duel.seed}, ${esc(duel.botAName ?? '')} vs ${esc(duel.botBName ?? '')}, hash #${duel.hash ?? '?'}. Open the Replay screen to step through it.`;
      $('dev-log').value = JSON.stringify(duel, null, 2);
      switchScreen('replay');
      renderReplay();
    } catch {
      $('dev-status').textContent = 'That file is not a BotArena duel log (JSON with seed and two legs).';
    }
  };
  reader.readAsText(file);
}

// ---- Boot ----

export function initApp() {
  $('bot-a').innerHTML = botOptions('sprint');
  $('bot-b').innerHTML = botOptions('marge');
  $('replay-a').innerHTML = botOptions('sprint');
  $('replay-b').innerHTML = botOptions('taktik-v1');
  $('seed').value = '421337';
  $('replay-seed').value = '421337';

  document.querySelectorAll('.navbtn').forEach((btn) => btn.addEventListener('click', () => switchScreen(btn.dataset.screen)));

  $('start-duel').addEventListener('click', () => {
    const seed = Number.parseInt($('seed').value, 10);
    startArenaDuel($('bot-a').value, $('bot-b').value, Number.isInteger(seed) ? seed : 421337);
  });
  $('arena-playbtn').addEventListener('click', () => {
    if (!state.arenaDuel) return;
    if (state.arenaTimer) { stopArenaTimer(); renderArena(); return; }
    if (state.arenaCursor >= 60) state.arenaCursor = 0;
    state.arenaTimer = setInterval(() => arenaStep(1), state.arenaSpeed);
    renderArena();
  });
  $('arena-prev').addEventListener('click', () => arenaStep(-1));
  $('arena-next').addEventListener('click', () => arenaStep(1));
  $('arena-first').addEventListener('click', () => { stopArenaTimer(); state.arenaCursor = 0; renderArena(); });
  $('arena-last').addEventListener('click', () => { stopArenaTimer(); state.arenaCursor = 60; renderArena(); });
  $('arena-speed').addEventListener('change', (event) => {
    state.arenaSpeed = Number(event.target.value);
    if (state.arenaTimer) {
      stopArenaTimer();
      state.arenaTimer = setInterval(() => arenaStep(1), state.arenaSpeed);
    }
  });

  $('load-replay').addEventListener('click', () => {
    const seed = Number.parseInt($('replay-seed').value, 10);
    loadReplayDuel($('replay-a').value, $('replay-b').value, Number.isInteger(seed) ? seed : 421337);
  });
  $('replay-prev').addEventListener('click', () => replayStep(-1));
  $('replay-next').addEventListener('click', () => replayStep(1));
  $('replay-first').addEventListener('click', () => { state.replayCursor = 0; renderReplay(); });
  $('replay-last').addEventListener('click', () => { state.replayCursor = 60; renderReplay(); });

  $('run-leaderboard').addEventListener('click', () => {
    state.leaderboard = runLeaderboard(BOTS);
    renderLeaderboard();
  });
  $('run-compare').addEventListener('click', () => {
    state.comparison = compareVersions(TaktikV1, TaktikV2, [botById('sprint'), botById('marge'), botById('zufall-fix')]);
    renderComparison();
  });

  $('export-log').addEventListener('click', exportCurrentLog);
  $('import-log').addEventListener('change', (event) => {
    if (event.target.files && event.target.files[0]) importLogFile(event.target.files[0]);
    event.target.value = '';
  });
  $('dev-interface').textContent = BOT_INTERFACE;
  $('dev-log').value = '';

  renderArena();
  renderReplay();
  renderLeaderboard();
  renderComparison();
  switchScreen('arena');
}

// Exposed for the screenshot stager and for tests in the page.
export const appState = state;
export { startArenaDuel, loadReplayDuel, renderArena, renderReplay };
