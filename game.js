// Pure game rules: roles, night resolution, voting. No sockets or timers here (see server.js).

const ROLES = {
  baba:       { team: 'mafia', name: 'Baba',           icon: '🎩', desc: 'Her gece kimin öleceğini sen seçersin. Bir kez Keskin Nişancı\'nın kurşunundan kurtulursun. Gözcü seni iyi görür.' },
  matador:    { team: 'mafia', name: 'Matador',        icon: '🎭', desc: 'Her gece masumlardan birinin yeteneğini o gece için kapatırsın. Aynı kişiyi üst üste iki gece seçemezsin.' },
  kotudoktor: { team: 'mafia', name: 'Kötü Doktor',    icon: '💉', desc: 'Her gece bir mafyayı (kendin dahil) Keskin Nişancı\'ya karşı korursun.' },
  doktor:     { team: 'city',  name: 'Doktor',         icon: '🩺', desc: 'Her gece birini mafyadan korursun. Kendini sadece bir kez koruyabilirsin. Aynı kişiyi en fazla iki gece üst üste korursun.' },
  nisanci:    { team: 'city',  name: 'Keskin Nişancı', icon: '🎯', desc: 'Gece bir kişiyi vurabilirsin (gecede en fazla 1). Mafyayı vurursan çıkar; iyi birini vurursan sen çıkarsın. Mafya seni bir kez öldüremez (kalkan).' },
  buyucu:     { team: 'city',  name: 'Büyücü',         icon: '🔮', desc: 'Oyunda bir kez, ölen birini geri getirirsin. Mafyayı getirirsen herkes öğrenir.' },
  gozcu:      { team: 'city',  name: 'Gözcü',          icon: '👁️', desc: 'Her gece birini sorarsın: mafya mı, iyi mi? Baba iyi görünür. Rolünü belli etme!' },
  susturucu:  { team: 'city',  name: 'Susturucu',      icon: '🤐', desc: 'İstersen her gece birini seçersin; ertesi gün konuşamaz (oy verebilir).' },
  silahci:    { team: 'city',  name: 'Silahçı',        icon: '🔫', desc: 'Oyunda bir kez, güvendiğin birine silah verirsin. O kişi gündüz sırası gelince silahı kullanabilir.' },
  konstantin: { team: 'city',  name: 'Konstantin',     icon: '🕯️', desc: 'Oyunda bir kez, çıkan birini gece geri getirirsin. Sabah kendi rolüyle döner.' },
  terorist:   { team: 'mafia', name: 'Terörist',       icon: '💣', desc: 'Gündüz oylamayla asılırsan, çıkarken birini de yanında götürürsün.' },
  mafya:      { team: 'mafia', name: 'Mafya',          icon: '🕶️', desc: 'Özel yeteneğin yok. Mafya takımındasın: gece arkadaşlarınla konuş, gündüz kimseye belli etme.' },
  pehlivan:   { team: 'city',  name: 'Pehlivan',       icon: '💪', desc: 'İki canın var: mafya seni iki kez öldürmeye çalışsa da ölmezsin, üçüncüde ölürsün.' },
  fedai:      { team: 'city',  name: 'Fedai',          icon: '🧨', desc: 'Gündüz istediğin an (bir kez) kendini feda edersin: oyundan çıkarsın ama birini de yanında götürürsün. Sonra hemen gece olur.' },
  vatandas:   { team: 'city',  name: 'Vatandaş',       icon: '🙂', desc: 'Özel yeteneğin yok. Dinle, konuş, doğru kişiye oy ver: masumlar seninle kazanır.' },
};

const CORE = ['baba', 'matador', 'kotudoktor', 'doktor', 'nisanci', 'buyucu', 'gozcu', 'susturucu', 'silahci'];
// 9 has no Vatandaş, so Konstantin takes Susturucu's seat. 12 and 16 still have Susturucu.
// 12's only Vatandaş becomes Konstantin. 16 had three Vatandaş; one is Konstantin, two stay.
const NINE = CORE.map(r => (r === 'susturucu' ? 'konstantin' : r));
const TWELVE = [...CORE, 'terorist', 'pehlivan', 'konstantin'];
const SETUPS = { 9: NINE, 12: TWELVE, 16: [...TWELVE, 'mafya', 'fedai', 'vatandas', 'vatandas'] };

