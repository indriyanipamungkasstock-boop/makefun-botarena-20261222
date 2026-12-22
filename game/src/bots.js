// BotArena built-in bots: five deterministic reference strategies.
// A bot is a plain object: { id, name, version, color, tagline, description,
// bid(state, rng) }. bid() receives the visible state — order size, price
// ceiling, cost, own remaining capacity, orders left, scores, seat — and a
// seeded random stream, and returns one hidden integer bid or null to pass.
// Every bot is deterministic: the same state and stream always give the same
// bid, so the same seed always replays the same duel.

function marginBid(state, fraction) {
  const spread = state.ceiling - state.cost;
  if (spread <= 0 || state.size > state.capacity) return null;
  return Math.min(state.ceiling, state.cost + Math.max(1, Math.ceil(fraction * spread)));
}

/** Sprint — bids the lowest valid bid to win volume, margin be damned. */
export const Sprint = {
  id: 'sprint',
  name: 'Sprint',
  version: 'v1',
  color: '#38bdf8',
  tagline: 'Bids low to win volume — the most orders won, and still last on points.',
  description: 'Bids barely above cost (at most cost + 3) and wins more orders than any other bot — then loses the duel anyway, because each win is worth almost nothing and capacity is scarce. The arena\'s cautionary tale: volume without margin loses.',
  bid(state) {
    if (state.ceiling <= state.cost || state.size > state.capacity) return null;
    // Scarce capacity is saved for small orders it can still win cheaply.
    if (state.capacity < 6 && state.size > 2) return null;
    // Low, but not rock-bottom: a fifth of the spread, never more than +3.
    return state.cost + Math.min(3, Math.max(1, Math.ceil(0.2 * (state.ceiling - state.cost))));
  },
};

/** Marge — bids for margin: a fat slice of the ceiling, fewer wins. */
export const Marge = {
  id: 'marge',
  name: 'Marge',
  version: 'v1',
  color: '#fbbf24',
  tagline: 'Bids for margin, not volume. Fewer wins, fatter profits.',
  description: 'Takes about 60% of the gap between cost and ceiling. It loses most head-to-head orders to Sprint, but every order it does win pays several points — and it never wastes capacity on thin orders.',
  bid(state) {
    return marginBid(state, 0.6);
  },
};

/** Taktik v1 — adapts to remaining capacity and orders left. */
export const TaktikV1 = {
  id: 'taktik-v1',
  name: 'Taktik v1',
  version: 'v1',
  color: '#a78bfa',
  tagline: 'Adapts: cheap early, cashes in late, picky when capacity runs low.',
  description: 'Early on it bids near cost to bank volume. With 5 or fewer orders left it takes half the spread. When capacity drops below 8 it only bids on orders with a spread of 6 or more, saving room for the good ones.',
  bid(state) {
    const spread = state.ceiling - state.cost;
    if (spread <= 0 || state.size > state.capacity) return null;
    if (state.ordersLeft <= 5) return marginBid(state, 0.5);
    if (state.capacity < 8) {
      if (spread < 6) return null;
      return marginBid(state, 0.45);
    }
    return state.cost + 2;
  },
};

/** Taktik v2 — the same adaptive idea, tuned sharper: bids lower late and
 *  spends capacity more freely, trading margin for wins. */
export const TaktikV2 = {
  id: 'taktik-v2',
  name: 'Taktik v2',
  version: 'v2',
  color: '#c084fc',
  tagline: 'Taktik retuned: lower late bids, looser capacity guard.',
  description: 'Same shape as v1, but the late-game bid takes only 30% of the spread, the low-capacity guard opens at a spread of 4, and early bids sit at cost + 1. Compare it against v1 on the Compare screen to see which tuning wins.',
  bid(state) {
    const spread = state.ceiling - state.cost;
    if (spread <= 0 || state.size > state.capacity) return null;
    if (state.ordersLeft <= 5) return marginBid(state, 0.3);
    if (state.capacity < 8) {
      if (spread < 4) return null;
      return marginBid(state, 0.3);
    }
    return state.cost + 1;
  },
};

/** Zufall-fix — seeded pseudo-random bids: the control bot. */
export const ZufallFix = {
  id: 'zufall-fix',
  name: 'Zufall-fix',
  version: 'v1',
  color: '#34d399',
  tagline: 'Seeded pseudo-random bids. Unpredictable, but replayable.',
  description: 'Draws its bids from the duel\'s seeded random stream: a random valid bid most orders, a pass about one time in eight. It proves the arena is fair to any strategy — and that luck alone does not win duels.',
  bid(state, rng) {
    const spread = state.ceiling - state.cost;
    if (spread <= 0 || state.size > state.capacity) return null;
    if (rng() < 0.12) return null;
    return state.cost + 1 + Math.floor(rng() * spread);
  },
};

/** Kalkul — an expected-value bot: only bids where the spread is worth it. */
export const Kalkul = {
  id: 'kalkul',
  name: 'Kalkul',
  version: 'v1',
  color: '#f472b6',
  tagline: 'Value hunter: passes thin orders, takes a third of the spread.',
  description: 'Passes any order whose spread is under 5 points, and passes thin orders when capacity is scarce, keeping room for better ones. When it bids it takes about a third of the spread — a disciplined middle between Sprint and Marge.',
  bid(state) {
    const spread = state.ceiling - state.cost;
    if (spread < 5 || state.size > state.capacity) return null;
    if (state.capacity < state.size * 2 && spread < 8) return null;
    return marginBid(state, 0.35);
  },
};

/** The five bots shipped with the app, in leaderboard order. */
export const BOTS = [Sprint, Marge, TaktikV1, ZufallFix, Kalkul];

/** Every bot the app knows, including versioned variants for comparison. */
export const ALL_BOTS = [Sprint, Marge, TaktikV1, TaktikV2, ZufallFix, Kalkul];

export function botById(id) {
  return ALL_BOTS.find((bot) => bot.id === id) ?? BOTS[0];
}
