import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, randomInt } from 'node:crypto';
import { puzzles } from './puzzles.mjs';
const PHASE = 3;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const rooms = new Map();
const pick = list => list[randomInt(list.length)];
const fail = message => { throw new Error(message); };
const player = (name, bot = false) => ({ id: randomUUID(), token: randomUUID(), name, bot, role: '', alive: true });
const publicPlayer = ({id, name, alive}) => ({id, name, alive});
function createRoom(name) {
  const code = randomUUID().slice(0, 8).toUpperCase();
  const host = player(name);
  const room = {code, host:host.id, players:[host], stage:'lobby', solved:[], tasks:[], winner:'', reason:'', votes:{}, messages:[]};
  rooms.set(code, room);
  return [room, host];
}
function finish(room, winner, reason) {
  room.stage = 'finished'; room.winner = winner; room.reason = reason;
}
function start(room) {
  room.players.forEach(p => {p.role = 'developer'; p.alive = true;});
  pick(room.players).role = 'impostor';
  room.tasks = [...puzzles];
  room.stage = 'playing';
  room.deadline = Date.now() + 300000;
}
function tick(room) {
  if (['playing','meeting'].includes(room.stage) && Date.now() >= room.deadline) finish(room, 'impostor', 'Time expired.');
}
function snapshot(room, p) {
  return {
    code:room.code, host:room.host, stage:room.stage, self:p.id, role:p.role,
    players:room.players.map(publicPlayer), solved:room.solved, drafts:room.drafts || {},
    tasks:room.tasks.map(({id, title, prompt, options}) => ({id,title,prompt,options})),
    winner:room.winner, reason:room.reason, messages:room.messages,
    votesCast:Object.keys(room.votes).length, voted:!!room.votes[p.id],
    deadline:room.deadline || null, cooldown:p.cooldown || 0,
    reveal:room.stage === 'finished' ? room.players.filter(x => x.role === 'impostor').map(x => x.name) : []
  };
}
function act(input) {
  const {action, token, code} = input;
  let room, p;
  if (action === 'create') {
    const name = String(input.name || '').trim().slice(0, 24);
    if (!name) fail('Enter a name.');
    [room, p] = createRoom(name);
    if (PHASE === 1) {
      const bot = player('Simulated impostor', true); bot.role = 'impostor';
      room.players.push(bot); room.players[0].role = 'developer';
      room.tasks = [...puzzles]; room.stage = 'playing';
    }
    return {token:p.token, state:snapshot(room,p)};
  }
  if (action === 'join') {
    room = rooms.get(String(code || '').trim().toUpperCase());
    const name = String(input.name || '').trim().slice(0,24);
    if (!room || room.stage !== 'lobby' || room.players.length >= 8) fail('Room unavailable.');
    if (!name || room.players.some(x => x.name.toLowerCase() === name.toLowerCase())) fail('Choose a unique name.');
    p = player(name); room.players.push(p);
    return {token:p.token, state:snapshot(room,p)};
  }
  room = rooms.get(code);
  p = room?.players.find(x => x.token === token && !x.bot);
  if (!room || !p) fail('Room or player not found.');
  tick(room);
  if (action === 'state') return {state:snapshot(room,p)};
  if (action === 'answer') {
    if (room.stage !== 'playing' || !p.alive || p.role !== 'developer') fail('Cannot answer now.');
    const task = room.tasks.find(t => t.id === input.task);
    if (!task || typeof input.answer !== 'string' || input.answer.length > 200) fail('Enter a valid expression.');
    if (room.solved.includes(task.id)) fail('Already solved.');
    const correct = input.answer.replace(/\s+/g,'') === task.answer.replace(/\s+/g,'');
    if (correct) {
      (room.drafts ||= {})[task.id] = input.answer;
      room.solved.push(task.id);
      if (room.solved.length === room.tasks.length) finish(room, 'developers', 'All tasks completed.');
    } else if (PHASE === 1 && room.solved.length) {
      room.solved.pop();
      return {state:snapshot(room,p), feedback:'Wrong answer. The simulated impostor reopened a completed task.'};
    }
    return {state:snapshot(room,p), feedback:correct ? 'Correct.' : 'That answer did not pass.'};
  }
    if (action === 'start') {
    if (room.host !== p.id || room.stage !== 'lobby' || room.players.length < 2) fail('Host needs at least two players.');
    start(room); return {state:snapshot(room,p)};
  }
  if (action === 'sabotage') {
    if (room.stage !== 'playing' || !p.alive || p.role !== 'impostor') fail('Cannot sabotage now.');
    if (PHASE >= 3 && Date.now() < (p.cooldown || 0)) fail('Ability is cooling down.');
    if (room.solved.length) room.solved.pop();
    else room.sabotages = (room.sabotages || 0) + 1;
    if (PHASE >= 3) p.cooldown = Date.now() + 12000;
    return {state:snapshot(room,p), feedback:'Sabotage used.'};
  }
  if (action === 'meeting') {
    if (room.stage !== 'playing' || !p.alive) fail('Cannot call a meeting now.');
    room.stage = 'meeting'; room.votes = {}; return {state:snapshot(room,p)};
  }
  if (action === 'vote') {
    if (room.stage !== 'meeting' || !p.alive || room.votes[p.id]) fail('Cannot vote now.');
    const target = room.players.find(x => x.id === input.target && x.alive);
    if (!target) fail('Choose an active player.');
    room.votes[p.id] = target.id;
    const active = room.players.filter(x => x.alive);
    if (Object.keys(room.votes).length === active.length) {
      const counts = {};
      Object.values(room.votes).forEach(id => counts[id] = (counts[id] || 0) + 1);
      const ranked = Object.entries(counts).sort((a,b) => b[1]-a[1]);
      if (ranked.length === 1 || ranked[0][1] > ranked[1][1]) {
        const removed = room.players.find(x => x.id === ranked[0][0]); removed.alive = false;
        if (removed.role === 'impostor') finish(room, 'developers', 'Impostor voted out.');
        else if (room.players.filter(x => x.alive).length <= 2) finish(room, 'impostor', 'Too few developers remain.');
      }
      if (room.stage !== 'finished') room.stage = 'playing';
      room.votes = {};
    }
    return {state:snapshot(room,p)};
  }
  if (action === 'edit') {
    if (room.stage !== 'playing' || !p.alive) fail('Cannot edit now.');
    const task = room.tasks.find(t => t.id === input.task);
    if (!task || room.solved.includes(task.id)) fail('Task unavailable.');
    if (typeof input.value !== 'string' || input.value.length > 200) fail('Invalid expression.');
    (room.drafts ||= {})[task.id] = input.value;
    return {state:snapshot(room,p)};
  }

    if (action === 'chat') {
    if (!['lobby','playing','meeting'].includes(room.stage) || !p.alive) fail('Chat unavailable.');
    const message = String(input.message || '').trim().slice(0, 240);
    if (!message) fail('Enter a message.');
    room.messages.push({name:p.name, message}); room.messages = room.messages.slice(-50);
    return {state:snapshot(room,p)};
  }
  if (action === 'restart') {
    if (room.host !== p.id || room.stage !== 'finished') fail('Only the host can reset a finished match.');
    room.stage = 'lobby'; room.players.forEach(x => {x.role = ''; x.alive = true; x.cooldown = 0;});
    room.tasks = []; room.solved = []; room.messages = []; room.winner = ''; room.reason = ''; room.deadline = null;
    return {state:snapshot(room,p)};
  }

  fail('Unknown action.');
}
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server = http.createServer(async (req,res) => {
  if (req.method === 'POST' && req.url === '/api') {
    try {
      let body = '';
      for await (const chunk of req) { body += chunk; if (body.length > 8192) fail('Request too large.'); }
      const result = act(JSON.parse(body));
      res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify(result));
    } catch (error) {
      res.writeHead(400, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:error.message}));
    }
    return;
  }
  const files = {'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
  const file = files[req.url];
  if (req.method !== 'GET' || !file) {res.writeHead(404); res.end(); return;}
  res.writeHead(200, {'Content-Type':mime[path.extname(file)]});
  fs.createReadStream(path.join(root,file)).pipe(res);
});
server.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('FOD phase ' + PHASE + ' listening on port ' + server.address().port));