function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// players: [{id, name}] in seat order. Returns a new game.
function createGame(players, rng = Math.random) {
  const roles = shuffle(SETUPS[players.length], rng);
  const mafiaCount = roles.filter(r => ROLES[r].team === 'mafia').length;
  return {
    players: players.map((p, i) => ({ id: p.id, name: p.name, characterId: p.characterId || null, seat: i, role: roles[i], team: ROLES[roles[i]].team, alive: true, silenced: false, hasGun: false, broughtBack: false, armor: roles[i] === 'pehlivan' ? 2 : roles[i] === 'nisanci' ? 1 : 0 })),
    night: 0,
    shieldUsed: false,
    shotsLeft: mafiaCount - 1,
    doctorSelfUsed: false,
    doctorHistory: [],
    matadorLast: null,
    reviveUsed: false,
    konstantinUsed: false,
    gunGiven: false,
    gunUsed: false,
    guessesLeft: players.length >= 16 ? 2 : 1,
    reportsLeft: reportQuota(players.length),
    fedaiUsed: false,
    deadSeen: false,
  };
}

const byId = (g, id) => g.players.find(p => p.id === id);
const alive = g => g.players.filter(p => p.alive);
const roleHolder = (g, role) => g.players.find(p => p.role === role && p.alive);
const needed = aliveCount => Math.ceil(aliveCount / 2);

// The mafia member who picks the kill: Baba, or the next living mafia by seat.
function mafiaLeader(g) {
  return roleHolder(g, 'baba') || alive(g).find(p => p.team === 'mafia');
}

const CITY_ROLES = Object.keys(ROLES).filter(r => ROLES[r].team === 'city' && r !== 'vatandas'); // guessable roles

// Night actions this player may take, with allowed targets. Empty on the first night.
function nightOptions(g, playerId) {
  const me = byId(g, playerId);
  if (!me || !me.alive || g.night <= 1) return [];
  const others = alive(g).filter(p => p.id !== me.id);
  const nonMafia = alive(g).filter(p => p.team !== 'mafia');
  const ids = list => list.map(p => p.id);
  const opts = [];
  if (mafiaLeader(g)?.id === me.id) {
    opts.push({ type: 'kill', label: 'Bu gece kim ölsün?', targets: ids(nonMafia) });
    if (g.guessesLeft > 0) opts.push({ type: 'guess', label: `Rol tahmini: doğruysa o kişi de çıkar (${g.guessesLeft} hak kaldı, her tahmin bir hak harcar)`, targets: ids(nonMafia), roles: CITY_ROLES });
  }
  switch (me.role) {
    case 'matador': opts.push({ type: 'block', label: 'Kimin yeteneğini kapatıyorsun?', targets: ids(nonMafia.filter(p => p.id !== g.matadorLast)) }); break;
    case 'kotudoktor': opts.push({ type: 'badSave', label: 'Hangi mafyayı koruyorsun?', targets: ids(alive(g).filter(p => p.team === 'mafia')) }); break;
    case 'doktor': {
      const [a, b] = g.doctorHistory.slice(-2);
      const banned = a && a === b ? a : null;
      opts.push({ type: 'save', label: 'Bu gece kimi koruyorsun?', targets: ids(alive(g).filter(p => p.id !== banned && !(p.id === me.id && g.doctorSelfUsed))) });
      break;
    }
    case 'nisanci': if (g.shotsLeft > 0) opts.push({ type: 'shot', label: `Kimi vuruyorsun? (${g.shotsLeft} kurşun kaldı)`, targets: ids(others) }); break;
    case 'buyucu': {
      const dead = g.players.filter(p => !p.alive && !p.broughtBack);
      if (!g.reviveUsed && dead.length) opts.push({ type: 'revive', label: 'Kimi geri getiriyorsun? (bir kez)', targets: ids(dead) });
      break;
    }
    case 'konstantin': {
      const dead = g.players.filter(p => !p.alive && !p.broughtBack);
      if (!g.konstantinUsed && dead.length) opts.push({ type: 'return', label: 'Çıkanlardan kimi geri getiriyorsun? (bir kez)', targets: ids(dead) });
      break;
    }
    case 'gozcu': opts.push({ type: 'query', label: 'Kimi soruyorsun?', targets: ids(others) }); break;
    case 'susturucu': opts.push({ type: 'silence', label: 'Yarın kim sussun?', targets: ids(others) }); break;
    case 'silahci': if (!g.gunGiven) opts.push({ type: 'gun', label: 'Silahı kime veriyorsun? (bir kez)', targets: ids(others) }); break;
  }
  return opts;
}

// Validate one submitted action against nightOptions. Returns the cleaned action or null.
function validAction(g, playerId, type, target, role) {
  const opt = nightOptions(g, playerId).find(o => o.type === type);
  if (!opt) return null;
  if (target === null) return { target: null }; // passing is always allowed
  if (!opt.targets.includes(target)) return null;
  if (type === 'guess' && !CITY_ROLES.includes(role)) return null;
  return type === 'guess' ? { target, role } : { target };
}

