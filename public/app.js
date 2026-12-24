const phase = 3;
const $ = id => document.getElementById(id);
let session = null, state = null, busy = false;
let taskView = '', editTimer;
try { session = JSON.parse(sessionStorage.getItem('fod-session')); } catch {}
const el = (tag, text, cls) => {const node = document.createElement(tag); if (text != null) node.textContent = text; if (cls) node.className = cls; return node;};
function button(parent, text, fn, cls) {
  const b = el('button',text,cls); b.type = 'button'; b.onclick = fn; parent.append(b); return b;
}
async function api(action, data = {}, quiet = false) {
  if (busy && quiet && action === 'state') return;
  while (busy) await new Promise(resolve => setTimeout(resolve, 30));
  busy = true;
  try {
    const response = await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,code:session?.code,token:session?.token,...data})});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Request failed.');
    if (result.token) {
      session = {token:result.token, code:result.state.code};
      sessionStorage.setItem('fod-session',JSON.stringify(session));
    }
    if (result.state) {state = result.state; render();}
    if (!quiet) $('notice').textContent = result.feedback || '';
  } catch (error) {
    if (!quiet) $('notice').textContent = error.message;
    if (quiet && error.message === 'Room or player not found.') reset();
  } finally {busy = false;}
}
function reset() {
  session = null; state = null; sessionStorage.removeItem('fod-session');
  taskView = ''; clearTimeout(editTimer);
  $('entry').hidden = false; $('game').hidden = true; $('notice').textContent = '';
}
$('joinbox').hidden = phase < 2;
$('create').onclick = () => api('create',{name:$('name').value});
$('join').onclick = () => api('join',{name:$('name').value,code:$('code').value});
$('exit').onclick = reset;
$('chatform').onsubmit = async e => {
  e.preventDefault(); const message = $('message').value;
  if (message.trim()) {await api('chat',{message}); $('message').value = '';}
};
function render() {
  if (!state) return;
  const s = state, self = s.players.find(p => p.id === s.self);
  $('entry').hidden = true; $('game').hidden = false;
  $('status').textContent = 'Room ' + s.code + ' · ' + s.stage;
  let role = s.role ? 'Your role: ' + s.role + (self?.alive ? '' : ' · voted out') : 'Waiting for the host to start.';
  if (s.stage === 'finished') role = s.winner + ' win. ' + s.reason + ' Impostor: ' + s.reveal.join(', ');
  if (phase >= 3 && ['playing','meeting'].includes(s.stage)) role += ' · ' + Math.max(0,Math.ceil((s.deadline-Date.now())/1000)) + 's';
  $('role').textContent = role;
  $('players').replaceChildren(...s.players.map(p => el('span',p.name + (p.id === s.host ? ' · host' : '') + (!p.alive ? ' · out' : ''),'chip')));
  for (const id of ['actions','meeting']) $(id).replaceChildren();
  if (phase >= 2 && s.stage === 'lobby' && s.self === s.host)
    button($('actions'),'Start match',() => api('start'));
  if (phase >= 2 && s.stage === 'playing' && self?.alive) {
    button($('actions'),'Call meeting',() => api('meeting'));
    if (s.role === 'impostor') button($('actions'),'Sabotage',() => api('sabotage'));
  }
  if (phase >= 3 && s.stage === 'finished' && s.self === s.host)
    button($('actions'),'Return everyone to lobby',() => api('restart'));
  const view = JSON.stringify([s.stage,s.role,self?.alive,s.solved,s.tasks]);
  if (view !== taskView) {
    taskView = view; $('tasks').replaceChildren();
  if (s.stage === 'playing') {
    $('tasks').append(el('h3','Tasks · ' + s.solved.length + '/' + s.tasks.length));
    for (const task of s.tasks) {
      const card = el('article',null,'card'); card.append(el('h3',task.title),el('pre',task.prompt));
      if (s.solved.includes(task.id)) card.append(el('p','Completed'));
      else if (self?.alive && (s.role === 'developer' || phase >= 2)) {
        const input = el('input'); input.maxLength = 200; input.placeholder = 'Enter the expression';
        input.dataset.task = task.id; input.value = s.drafts[task.id] || '';
        card.append(input);
        if (phase === 1) input.oninput = () => {s.drafts[task.id] = input.value;};
        if (phase >= 2) input.oninput = () => {
          clearTimeout(input.editTimer);
          input.editTimer = setTimeout(() => {
            input.editTimer = null; api('edit',{task:task.id,value:input.value},true);
          },300);
        };
        if (s.role === 'developer') button(card,'Check answer',() => {
          clearTimeout(input.editTimer); input.editTimer = null;
          api('answer',{task:task.id,answer:input.value});
        });
      }
      $('tasks').append(card);
    }
  }
  }
  for (const input of $('tasks').querySelectorAll('input[data-task]')) {
    if (document.activeElement !== input && !input.editTimer)
      input.value = s.drafts[input.dataset.task] || '';
  }
  if (s.stage === 'meeting') {
    const box = $('meeting'); box.append(el('h3','Emergency meeting'),el('p',s.votesCast + ' votes cast'));
    if (!s.voted && self?.alive) for (const p of s.players.filter(p => p.alive))
      button(box,'Vote ' + p.name,() => api('vote',{target:p.id}),'option');
    else box.append(el('p','Waiting for votes.'));
  }
  $('chat').hidden = phase < 3 || s.stage === 'finished';
  $('messages').replaceChildren(...s.messages.map(m => el('p',m.name + ': ' + m.message)));
}
if (session) api('state',{},true);
setInterval(() => {if (phase >= 2 && session && !document.hidden) api('state',{},true);},1500);
