import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
const cwd = fileURLToPath(new URL('.',import.meta.url));
test('game lifecycle', async () => {
  const child = spawn(process.execPath,['server.mjs'],{cwd,env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe']});
  try {
    const [chunk] = await once(child.stdout,'data');
    const port = Number(String(chunk).match(/port (\d+)/)[1]);
    async function call(action, data = {}) {
      const r = await fetch('http://127.0.0.1:' + port + '/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})});
      const result = await r.json(); assert.equal(r.status,200,JSON.stringify(result)); return result;
    }
    const host = await call('create',{name:'Host'});
    const phase = Number(JSON.parse(await readFile(new URL('./package.json',import.meta.url),'utf8')).name.split('-').pop());
    let dev = host;
    if (phase >= 2) {
      const guest = await call('join',{name:'Guest',code:host.state.code});
      const started = await call('start',{code:host.state.code,token:host.token});
      const other = await call('state',{code:host.state.code,token:guest.token});
      dev = started.state.role === 'developer' ? {...started,token:host.token} : {...other,token:guest.token};
      const impostor = started.state.role === 'impostor' ? host : guest;
      const credentials = {code:host.state.code};
      await call('edit',{...credentials,token:dev.token,task:'sum',value:'a + b'});
      const shared = await call('state',{...credentials,token:impostor.token});
      assert.equal(shared.state.drafts.sum,'a + b');
      await call('sabotage',{...credentials,token:impostor.token});
      await call('meeting',{...credentials,token:host.token});
      await call('vote',{...credentials,token:host.token,target:started.state.self});
      const resumed = await call('vote',{...credentials,token:guest.token,target:other.state.self});
      assert.equal(resumed.state.stage,'playing');
      if (phase >= 3) {
        await call('chat',{...credentials,token:host.token,message:'Hello'});
        const chat = await call('state',{...credentials,token:guest.token});
        assert.equal(chat.state.messages[0].message,'Hello');
        assert.ok(chat.state.deadline > Date.now());
      }
    }
    const answers = {sum:'a + b',even:'n % 2 === 0',length:'items.length'};
    let result;
    for (const task of dev.state.tasks) result = await call('answer',{code:host.state.code,token:dev.token,task:task.id,answer:answers[task.id]});
    assert.equal(result.state.stage,'finished'); assert.equal(result.state.winner,'developers');
  } finally { child.kill(); }
});