// actions: { kill, guess:{target,role}, block, badSave, save, shot, revive, return, query, silence, gun } (player ids or null)
// Mutates g. Returns { died: [ids], revived: {id, mafia}|null, returned: {id}|null, privateMsgs: [{to, text}] }.
function resolveNight(g, actions) {
  const a = actions;
  const msgs = [];
  const name = id => byId(g, id).name;
  // Mafia act first: the Matador block is fixed here, and every later power checks it.
  // Deaths are applied after those powers, so a player killed tonight still acts unless blocked.
  // A blocked one-shot charge is not spent. Players choose together; this order is server-only.
  const blockedId = a.block || null;
  const actorBlocked = role => {
    const p = roleHolder(g, role);
    return !p || p.id === blockedId;
  };
  g.players.forEach(p => { p.silenced = false; });
  g.matadorLast = blockedId;
  if (blockedId) msgs.push({ to: blockedId, text: 'Matador bu gece yeteneğini kapattı.' });

  const save = actorBlocked('doktor') ? null : a.save || null;
  g.doctorHistory.push(save);
  if (save && save === roleHolder(g, 'doktor')?.id) g.doctorSelfUsed = true;
  const badSave = a.badSave || null;

  const died = new Set();
  if (a.kill && a.kill !== save) {
    const t = byId(g, a.kill);
    if (t.armor > 0) t.armor--; // Pehlivan's lives, Sniper's shield
    else died.add(t.id);
  }

  const sniper = roleHolder(g, 'nisanci');
  if (a.shot && !actorBlocked('nisanci') && g.shotsLeft > 0) {
    g.shotsLeft--;
    const t = byId(g, a.shot);
    if (t.team === 'city') died.add(sniper.id);
    else if (t.id === badSave) { /* protected by Kötü Doktor */ }
    else if (t.role === 'baba' && !g.shieldUsed) g.shieldUsed = true;
    else died.add(t.id);
  }

  if (a.guess?.target && g.guessesLeft > 0) {
    g.guessesLeft--;
    if (byId(g, a.guess.target).role === a.guess.role) died.add(a.guess.target);
  }

  let revived = null;
  if (a.revive && !actorBlocked('buyucu') && !g.reviveUsed) {
    const t = byId(g, a.revive);
    if (t && !t.alive && !t.broughtBack) {
      g.reviveUsed = true;
      t.broughtBack = true;
      revived = { id: t.id, mafia: t.team === 'mafia' };
    }
  }

  // Dying the same night does not cancel this: the kill is applied after the action.
  // Matador block cancels it and does not spend the charge. A brought-back player stays ineligible.
  let returned = null;
  if (a.return && !actorBlocked('konstantin') && !g.konstantinUsed) {
    const t = byId(g, a.return);
    if (t && !t.alive && !t.broughtBack) {
      g.konstantinUsed = true;
      t.broughtBack = true;
      returned = { id: t.id };
    }
  }

  const gozcu = roleHolder(g, 'gozcu');
  if (a.query && !actorBlocked('gozcu')) {
    const t = byId(g, a.query);
    const mafia = t.team === 'mafia' && t.role !== 'baba';
    msgs.push({ to: gozcu.id, text: `${t.name}: ${mafia ? '👍 MAFYA' : '👎 İYİ görünüyor'}` });
  }

  if (a.silence && !actorBlocked('susturucu')) byId(g, a.silence).silenced = true;

  if (a.gun && !actorBlocked('silahci') && !g.gunGiven) {
    g.gunGiven = true;
    byId(g, a.gun).hasGun = true;
    msgs.push({ to: a.gun, text: 'Silahçı sana bir silah verdi! Gündüz konuşma sıran gelince kullanabilirsin.' });
  }

  died.forEach(id => { byId(g, id).alive = false; });
  if (revived) byId(g, revived.id).alive = true;
  if (returned) byId(g, returned.id).alive = true;
  if (died.size) g.deadSeen = true;
  return { died: [...died], revived, returned, privateMsgs: msgs, deadNames: [...died].map(name) };
}

// Morning line for a resolved night. Names who left and who came back; does not reveal Konstantin's target team.
function nightAnnouncement(r, nameOf) {
  let text = r.died.length ? `Günaydın! Bu gece ${r.deadNames.join(', ')} oyundan çıktı.` : 'Günaydın! Bu gece kimse ölmedi.';
  if (r.revived) text += r.revived.mafia ? ` Büyücü bir MAFYAYI geri getirdi: ${nameOf(r.revived.id)}!` : ` Büyücü ${nameOf(r.revived.id)} oyuncusunu geri getirdi.`;
  if (r.returned) text += ` ${nameOf(r.returned.id)} oyuna geri döndü.`;
  return text;
}

