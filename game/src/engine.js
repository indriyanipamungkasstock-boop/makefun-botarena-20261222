// BotArena duel engine: deterministic sealed-bid delivery-order duels.
// Pure logic, no DOM and no network: the same seed and the same two bots
// always produce exactly the same duel log.
//
// A duel has exactly 30 delivery orders. Each order needs 1 to 5 capacity
// units and pays at most 8 to 28 points. Each bot starts with 24 capacity
// units. On every order both bots see the order size, the price ceiling and
// their own remaining capacity, then each submits one hidden integer bid or
// passes. A bid is valid only when it is above the bot's cost (3 points per
// capacity unit), not above the price ceiling, and the bot has enough capacity
// left. The lowest valid bid wins the order; on equal bids the bot in seat 0
// (the first-listed bot of that leg) has priority. The winner spends the
// capacity and earns its bid minus its cost. The same 30 orders are played
// twice with the seats swapped, each bot starting again with 24 units. The
// higher total score wins the duel; equal totals are a draw. An order with no
// valid bid goes to nobody.

export const ORDER_COUNT = 30;
export const CAPACITY_START = 24;
export const COST_PER_UNIT = 3;
export const CEILING_MIN = 8;
export const CEILING_MAX = 28;

/** mulberry32: a small deterministic PRNG seeded from one integer. */
export function createRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit hash, rendered as 8 lowercase hex characters. */
export function hashString(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (`0000000${(hash >>> 0).toString(16)}`).slice(-8);
}

/** The 30 orders of a duel, generated deterministically from the seed. */
export function generateOrders(seed) {
  const rng = createRng(seed);
  const orders = [];
  for (let index = 0; index < ORDER_COUNT; index += 1) {
    orders.push({
      index: index + 1,
      size: 1 + Math.floor(rng() * 5),
      ceiling: CEILING_MIN + Math.floor(rng() * (CEILING_MAX - CEILING_MIN + 1)),
    });
  }
  return orders;
}

/**
 * Check one bid against the rules. Returns { valid, reason }: reason names
 * why a bid was rejected, so the replay can explain every lost order.
 */
