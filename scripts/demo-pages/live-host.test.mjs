import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, symlinkSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { start, networkOf, LEASE_MS } from './live-host.mjs';
const script = fileURLToPath(new URL('./live-host.mjs', import.meta.url));

test('private addresses only', () => {
  for (const ip of ['0.0.0.0','::','127.0.0.1','100.128.0.1','172.32.0.1','8.8.8.8']) assert.throws(() => networkOf(ip));
  assert.equal(networkOf('100.64.1.1'), 'tailscale');
  for (const ip of ['10.0.1.1','172.31.0.1','192.168.1.1']) assert.equal(networkOf(ip), 'wlan');
});

test('two roles, private assets and expiring tab leases', async t => {
  const root = mkdtempSync(join(tmpdir(), 'demo-live-'));
  t.after(() => rmSync(root, {recursive:true,force:true}));
  let clock = 100;
  const opts = { root, bind:'127.0.0.1', testLoopback:true, port:0, now:() => clock };
  writeFileSync(join(root,'index.html'), 'unrelated');
  await assert.rejects(start(opts), /compiled live demo/);
  writeFileSync(join(root,'index.html'), '<script data-demo-live src="./demo-live/client.js"></script>');
  writeFileSync(join(root,'demo.wasm'), 'test');
  mkdirSync(join(root,'.git'));
  writeFileSync(join(root,'.git','private.js'), 'private');
  symlinkSync(join(root,'.git','private.js'), join(root,'link.js'));
  const {server,links} = await start(opts);
  t.after(() => { server.close(); server.closeAllConnections(); });
  const [host,guest] = links.map(link => new URL(link));
  const {origin} = host;
  assert.equal(host.search, '?demo-connect=host');
  assert.equal(guest.search, '?demo-connect=join');
  assert.match(host.hash,/^#pair=[0-9a-f]{32}\.[0-9a-f]{32}$/);
  assert.match(guest.hash,/^#pair=[0-9a-f]{32}$/);
  // The host link carries the guest token second, so the host page can show the guest link.
  assert.equal(host.hash.split('.')[1], guest.hash.slice(6));
  assert.notEqual(host.hash.slice(6,38),guest.hash.slice(6));
  assert.equal((await fetch(host)).status,200);
  assert.equal((await fetch(origin+'/demo.wasm')).headers.get('content-type'),'application/wasm');
  for (const path of ['/.git/private.js','/link.js','/a%2f..%2fdemo.wasm','/%2egit/private.js']) assert.equal((await fetch(origin+path)).status,404);
  assert.equal((await fetch(host,{headers:{origin:'https://example.invalid'}})).status,403);
  const endpoint = origin + '/__macro_live';
  const headers = {origin, authorization:'Bearer '+host.hash.slice(6,38), 'x-demo-client':'a'.repeat(24)};
  const other = {origin, authorization:'Bearer '+guest.hash.slice(6), 'x-demo-client':'b'.repeat(24)};
  const duplicate = {...headers,'x-demo-client':'c'.repeat(24)};
  const poll = (h,after=0) => fetch(endpoint+'?after='+after,{headers:h});
  const send = (h,event) => fetch(endpoint,{headers:h,method:'POST',body:JSON.stringify(event)});
  assert.equal((await poll({})).status,401);
  const first = await (await poll(headers)).json();
  assert.equal(first.network,'local');
  assert.equal((await poll(duplicate)).status,409);
  assert.equal((await (await poll(other)).json()).peer,true);
  for (const bad of [{type:'point',x:2,y:0},{type:'note',text:'a'.repeat(601)},{type:'clear',url:'bad'},{type:'run'}]) assert.equal((await send(headers,bad)).status,400);
  const events = [{type:'point',x:0,y:1},{type:'note',text:'demo'},{type:'clear'}];
  for (const event of events) assert.equal((await send(headers,event)).status,200);
  assert.deepEqual((await (await poll(headers)).json()).events,[]);
  const result = await (await poll(other)).json();
  assert.deepEqual(result.events,events);
  assert.deepEqual((await (await poll(other,result.cursor)).json()).events,[]);
  // A resent event (its first answer was lost) arrives once.
  const numbered = {...headers,'x-demo-seq':'1'};
  for (let i=0;i<2;i++) assert.equal((await send(numbered,{type:'note',text:'once'})).status,200);
  assert.deepEqual((await (await poll(other,result.cursor)).json()).events,[{type:'note',text:'once'}]);
  assert.equal((await send(headers,{type:'bye'})).status,200);
  const gone = await poll(duplicate);
  assert.equal(gone.status,410);
  assert.deepEqual(await gone.json(),{reason:'bye'});
  assert.equal((await poll(other)).status,410);
  assert.equal((await poll(headers)).status,410);

  const next=await start(opts);
  t.after(() => { next.server.close(); next.server.closeAllConnections(); });
  const url=new URL(next.links[0]);
  const attempt=()=>fetch(url.origin+'/__macro_live?after=0',{headers:{...headers,origin:url.origin,authorization:'Bearer '+url.hash.slice(6,38)}});
  assert.equal((await attempt()).status,200);
  clock += LEASE_MS + 1;
  const lapsed = await attempt();
  assert.equal(lapsed.status,410);
  assert.deepEqual(await lapsed.json(),{reason:'lease'});
});

test('the CLI prints one line and exits 2 on a bad bind, and lists this machine\'s private addresses', () => {
  for (const args of [['--root=/nonexistent','--bind=8.8.8.8'],['--root=/nonexistent'],['--root=/nonexistent','--bind=127.0.0.1']]) {
    const run = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
    assert.equal(run.status, 2);
    assert.equal(run.stdout, '');
    const lines = run.stderr.trim().split('\n');
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^live-host: .*(?:not a private IPv4|--bind is missing).*this machine has /);
  }
  const help = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  for (const flag of ['--root','--bind','--port','--cert','--key','--trusted-lan','--loopback-test']) assert.ok(help.stdout.includes(flag), flag);
});

test('--loopback-test serves 127.0.0.1 and prints both links', async t => {
  const root = mkdtempSync(join(tmpdir(), 'demo-live-cli-'));
  t.after(() => rmSync(root, {recursive:true,force:true}));
  writeFileSync(join(root,'index.html'), '<script data-demo-live src="./demo-live/client.js"></script>');
  const { spawn } = await import('node:child_process');
  const child = spawn(process.execPath, [script, '--root='+root, '--bind=127.0.0.1', '--loopback-test', '--port=0']);
  t.after(() => child.kill());
  let out = '';
  await new Promise((resolve, reject) => {
    child.stdout.on('data', d => { out += d; if (out.includes('Guest link')) resolve(); });
    child.on('exit', code => reject(Error('exited ' + code)));
  });
  const host = /^Open on this computer: (\S+)$/m.exec(out)?.[1];
  const guest = /^Guest link \(also shown as a QR code on the host page\): (\S+)$/m.exec(out)?.[1];
  assert.match(host, /^http:\/\/127\.0\.0\.1:\d+\/\?demo-connect=host#pair=[0-9a-f]{32}\.[0-9a-f]{32}$/);
  assert.match(guest, /^http:\/\/127\.0\.0\.1:\d+\/\?demo-connect=join#pair=[0-9a-f]{32}$/);
  const res = await fetch(new URL(guest).origin + '/__macro_live?after=0', {headers:{authorization:'Bearer '+new URL(guest).hash.slice(6),'x-demo-client':'d'.repeat(24)}});
  assert.equal((await res.json()).network, 'local');
});
