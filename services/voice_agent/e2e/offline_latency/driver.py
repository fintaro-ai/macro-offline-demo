"""MIT, original local fixture. Actual pinned SDK websocket and product media adapter."""
import array, asyncio, traceback, base64, fcntl, hashlib, json, logging, math, os, signal, sys, time
from pathlib import Path
from types import SimpleNamespace
import aiohttp
from aiohttp import web
logging.disable(logging.CRITICAL)
ROOT=Path(__file__).parent
HOME=Path(os.environ.get('LATENCY_RUNTIME_HOME',str(ROOT/'home')))
VCCLI=os.environ.get('LATENCY_VCCLI_TEST_BIN',str(ROOT/'vccli.test'))
sys.path.insert(0,sys.argv[1])
from worker import ProviderModel
from vccli_media import VccliMedia
from livekit import rtc
from livekit.agents import APIConnectOptions

def emit(op,**v): print(json.dumps(dict(op=op,**v)),flush=True)
def ns(): return time.monotonic_ns()
def req(v):
 if not v: raise AssertionError('scalar_assertion')

class Mock:
 def __init__(self): self.trial=None;self.socket=None;self.connections=0;self.task=None;self.session_ready=asyncio.Event();self.first=False;self.last=False
 async def ws(self,request):
  socket=web.WebSocketResponse();await socket.prepare(request);self.socket=socket;self.connections+=1
  await socket.send_json({'type':'session.created','session':{'id':'local','type':'realtime'}})
  try:
   async for m in socket:
    if m.type!=aiohttp.WSMsgType.TEXT:continue
    e=json.loads(m.data);kind=e['type'];t=self.trial
    if kind=='session.update': await socket.send_json({'type':'session.updated','session':e['session']});self.session_ready.set()
    elif kind=='input_audio_buffer.append' and t and not t.get('committed'):
     pcm=array.array('h',base64.b64decode(e['audio']));active=bool(pcm) and sum(v*v for v in pcm)/len(pcm)>400**2
     if active: t['heard']=True;t['silence']=0;t['points_ns']['mock_last_input']=ns()
     elif t.get('heard'):
      t['silence']=t.get('silence',0)+len(pcm)
      if t['silence']>=t['fixture']['vad_ms']*24:
       t['committed']=True;t['points_ns']['commit']=ns();self.task=asyncio.create_task(self.respond(t))
    elif kind=='response.cancel' and self.task: self.task.cancel()
  finally:
   if self.task: self.task.cancel();await asyncio.gather(self.task,return_exceptions=True)
  return socket
 async def respond(self,t):
  await asyncio.sleep(t['fixture']['provider_ms']/1000)
  await asyncio.sleep(t['fixture']['network_ms']/1000)
  s=self.socket;rid='r'+str(t['attempt']);iid='i'+str(t['attempt']);msg={'id':iid,'type':'message','role':'assistant','status':'in_progress','content':[]};response={'id':rid,'object':'realtime.response','status':'in_progress','output':[]}
  await s.send_json({'type':'response.created','response':response});await s.send_json({'type':'response.output_item.added','response_id':rid,'output_index':0,'item':msg});await s.send_json({'type':'response.content_part.added','response_id':rid,'item_id':iid,'output_index':0,'content_index':0,'part':{'type':'audio','transcript':''}})
  count=t['response_samples'];chunk=count if t['fixture']['backpressure_ms'] else 2400
  for start in range(0,count,chunk):
   size=min(chunk,count-start);pcm=array.array('h',(round(7000*math.sin(2*math.pi*t['frequency']*(start+i)/24000)) for i in range(size))).tobytes()
   if start==0:t['points_ns']['mock_audio_send']=ns()
   await s.send_json({'type':'response.output_audio.delta','response_id':rid,'item_id':iid,'output_index':0,'content_index':0,'delta':base64.b64encode(pcm).decode()})
   if not t['fixture']['backpressure_ms'] and start+size<count:await asyncio.sleep(size/24000)
  msg['status']='completed';response['status']='completed';response['output']=[msg]
  await s.send_json({'type':'response.output_audio.done','response_id':rid,'item_id':iid,'output_index':0,'content_index':0})
  await s.send_json({'type':'response.output_item.done','response_id':rid,'output_index':0,'item':msg});await s.send_json({'type':'response.done','response':response})