export function validateBid(bid, order, capacity) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'bid is not a whole number' };
  const cost = COST_PER_UNIT * order.size;
  if (bid <= cost) return { valid: false, reason: `bid ${bid} is not above cost ${cost}` };
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} is above ceiling ${order.ceiling}` };
  if (order.size > capacity) return { valid: false, reason: `needs ${order.size} capacity, only ${capacity} left` };
  return { valid: true, reason: '' };
}

/** The visible state a bot receives before it bids on one order. */
export function visibleState({ seed, leg, order, capacity, ordersLeft, myScore, oppScore, seat }) {
  return {
    seed,
    leg: leg + 1,
    orderIndex: order.index,
    size: order.size,
    ceiling: order.ceiling,
    cost: COST_PER_UNIT * order.size,
    capacity,
    ordersLeft,
    myScore,
    oppScore,
    seat,
  };
}

/**
 * Play one leg (the 30 orders, one seat order) and return its plays.
 * seat0Bot bids first in the log; seat 0 has priority on equal bids.
 */
function playLeg(orders, seat0Bot, seat1Bot, seed, leg) {
  const cap = [CAPACITY_START, CAPACITY_START];
  const score = [0, 0];
  const plays = [];
  const bots = [seat0Bot, seat1Bot];
  // One seeded random stream per bot per leg: Zufall-fix draws from it in
  // order, so the same seed always replays the same "random" bids.
  const rngs = bots.map((bot, seat) => createRng(
    (seed ^ parseInt(hashString(bot.id), 16) ^ (leg * 0x9e3779b9) ^ (seat * 0x85ebca6b)) >>> 0,
  ));
  for (let i = 0; i < orders.length; i += 1) {
    const order = orders[i];
    const ordersLeft = orders.length - i;
    const bids = [null, null];
    const checks = [null, null];
    for (let seat = 0; seat < 2; seat += 1) {
      const state = visibleState({
        seed, leg, order, capacity: cap[seat], ordersLeft,
        myScore: score[seat], oppScore: score[1 - seat], seat,
      });
      let bid = null;
      try {
        bid = bots[seat].bid(state, rngs[seat]);
      } catch {
        bid = null;
      }
      bids[seat] = bid;
      checks[seat] = validateBid(bid, order, cap[seat]);
    }
    let winnerSeat = null;
    let reason = '';
    if (checks[0].valid && checks[1].valid) {
      if (bids[0] < bids[1]) { winnerSeat = 0; reason = `lowest valid bid wins (${bids[0]} < ${bids[1]})`; }
      else if (bids[1] < bids[0]) { winnerSeat = 1; reason = `lowest valid bid wins (${bids[1]} < ${bids[0]})`; }
      else { winnerSeat = 0; reason = `tie ${bids[0]}–${bids[1]} — seat A priority`; }
    } else if (checks[0].valid) { winnerSeat = 0; reason = `${bots[1].name} had no valid bid (${checks[1].reason})`; }
    else if (checks[1].valid) { winnerSeat = 1; reason = `${bots[0].name} had no valid bid (${checks[0].reason})`; }
    else { reason = `no valid bid — ${bots[0].name}: ${checks[0].reason}; ${bots[1].name}: ${checks[1].reason}`; }
    let profit = 0;
    if (winnerSeat !== null) {
      profit = bids[winnerSeat] - COST_PER_UNIT * order.size;
      cap[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    plays.push({
      leg: leg + 1,
      order: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: COST_PER_UNIT * order.size,
      bidSeat0: bids[0],
      bidSeat1: bids[1],
      validSeat0: checks[0].valid,
      validSeat1: checks[1].valid,
      winnerSeat,
      winnerName: winnerSeat === null ? null : bots[winnerSeat].name,
      reason,
      profit,
      capSeat0: cap[0],
      capSeat1: cap[1],
      scoreSeat0: score[0],
      scoreSeat1: score[1],
    });
  }
  return { seat0: seat0Bot, seat1: seat1Bot, plays, scoreSeat0: score[0], scoreSeat1: score[1] };
}

/**
 * Simulate a full duel: the same 30 orders twice, seats swapped, each bot
 * starting again with 24 capacity units in each leg. Returns the duel log:
 * every bid, every winner, every reason, both leg totals and the hash.
 */
export function simulateDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const leg1 = playLeg(orders, botA, botB, seed, 0);
  const leg2 = playLeg(orders, botB, botA, seed, 1);
  const totalA = leg1.scoreSeat0 + leg2.scoreSeat1;
  const totalB = leg1.scoreSeat1 + leg2.scoreSeat0;
  const duel = {
    seed,
    botA: botA.id,
    botB: botB.id,
    botAName: botA.name,
    botBName: botB.name,
    orders,
    legs: [leg1, leg2],
    totalA,
    totalB,
    winner: totalA > totalB ? 'A' : totalB > totalA ? 'B' : 'draw',
    winnerName: totalA > totalB ? botA.name : totalB > totalA ? botB.name : null,
  };
  duel.hash = duelLogHash(duel);
  return duel;
}

/** Short hash of a duel log: identical duels hash identically. */
export function duelLogHash(duel) {
  const core = duel.legs.map((leg) => leg.plays.map((p) => [
    p.leg, p.order, p.bidSeat0, p.bidSeat1, p.winnerSeat,
  ].join(',')).join(';')).join('|');
  return hashString(`${duel.seed}:${duel.botA}:${duel.botB}:${core}`);
}

/** Flatten a duel's two legs into one 60-play list, in play order. */
export function allPlays(duel) {
  return [...duel.legs[0].plays, ...duel.legs[1].plays];
}

/**
 * Round-robin leaderboard: every pair of bots, both seat orders, one fixed
 * seed per pairing so the table is reproducible. League points: 3 per win,
 * 1 per draw.
 */
export function runLeaderboard(bots, baseSeed = 7000) {
  const rows = new Map(bots.map((bot) => [bot.id, {
    bot, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0, duels: 0,
  }]));
  const duels = [];
  let pairIndex = 0;
  for (let i = 0; i < bots.length; i += 1) {
    for (let j = i + 1; j < bots.length; j += 1) {
      for (let seat = 0; seat < 2; seat += 1) {
        const first = seat === 0 ? bots[i] : bots[j];
        const second = seat === 0 ? bots[j] : bots[i];
        const duel = simulateDuel(first, second, baseSeed + pairIndex * 101 + seat * 37);
        pairIndex += 1;
        duels.push(duel);
        const rowFirst = rows.get(first.id);
        const rowSecond = rows.get(second.id);
        rowFirst.duels += 1;
        rowSecond.duels += 1;
        rowFirst.scoreFor += duel.totalA;
        rowFirst.scoreAgainst += duel.totalB;
        rowSecond.scoreFor += duel.totalB;
        rowSecond.scoreAgainst += duel.totalA;
        if (duel.winner === 'A') { rowFirst.wins += 1; rowFirst.points += 3; rowSecond.losses += 1; }
        else if (duel.winner === 'B') { rowSecond.wins += 1; rowSecond.points += 3; rowFirst.losses += 1; }
        else { rowFirst.draws += 1; rowSecond.draws += 1; rowFirst.points += 1; rowSecond.points += 1; }
      }
    }
  }
  const table = [...rows.values()].map((row) => ({
    ...row,
    avgScore: row.duels === 0 ? 0 : row.scoreFor / row.duels,
  })).sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
  return { table, duels };
}

/**
 * Version comparison: run version X and version Y of one bot against the same
 * opponents on the same seeds and seat orders, and list every order whose
 * winner changed between the two versions.
 */
export function compareVersions(versionX, versionY, opponents, seeds = [101, 202, 303]) {
  const perOpponent = [];
  const changedOrders = [];
  for (const opponent of opponents) {
    const row = { opponent, duelsX: [], duelsY: [], totalX: 0, totalY: 0 };
    for (const seed of seeds) {
      for (let seat = 0; seat < 2; seat += 1) {
        const firstX = seat === 0 ? versionX : opponent;
        const secondX = seat === 0 ? opponent : versionX;
        const duelX = simulateDuel(firstX, secondX, seed);
        const firstY = seat === 0 ? versionY : opponent;
        const secondY = seat === 0 ? opponent : versionY;
        const duelY = simulateDuel(firstY, secondY, seed);
        row.duelsX.push(duelX);
        row.duelsY.push(duelY);
        row.totalX += seat === 0 ? duelX.totalA : duelX.totalB;
        row.totalY += seat === 0 ? duelY.totalA : duelY.totalB;
        // Same task, both versions: compare every order's winner by role —
        // the versioned bot, the opponent, or nobody — not by version name.
        const outcome = (play, seatOrder) => {
          if (play.winnerSeat === null) return 'none';
          const versionSeat = seatOrder === 0 ? 0 : 1;
          return play.winnerSeat === versionSeat ? 'version' : 'opponent';
        };
        for (let leg = 0; leg < 2; leg += 1) {
          for (let p = 0; p < duelX.legs[leg].plays.length; p += 1) {
            const playX = duelX.legs[leg].plays[p];
            const playY = duelY.legs[leg].plays[p];
            const outX = outcome(playX, seat);
            const outY = outcome(playY, seat);
            if (outX !== outY) {
              // Label the winner with the version that actually ran: v1's name
              // in the X run, v2's name in the Y run — never the other one.
              const labelX = (out) => (out === 'version' ? versionX.name : out === 'opponent' ? opponent.name : 'nobody');
              const labelY = (out) => (out === 'version' ? versionY.name : out === 'opponent' ? opponent.name : 'nobody');
              const winnerBid = (play) => (play.winnerSeat === null ? null : play.winnerSeat === 0 ? play.bidSeat0 : play.bidSeat1);
              changedOrders.push({
                opponent: opponent.name, seed, seatOrder: seat === 0 ? `${versionX.name} first` : `${opponent.name} first`,
                leg: leg + 1, order: playX.order, size: playX.size, ceiling: playX.ceiling,
                bidX: winnerBid(playX),
                bidY: winnerBid(playY),
                winnerX: labelX(outX), winnerY: labelY(outY),
                reasonX: playX.reason, reasonY: playY.reason,
              });
            }
          }
        }
      }
    }
    perOpponent.push(row);
  }
  return { versionX, versionY, opponents, seeds, perOpponent, changedOrders };
}
