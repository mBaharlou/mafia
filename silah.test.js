// Gun shot replaces the lynch. Morning report still runs on a day with no shot.
process.env.TIME_SCALE = '0.01';
const test = require('node:test');
const assert = require('node:assert');
const { io: connect } = require('socket.io-client');
const G = require('./game');
const { server, rooms, resetForTests } = require('./server');

const wait = ms => new Promise(r => setTimeout(r, ms));
const once = (emitter, ev) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('timeout waiting for ' + ev)), 4000);
  emitter.once(ev, v => { clearTimeout(t); resolve(v); });
});

function seat(room, role) {
  const gp = room.g.players.find(p => p.role === role);
  return { gp, sp: room.players.find(p => p.id === gp.id) };
}

function advanceTo(room, id) {
  let guard = 0;
  while (room.speaker?.id !== id) {
    if (!room.speaker || room.phase !== 'speech' || guard++ > 20) {
      throw new Error(`speaker not reached (phase ${room.phase}, speaker ${room.speaker?.id})`);
    }
    clearTimeout(room.timer);
    room.handle(room.players.find(p => p.id === room.speaker.id), 'endSpeech');
  }
}

async function untilPhase(room, phase) {
  const start = Date.now();
  while (room.phase !== phase) {
    if (Date.now() - start > 2000) throw new Error('stuck in ' + room.phase);
    await wait(15);
  }
  clearTimeout(room.timer);
}

test('gun shots skip the lynch; a day without a shot still reports and votes', { timeout: 20_000 }, async () => {
  await new Promise((resolve, reject) => server.listen(0, err => err ? reject(err) : resolve()));
  const url = `http://127.0.0.1:${server.address().port}`;
  const clients = [];
  const client = () => {
    const c = connect(url, { forceNew: true, transports: ['websocket'], reconnection: false, timeout: 5000 });
    clients.push(c);
    return c;
  };

  try {
    const host = client();
    const first = await Promise.all([once(host, 'joined'), Promise.resolve().then(() => host.emit('create', { name: 'P0', size: 9, characterId: 'fitil' }))]).then(r => r[0]);
    for (let i = 1; i < 9; i++) {
      const c = client();
      const joined = once(c, 'joined');
      c.emit('join', { name: 'P' + i, code: first.code, characterId: 'fitil' });
      await joined;
    }
    const room = rooms.get(first.code);
    clearTimeout(room.timer);
    room.start();
    clearTimeout(room.timer);

    const seen = [];
    const orig = room.set.bind(room);
    room.set = (phase, ...args) => { seen.push(phase); return orig(phase, ...args); };
    const lynch = () => seen.filter(p => p === 'vote' || p === 'revote' || p === 'defense' || p === 'coin');

    // Day with no shot: morning report, then speeches, then the lynch.
    // A real table sets the start seat on the intro day. This test begins later.
    room.startSeat = 0;
    seat(room, 'doktor').gp.alive = false;
    assert.equal(room.g.reportsLeft, 2);
    room.afterMorning();
    assert.equal(room.phase, 'poll');
    const living = room.players.filter(p => G.byId(room.g, p.id).alive);
    assert.equal(G.reportNeeded(living.length), 5);
    for (const p of living.slice(0, 5)) room.handle(p, 'poll', { yes: true });
    assert.equal(room.phase, 'speech');
    assert.equal(room.g.reportsLeft, 1);
    assert.deepStrictEqual(room.deadReveal, { city: 1, mafia: 0 });
    let guard = 0;
    while (room.phase === 'speech' && room.speaker && guard++ < 20) {
      clearTimeout(room.timer);
      room.handle(room.players.find(p => p.id === room.speaker.id), 'endSpeech');
    }
    assert.equal(room.phase, 'vote');
    assert.ok(lynch().includes('vote'));

    // Mafia target: out, and the lynch does not start.
    const holder = seat(room, 'gozcu');
    const baba = seat(room, 'baba');
    holder.gp.hasGun = true;
    room.g.gunGiven = true;
    room.g.gunUsed = false;
    const beforeLynch = lynch().length;
    clearTimeout(room.timer);
    room.startSpeeches(false);
    advanceTo(room, holder.gp.id);
    room.queue.push({ id: baba.gp.id, kind: 'speech', secs: 50 });
    const reports = room.g.reportsLeft;
    room.handle(holder.sp, 'gun', { target: baba.gp.id });
    assert.equal(room.phase, 'announce');
    assert.equal(room.speaker, null);
    assert.match(room.narrator, /MAFYA çıktı/);
    assert.match(room.narrator, /Gece oluyor/);
    assert.equal(/Gözcü|Baba|Doktor/.test(room.narrator), false);
    assert.equal(baba.gp.alive, false);
    await untilPhase(room, 'night');
    assert.equal(lynch().length, beforeLynch);
    assert.equal(room.g.reportsLeft, reports);

    // Next morning has no shot yet, and the report vote still opens.
    room.actions = {};
    room.endNight();
    assert.equal(room.phase, 'morning');
    clearTimeout(room.timer);
    room.afterMorning();
    assert.equal(room.phase, 'poll');
    assert.equal(room.g.reportsLeft, 1);

    // Masum target: announced innocent, nobody new is out, still no lynch.
    const shooter = seat(room, 'silahci');
    const town = seat(room, 'nisanci');
    shooter.gp.hasGun = true;
    room.g.gunUsed = false;
    const lynchBeforeTown = lynch().length;
    const aliveBefore = G.alive(room.g).length;
    for (const p of room.players.filter(p => G.byId(room.g, p.id).alive).slice(0, 4)) room.handle(p, 'poll', { yes: true });
    assert.equal(room.phase, 'speech');
    advanceTo(room, shooter.gp.id);
    room.queue.push({ id: town.gp.id, kind: 'speech', secs: 50 });
    room.handle(shooter.sp, 'gun', { target: town.gp.id });
    assert.match(room.narrator, /MASUM çıktı/);
    assert.match(room.narrator, /Kimse çıkmıyor/);
    assert.match(room.narrator, /Gece oluyor/);
    assert.equal(town.gp.alive, true);
    assert.equal(G.alive(room.g).length, aliveBefore);
    await untilPhase(room, 'night');
    assert.equal(lynch().length, lynchBeforeTown);

    // A blocked Silahçı does not give the gun, and the block stays off the public table.
    const sil = seat(room, 'silahci');
    const recv = seat(room, 'konstantin');
    room.g.night = 2;
    room.g.gunGiven = false;
    recv.gp.hasGun = false;
    room.actions = { block: sil.gp.id, gun: recv.gp.id };
    clearTimeout(room.timer);
    room.endNight();
    assert.equal(room.g.gunGiven, false);
    assert.equal(recv.gp.hasGun, false);
    assert.equal(room.g.konstantinUsed, false);
    const silView = room.view(sil.sp);
    assert.ok(silView.logs.includes('Matador bu gece yeteneğini kapattı.'));
    assert.equal(silView.logs.some(t => /Silahçı|Doktor|Gözcü/.test(t)), false);
    const other = room.view(seat(room, 'nisanci').sp);
    assert.equal(other.logs.some(t => /Matador bu gece|Silahçı/.test(t)), false);
    assert.equal(room.history.some(h => /Matador bu gece|Silahçı/.test(h)), false);
    assert.equal(room.narrator.includes('Silahçı'), false);
  } finally {
    for (const c of clients) c.close();
    resetForTests();
    await new Promise(resolve => server.close(() => resolve()));
  }
});