async def main():
 asyncio.get_running_loop().add_signal_handler(signal.SIGTERM,asyncio.current_task().cancel)
 reader=asyncio.StreamReader();transport,_=await asyncio.get_running_loop().connect_read_pipe(lambda:asyncio.StreamReaderProtocol(reader),sys.stdin.buffer)
 emit('boot_ready',clock_ns=ns());initial=json.loads(await reader.readline());bearer=initial['bearer'];secrets=[bearer.encode(),initial['grant']['token'].encode()];trial=None;stopped_pid=None;resume_handle=None;normal_close=False;finish_task=None
 class FixtureMedia(VccliMedia):
  async def _spawn(self,*args,allow_closed=False,**kw):
   if self.closed and not allow_closed:raise RuntimeError('fixture_media_fenced')
   rd,wr=os.pipe()
   try:
    child=await asyncio.create_subprocess_exec(sys.executable,'-B',str(ROOT/'fixture_exec.py'),str(rd),VCCLI,initial['endpoint'],*args,pass_fds=(*kw.pop('pass_fds',()),rd),env={'PATH':'/usr/bin:/bin','HOME':str(HOME),'XDG_CONFIG_HOME':str(HOME),'XDG_STATE_HOME':str(HOME),'VCCLI_NO_KEYRING':'1','VCCLI_NO_AUTO_UPDATE':'1'},stdin=kw.pop('stdin',asyncio.subprocess.DEVNULL),stdout=asyncio.subprocess.PIPE,stderr=kw.pop('stderr',asyncio.subprocess.DEVNULL),limit=16384,**kw)
    self.processes.append(child)
    if args[0]=='join':self.anchor=child
    for surface in ('cmdline','environ'):req(not any(s in Path(f'/proc/{child.pid}/{surface}').read_bytes() for s in secrets))
    os.write(wr,bearer.encode()+b'\n')
    if args[0]=='say':
     write,drain=child.stdin.write,child.stdin.drain
     def observed_write(packet):
      nonlocal stopped_pid,resume_handle
      if trial and not trial.get('finished'):
       req(len(packet)==1920)
       if 'cli_packet' not in trial['points_ns']:
        trial['points_ns']['cli_packet']=ns()
        if trial['fixture']['backpressure_ms'] or os.environ.get('LATENCY_TEST_STOP_CLI')=='1':
         fcntl.fcntl(child.stdin.transport.get_extra_info('pipe').fileno(),fcntl.F_SETPIPE_SZ,4096)
         child.stdin.transport.set_write_buffer_limits(high=0,low=0)
         os.kill(child.pid,signal.SIGSTOP);stopped_pid=child.pid;trial['points_ns']['pipe_stop']=ns()
         def resume():
          nonlocal stopped_pid
          if stopped_pid:
           try:os.kill(stopped_pid,signal.SIGCONT)
           except ProcessLookupError:pass
           stopped_pid=None;trial['points_ns']['pipe_resume']=ns()
         if os.environ.get('LATENCY_TEST_STOP_CLI')=='1':
          for _ in range(10):
           if '\nState:\tT' in Path(f'/proc/{child.pid}/status').read_text():break
           time.sleep(.001)
          req('\nState:\tT' in Path(f'/proc/{child.pid}/status').read_text());emit('fixture_cli_stopped',pid=child.pid)
         else:resume_handle=asyncio.get_running_loop().call_later(trial['fixture']['backpressure_ms']/1000,resume)
       trial['pipe_hash'].update(packet);trial['pipe_packets']+=1;trial['pipe_bytes']+=len(packet)
      write(packet)
     async def observed_drain():
      start=ns();await drain()
      if trial and not trial.get('finished'):trial['max_drain_ns']=max(trial['max_drain_ns'],ns()-start)
     child.stdin.write=observed_write;child.stdin.drain=observed_drain
    return child
   finally:os.close(rd);os.close(wr)
 failed=asyncio.Event();media=FixtureMedia(SimpleNamespace(vccli_bin='fixture'),failed)
 grant=initial['grant'];control=SimpleNamespace(generation=grant['generation'],version=grant['controlVersion'],identity=grant['botIdentity'],room=grant['roomName'],humans=frozenset(grant['humanIdentities']),desired='running',muted=False)
 mock=Mock();app=web.Application();app.router.add_get('/v1/realtime',mock.ws);runner=web.AppRunner(app,access_log=None);await runner.setup();site=web.TCPSite(runner,'127.0.0.1',0);await site.start();port=site._server.sockets[0].getsockname()[1]
 http=aiohttp.ClientSession()
 class ObservedSocket:
  def __init__(self,socket):self.socket=socket
  async def send_str(self,payload):return await self.socket.send_str(payload)
  async def close(self):return await self.socket.close()
  async def receive(self):
   message=await self.socket.receive()
   if trial and message.type==aiohttp.WSMsgType.TEXT:
    event=json.loads(message.data)
    if event.get('type')=='response.output_audio.delta' and 'provider_audio' not in trial['points_ns']:trial['points_ns']['provider_audio']=ns()
   return message
 class ObservedHTTP:
  async def ws_connect(self,**kw):return ObservedSocket(await http.ws_connect(**kw))
 model=ProviderModel(base_url=f'http://127.0.0.1:{port}/v1',api_key='fixture-synthetic-nonauth',model='fixture-realtime',input_audio_transcription=None,tracing=None,http_session=ObservedHTTP(),max_session_duration=None,conn_options=APIConnectOptions(max_retry=0,timeout=5,liveness_timeout=5));session=model.session();tasks=set()
 async def generation(ev):
  try:
   async for message in ev.message_stream:
    async for frame in message.audio_stream:
     if trial and 'sdk_audio_frame' not in trial['points_ns']:trial['points_ns']['sdk_audio_frame']=ns()
     await media.output.capture_frame(frame)
   media.output.flush();playback=await media.output.wait_for_playout()
   req(not playback.interrupted)
   if trial:
    trial['points_ns']['pipe_finished']=ns();trial['playback_position']=playback.playback_position;trial['done'].set()
  except BaseException as e:
   if trial:trial['error']=type(e).__name__;trial['done'].set()
 def gen_created(ev):
  t=asyncio.create_task(generation(ev));tasks.add(t);t.add_done_callback(tasks.discard)
 session.on('generation_created',gen_created)
 async def input_pump():
  while not media.closed:
   frame=await media.frames.get()
   if frame is None:return
   if trial and not trial.get('committed'):
    vals=frame.data
    active=bool(vals) and sum(v*v for v in vals)/len(vals)>400**2
   else:active=False
   session.push_audio(frame)
   if active:trial['points_ns']['queue_end']=ns()
 async def finish_response(target):
  status='valid';reason=None
  try:
   await asyncio.wait_for(target['done'].wait(),8)
   if target.get('error'):raise RuntimeError(target['error'])
   req(not failed.is_set());nominal=target['response_samples']*4;padding=(-nominal)%1920
   req(target['pipe_bytes']==nominal+padding);req(abs(target['playback_position']-target['response_samples']/24000)<1e-8)
   req(media.output.total_discarded_samples==target['baseline']['total_discarded_samples']);req(media.output.total_unconfirmed_samples==target['baseline']['total_unconfirmed_samples'])
   req(media.output.total_payload_samples-target['baseline']['total_payload_samples']==target['response_samples']*2);req(media.output.total_drained_samples-target['baseline']['total_drained_samples']==target['response_samples']*2)
  except asyncio.TimeoutError:status='timeout';reason='sdk_or_pipe_timeout'
  except asyncio.CancelledError:raise
  except BaseException as e:status='failure';reason=type(e).__name__
  target['finished']=True
  emit('finished',attempt=target['attempt'],status=status,reason=reason,points_ns=target['points_ns'],integrity={'pipe_bytes':target['pipe_bytes'],'pipe_packets':target['pipe_packets'],'pipe_sha256':target['pipe_hash'].hexdigest(),'max_drain_ns':target['max_drain_ns'],'response_samples':target['response_samples'],'payload_samples':media.output.total_payload_samples-target['baseline']['total_payload_samples'],'drained_samples':media.output.total_drained_samples-target['baseline']['total_drained_samples'],'discarded_samples':media.output.total_discarded_samples-target['baseline']['total_discarded_samples'],'unconfirmed_samples':media.output.total_unconfirmed_samples-target['baseline']['total_unconfirmed_samples'],'provider_connections':mock.connections})
 async def cancel_finish():
  nonlocal finish_task
  if not finish_task:return
  if not finish_task.done():
   finish_task.cancel();done,pending=await asyncio.wait({finish_task},timeout=1)
   if pending:emit('cleanup_failure',category='finish_task_timeout')
  if finish_task.done() and not finish_task.cancelled():
   error=finish_task.exception()
   if error:emit('cleanup_failure',category=type(error).__name__)
  finish_task=None
 pump=None
 try:
  await media.start(control,grant);pump=asyncio.create_task(input_pump());await asyncio.wait_for(mock.session_ready.wait(),5);emit('ready',clock_ns=ns(),provider_connections=mock.connections)
  while True:
   cmd=json.loads(await reader.readline());op=cmd['op']
   if op=='clock':emit('clock',clock_ns=ns())
   elif op=='prepare':
    req((trial is None or trial.get('finished')) and (finish_task is None or finish_task.done()));trial=dict(cmd,points_ns={},pipe_hash=hashlib.sha256(),pipe_packets=0,pipe_bytes=0,max_drain_ns=0,done=asyncio.Event());trial['baseline']={k:getattr(media.output,k) for k in ['total_payload_samples','total_drained_samples','total_discarded_samples','total_unconfirmed_samples']};mock.trial=trial;emit('prepared',attempt=cmd['attempt'])
   elif op=='finish':
    req(trial is not None and (finish_task is None or finish_task.done()));finish_task=asyncio.create_task(finish_response(trial))
   elif op=='renew':
    target=trial;renew_started=ns();during_response=bool(target and not target.get('finished') and 'pipe_finished' not in target['points_ns']);old=(media.sid,media.say,media.listen,media.anchor,media.media_epoch);await media.renew(control,cmd['grant']);renew_completed=ns();req(trial is target);req(old==(media.sid,media.say,media.listen,media.anchor,media.media_epoch));during_response=during_response and bool(target and not target.get('finished') and 'pipe_finished' not in target['points_ns']);emit('renewed',same_sid_pipes_epoch=True,started_ns=renew_started,completed_ns=renew_completed,during_response=during_response)
   elif op=='clear':await media.receipt('output-clear','output-cleared');emit('cleared',native_receipt_validated=True)
   elif op=='close':
    media.fence();await cancel_finish();await media.aclose();req(all(p.returncode is not None for p in media.processes));req(not media.owns_session);emit('closed',all_reaped=True,owned_session=False);normal_close=True;break
 except BaseException as e:emit('failure',category=type(e).__name__,locations=[f'{Path(f.filename).name}:{f.lineno}' for f in traceback.extract_tb(e.__traceback__)][-5:],known_reason=str(e) if str(e) in ['vcd join rejected','vcd admission failed','vcd join failed','vcd policy rejected','vcd grant rejected','vcd admission unconfirmed','vcd cleanup unconfirmed'] else None)
 finally:
  if resume_handle:resume_handle.cancel()
  if stopped_pid:
   try:os.kill(stopped_pid,signal.SIGCONT)
   except ProcessLookupError:pass
  if pump:pump.cancel()
  await cancel_finish()
  for task in tasks:task.cancel()
  await asyncio.gather(*tasks,*([pump] if pump else []),return_exceptions=True)
  media.fence()
  try:await media.aclose()
  except BaseException as e:emit('cleanup_failure',category=type(e).__name__)
  if normal_close:
   await session.aclose();await model.aclose();await http.close()
  else:
   await http.close()
   try:await session.aclose()
   except BaseException as e:emit('cleanup_failure',category=type(e).__name__)
   await model.aclose()
  await runner.cleanup();transport.close()
try:asyncio.run(main())
except BaseException as e:
 emit('failure',category=type(e).__name__,locations=[f'{Path(f.filename).name}:{f.lineno}' for f in traceback.extract_tb(e.__traceback__)][-5:],phase='outer_lifecycle')
 sys.exit(2)
