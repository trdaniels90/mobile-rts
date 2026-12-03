// Replay size at 10, 5 and 2 snapshots a second (docs/NOTES.md "Replays and spectators"): one AI battle, recorded three
// ways at once as the game server records (snapshot rounds every 0.1 s; a replay peer takes every nth round, sees the whole
// map), gzipped as the server does. Also the 10-a-second recording cut into one-minute pieces, each starting with a whole
// snapshot (each piece gzipped on its own): the biggest piece is what meets the storage's per-file limit. Headless.
//   node tools/sim/replay-rate.js <repo> [map] [players] [minutes] [seed]
const vm = require('vm'), zlib = require('zlib');
const [root, map = 'berlin', players = '6', minutes = '30', seed = '7'] = process.argv.slice(2);
const N = +players, MIN = +minutes;
const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
run(`newWorld('allies', 'normal', ${+seed}, 0, false, '${map}', Array.from({ length: ${N} }, (_, i) => ({ faction: i % 2 ? 'soviets' : 'allies', ally: i % 2, ai: true, diff: 'normal' })));
  for (const t of G.teams) { t.isAI = true; t.auto = true; } NetCore.hook(); NetCore.hosting = true; 0`);

// a gzip stream per recording; bytes in (JSON text) and out (gzipped)
const rec = (name) => { const z = zlib.createGzip(); const r = { name, z, raw: 0, gz: 0, snaps: 0, perMin: [] }; z.on('data', (c) => { r.gz += c.length; }); return r; };
const R = { 1: rec('10 a second'), 2: rec('5 a second'), 5: rec('2 a second') };
const piece = { buf: [], raw: 0, list: [] };   // the 10-a-second recording in one-minute pieces
const endPiece = (min) => { if (!piece.buf.length) return; const txt = piece.buf.join(''); piece.list.push({ min, raw: txt.length, gz: zlib.gzipSync(txt).length }); piece.buf = []; };
ctx.__emit = (every, txt) => { const r = R[every]; r.z.write(txt + '\n'); r.raw += txt.length + 1; r.snaps++; };
ctx.__piece = (txt) => { piece.buf.push(txt + '\n'); };

run(`var __peers = [1, 2, 5].map((n) => { const P = NetCore.peer(0, true); P.watch = true; P.all = true; P.every = n; P.tag = n; return P; });
  var __pp = null;
  function __newPiece() { __pp = NetCore.peer(0, true); __pp.watch = true; __pp.all = true; __pp.tag = 'piece'; }
  function __round() {
    NetCore.snapshots(__peers.concat([__pp]), (P, s) => { const t = JSON.stringify(s); if (P.tag === 'piece') __piece(t); else __emit(P.tag, t); });
  } 0`);

const t0 = Date.now();
let snapMs = 0;
const marks = [];
for (let m = 0; m < MIN; m++) {
  run('__newPiece()');
  for (let i = 0; i < 60 * 10; i++) {   // rounds every 0.1 s, 3 steps of 1/30 s each
    run('update(1/30); update(1/30); update(1/30); 0');
    const a = process.hrtime.bigint(); run('__round()'); snapMs += Number(process.hrtime.bigint() - a) / 1e6;
    if (run('!!G.over')) break;
  }
  endPiece(m + 1);
  // gz bytes so far: flush each stream to count what is written
  for (const k of [1, 2, 5]) R[k].z.flush(zlib.constants.Z_SYNC_FLUSH);
  marks.push(m + 1);
  if (run('!!G.over')) break;
}
const units = run(`G.entities.filter((e) => e.alive && e.kind === 'unit').length`), blds = run(`G.entities.filter((e) => e.alive && e.kind === 'bld').length`), over = run('G.over ? G.over.t : null');
Promise.all([1, 2, 5].map((k) => new Promise((res) => { R[k].z.end(); R[k].z.on('end', res); R[k].z.resume(); }))).then(() => {
  const mb = (b) => Math.round(b / 1e4) / 100;
  const out = {
    map, players: N, minutesPlayed: piece.list.length, battleOverAt: over, unitsAtEnd: units, buildingsAtEnd: blds, wallSeconds: Math.round((Date.now() - t0) / 1000),
    recordings: [1, 2, 5].map((k) => ({ rate: R[k].name, snapshots: R[k].snaps, savedMB: mb(R[k].gz), unpackedMB: mb(R[k].raw), MBperMinute: mb(R[k].gz / piece.list.length) })),
    ratio10to2: Math.round(R[1].gz / R[5].gz * 100) / 100, ratio5to2: Math.round(R[2].gz / R[5].gz * 100) / 100,
    pieces10: { count: piece.list.length, biggestMB: mb(Math.max(...piece.list.map((p) => p.gz))), biggestUnpackedMB: mb(Math.max(...piece.list.map((p) => p.raw))),
      totalMB: mb(piece.list.reduce((a, p) => a + p.gz, 0)), perMinuteMB: piece.list.map((p) => mb(p.gz)) },
    snapshotCpuMsPerRound: Math.round(snapMs / (piece.list.length * 600) * 100) / 100,
  };
  console.log(JSON.stringify(out, null, 1));
});