// Eliminated players learn nothing about roles while Konstantin can still bring someone back.
function konstantinVeil(g) {
  return !!(g && !g.konstantinUsed && g.players.some(p => p.role === 'konstantin' && p.alive));
}

// votes: Map/obj voterId -> array of target ids. Returns ids that reached the needed count.
function tally(g, votes, candidates) {
  const count = Object.fromEntries(candidates.map(id => [id, 0]));
  for (const [voter, targets] of Object.entries(votes)) {
    if (!byId(g, voter)?.alive) continue;
    for (const t of new Set(targets)) if (t in count && t !== voter) count[t]++;
  }
  const need = needed(alive(g).length);
  return { count, need, reached: candidates.filter(id => count[id] >= need) };
}

// Gun shot during the day. Returns { mafia, name }.
function useGun(g, shooterId, targetId) {
  const shooter = byId(g, shooterId), t = byId(g, targetId);
  if (!shooter?.alive || !shooter.hasGun || g.gunUsed || !t?.alive || t.id === shooter.id) return null;
  g.gunUsed = true;
  shooter.hasGun = false;
  if (t.team === 'mafia') t.alive = false;
  return { mafia: t.team === 'mafia', name: t.name };
}

// Fedai sacrifices himself during the day and takes a target along. Returns the target's name or null.
function fedaiStrike(g, fedaiId, targetId) {
  const f = byId(g, fedaiId), t = byId(g, targetId);
  if (!f?.alive || f.role !== 'fedai' || g.fedaiUsed || !t?.alive || t.id === f.id) return null;
  g.fedaiUsed = true;
  f.alive = t.alive = false;
  g.deadSeen = true;
  return t.name;
}

// A Terörist who was just voted out takes one living player with him.
function terroristRevenge(g, terroristId, targetId) {
  const tr = byId(g, terroristId), t = byId(g, targetId);
  if (!tr || tr.alive || tr.role !== 'terorist' || !t?.alive) return null;
  t.alive = false;
  return t.name;
}

// Who speaks today, in seat order starting at startSeat (wrapping round), skipping dead and silenced players.
function speechOrder(g, startSeat) {
  const n = g.players.length;
  return Array.from({ length: n }, (_, k) => g.players[(startSeat + k) % n]).filter(p => p.alive && !p.silenced);
}

// 'city' | 'mafia' | null. Mafia parity only counts as night falls.
function winner(g, nightFalling) {
  const m = alive(g).filter(p => p.team === 'mafia').length;
  const c = alive(g).length - m;
  if (m === 0) return 'city';
  if (nightFalling && m >= c) return 'mafia';
  return null;
}

function deadCounts(g) {
  const dead = g.players.filter(p => !p.alive);
  return { city: dead.filter(p => p.team === 'city').length, mafia: dead.filter(p => p.team === 'mafia').length };
}

// Morning reports for the whole game, from the starting table size.
function reportQuota(playerCount) {
  return { 9: 2, 12: 3, 16: 4 }[playerCount] || 0;
}

// Strict majority of whoever is alive now: more than half. 9 alive needs 5.
function reportNeeded(aliveCount) {
  return Math.floor(aliveCount / 2) + 1;
}

function reportTally(g, votes) {
  const living = alive(g);
  let yes = 0;
  let ballots = 0;
  for (const p of living) {
    const v = votes?.[p.id];
    if (v === true) yes++;
    if (v === true || v === false) ballots++;
  }
  const need = reportNeeded(living.length);
  return { yes, need, living: living.length, ballots, passed: living.length > 0 && yes >= need };
}

// A failed vote leaves reportsLeft unchanged. The payload is the two counts only.
function applyReport(g, votes) {
  const tally = reportTally(g, votes);
  if (!tally.passed || !(g.reportsLeft > 0)) return { passed: false, counts: null, reportsLeft: g.reportsLeft, tally };
  g.reportsLeft--;
  const c = deadCounts(g);
  return { passed: true, counts: { city: c.city, mafia: c.mafia }, reportsLeft: g.reportsLeft, tally };
}

module.exports = { ROLES, SETUPS, createGame, nightOptions, validAction, resolveNight, nightAnnouncement, konstantinVeil, tally, useGun, fedaiStrike, speechOrder, terroristRevenge, winner, needed, mafiaLeader, deadCounts, reportQuota, reportNeeded, reportTally, applyReport, byId, alive, shuffle };
