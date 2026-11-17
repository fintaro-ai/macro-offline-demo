// MIT. Local synthetic regression only; no login, remote SFU or provider.
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {writeFileSync,existsSync,appendFileSync,readFileSync,mkdirSync} from 'node:fs';
import {randomBytes,randomUUID,randomInt,createHash} from 'node:crypto';
import {createServer as netServer} from 'node:net';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
const root=fileURLToPath(new URL('.',import.meta.url));
const depRequire=createRequire(resolve(process.env.LATENCY_NODE_DEPS??root+'node_modules','..','package.json'));
const {SignJWT,generateKeyPair,exportJWK,createLocalJWKSet}=await import(pathToFileURL(depRequire.resolve('jose')));
const {AccessToken,RoomServiceClient}=await import(pathToFileURL(depRequire.resolve('livekit-server-sdk')));
const {AudioFrame,AudioSource,AudioStream,LocalAudioTrack,Room,RoomEvent,TrackKind,TrackPublishOptions,TrackSource,dispose}=await import(pathToFileURL(depRequire.resolve('@livekit/rtc-node')));
depRequire(resolve(dirname(depRequire.resolve('@livekit/rtc-node')),'log.cjs')).log.level='silent';
const runtimeHome=resolve(process.env.LATENCY_RUNTIME_HOME??root+'home');mkdirSync(runtimeHome,{recursive:true});
const vcd=process.argv[2]??process.env.LATENCY_VCD_DIST??'/srv/test/pc-tool-dev2/DKS-549/local-call-harness/vcd-dist';
const adapter=process.argv[3]??process.env.LATENCY_ADAPTER??'/srv/test/pc-tool-dev2/DKS-846/lead/source/macro/services/voice_agent';
const {LiveKitConnector,participantPrefix}=await import(pathToFileURL(vcd+'/connectors/livekit/index.js'));
const {Registry}=await import(pathToFileURL(vcd+'/connectors/registry.js'));
const {SessionManager}=await import(pathToFileURL(vcd+'/core/sessions.js'));
const {createServer}=await import(pathToFileURL(vcd+'/core/server.js'));
const {createVerifier}=await import(pathToFileURL(vcd+'/core/auth.js'));
const exec=promisify(execFile),sleep=ms=>new Promise(r=>setTimeout(r,ms));
function assert(value,category){if(!value)throw Error(category);}
async function bounded(promise,ms,category){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(category)),ms);})]);}finally{clearTimeout(timer);}}
async function until(check,ms=8000){const end=performance.now()+ms;while(!await check()){if(performance.now()>end)throw Error('condition_timeout');await sleep(20);}}
async function port(){const s=netServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
function tone(samples,hz){let re=0,im=0,power=0;for(let i=0;i<samples.length;i++){const x=samples[i];power+=x*x;re+=x*Math.cos(2*Math.PI*hz*i/48000);im+=x*Math.sin(2*Math.PI*hz*i/48000);}return power?2*(re*re+im*im)/(samples.length*power):0;}
const report={scope:'LOCAL_SYNTHETIC_ADAPTER_REAL_CLI_VCD_SFU_ONLY',provider:'pinned_sdk_actual_loopback_websocket_mock_no_external_provider',isolation:'clean_env_loopback_bind_docker_host_network_no_namespace_egress_fence',real_login_verified:false,production_pass:false,result:'FAIL',events:[]};
let phase='setup',driver,docker,server,sessions,connector,peer,running=false,producer,driverDone,closed=false,driverEvents=[],stderrBytes=0,secretLeak=false;
const secrets=[],started=performance.now(),name='dks846-sfu-'+randomUUID(),apiKey=randomBytes(12).toString('hex'),apiSecret=randomBytes(32).toString('hex');secrets.push(apiKey,apiSecret);
let owner='fixture-owner-'+randomUUID(),human='synthetic-'+randomUUID(),generation=randomUUID(),roomName='local-'+randomUUID(),callId=randomUUID(),identity=participantPrefix(owner)+randomUUID();
const mainDeadline=setTimeout(async()=>{driver?.kill('SIGKILL');await exec('docker',['rm','-f',name]).catch(()=>{});writeFileSync(root+'result.json',JSON.stringify({...report,failure:{phase:'deadline',category:'hard_deadline'}})+'\n');process.exit(2);},3600000);
try{
  assert(existsSync(process.env.LATENCY_VCCLI_TEST_BIN??root+'vccli.test'),'fixture_binary_missing');
  await exec('docker',['image','inspect','livekit/livekit-server:v1.13.11','--format','{{.Id}}'],{timeout:3000});
  const p=await port(),tcp=await port(),udp=randomInt(20000,50000),url=`ws://127.0.0.1:${p}`;
  docker=spawn('docker',['run','--pull','never','--rm','--log-driver','none','-i','--name',name,'--network','host','livekit/livekit-server:v1.13.11','--config','/dev/stdin'],{env:{PATH:'/usr/local/bin:/usr/bin:/bin'},stdio:['pipe','ignore','ignore']});
  docker.stdin.on('error',()=>{});docker.stdin.end(`port: ${p}\nbind_addresses: [127.0.0.1]\nrtc:\n  node_ip: 127.0.0.1\n  use_external_ip: false\n  tcp_port: ${tcp}\n  udp_port: ${udp}\nkeys:\n  ${apiKey}: ${apiSecret}\nlogging:\n  level: error\n`);
  phase='sfu_start';await until(async()=>{try{return(await fetch(url.replace('ws:','http:'))).ok;}catch{return false;}},15000);
  const service=new RoomServiceClient(url.replace('ws:','http:'),apiKey,apiSecret);
  class Observed extends LiveKitConnector{opened=[];async join(...args){const p=await super.join(...args);this.opened.push(p);return p;}}
  connector=new Observed({macro:{url,macroOwnerSub:owner}});const registry=new Registry();registry.add(connector);sessions=new SessionManager({registry});sessions.start();
  const {privateKey,publicKey}=await generateKeyPair('RS256'),jwk={...await exportJWK(publicKey),kid:'fixture-key',alg:'RS256',use:'sig'};
  const issuer='https://auth.example.test',projectId='397905995252106880';
  const verifier=createVerifier({issuer,projectId,keySet:createLocalJWKSet({keys:[jwk]})});
  const bearer=await new SignJWT({[`urn:zitadel:iam:org:project:${projectId}:roles`]:{'vc.user':{'1':'fixture.test'}}}).setSubject(owner).setIssuer(issuer).setAudience([projectId]).setIssuedAt().setExpirationTime('60m').setProtectedHeader({alg:'RS256',kid:'fixture-key'}).sign(privateKey);secrets.push(bearer);
  server=createServer({registry,sessions,verifier});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  async function grant(){const now=Date.now();const token=await new SignJWT({iss:apiKey,sub:identity,exp:Math.floor(now/1000)+19,video:{room:roomName,roomJoin:true,canPublish:true,canSubscribe:true,canPublishData:false,canPublishSources:['microphone']},metadata:JSON.stringify({macroVoice:{version:1,generation,callId,workerId:'local-fixture-worker',controlVersion:1,humanIdentities:[human],leaseUntil:new Date(now+19000).toISOString()}}),attributes:{'macro.program':'bot','macro.voice.role':'speaking','macro.voice.generation':generation}}).setProtectedHeader({alg:'HS256'}).sign(new TextEncoder().encode(apiSecret));secrets.push(token);return{policyVersion:1,generation,controlVersion:1,botIdentity:identity,roomName,address:`livekit/macro/${roomName}`,humanIdentities:[human],leaseSeconds:20,expiresInSeconds:20,token};}
  phase='synthetic_peer';
  const room=new Room(),source=new AudioSource(48000,1,100),track=LocalAudioTrack.createAudioTrack('synthetic microphone',source);
  peer={room,source,track,readers:[],hits:[0,0,0,0,0,0],markers:[],frames:0,lastMarker:-1,markerRun:0};
  let activeTrial=null;
  room.on(RoomEvent.TrackSubscribed,(remote,_pub,participant)=>{if(participant.identity!==identity||remote.kind!==TrackKind.KIND_AUDIO)return;const reader=new AudioStream(remote,{sampleRate:48000,numChannels:1,frameSizeMs:20}).getReader();peer.readers.push(reader);void(async()=>{try{for(;;){const {value,done}=await reader.read();if(done)break;const t=activeTrial;if(!t)continue;const fraction=tone(value.data,t.frequency);if(fraction>.3){const stamp=Number(process.hrtime.bigint());t.hits++;if(!t.points_ns.sfu_signal)t.points_ns.sfu_signal=stamp;t.points_ns.sfu_last_signal=stamp;}}}catch{}})();});
  const t=new AccessToken(apiKey,apiSecret,{identity:human,ttl:3600});t.addGrant({roomJoin:true,room:roomName,canPublish:true,canSubscribe:true,canPublishData:false});const token=await t.toJwt();secrets.push(token);await room.connect(url,token);
  const options=new TrackPublishOptions();options.source=TrackSource.SOURCE_MICROPHONE;options.dtx=false;await room.localParticipant.publishTrack(track,options);
  const count=Number(process.env.LATENCY_COUNT??100),selected=process.env.LATENCY_SCENARIO??'all';
  assert(Number.isInteger(count)&&count>0&&count<=1000,'invalid_count');
  const scenarios=[
    {scenario:'first_short',response_samples:10800,warm:false,vad_ms:100,provider_ms:40,network_ms:0,backpressure_ms:0},
    {scenario:'warm_short',response_samples:10800,warm:true,vad_ms:100,provider_ms:40,network_ms:0,backpressure_ms:0},
    {scenario:'warm_multi',response_samples:49200,warm:true,vad_ms:100,provider_ms:40,network_ms:0,backpressure_ms:0},
    {scenario:'warm_renewal_multi',response_samples:49200,warm:true,renew:true,vad_ms:100,provider_ms:40,network_ms:0,backpressure_ms:0},
    {scenario:'warm_near90ms',response_samples:24000,warm:true,vad_ms:100,provider_ms:40,network_ms:0,backpressure_ms:90},
    {scenario:'warm_vad_network',response_samples:10800,warm:true,vad_ms:300,provider_ms:120,network_ms:60,backpressure_ms:0},
  ].filter(s=>selected==='all'||s.scenario===selected);
  assert(scenarios.length,'invalid_scenario');
  const out=resolve(root,process.env.LATENCY_OUT??'measurement');mkdirSync(out,{recursive:true});
  assert(!existsSync(out+'/samples.jsonl'),'output_exists');
  writeFileSync(root+'SCENARIOS.json',JSON.stringify(scenarios,null,2)+'\n');
  writeFileSync(out+'/manifest.json',JSON.stringify({scope:report.scope,provider:report.provider,count,scenarios,clock:'Linux CLOCK_MONOTONIC nanoseconds: Node hrtime.bigint and Python monotonic_ns; per-session bracket verifies common clock',quantile:'nearest_rank_ceil_p_times_n',planned_attempts:scenarios.length*count,max_attempts_per_scenario:Math.ceil(count*1.5),warmups_separate:true,limits:{pipe_write_ms:100,turn_flush_ms:500},gates:'No provider/human/release/production pass'},null,2)+'\n');
  let native=null,nativeSource=null,nativeReaders=null,flushes=0,sessionSerial=0,lastRenew=0,attempt=0,sessionClock=null;
  const ns=()=>Number(process.hrtime.bigint());
  async function startSession(){
    driverEvents=[];closed=false;sessionSerial++;generation=randomUUID();identity=participantPrefix(owner)+randomUUID();
    driver=spawn(process.env.LATENCY_PYTHON??adapter+'/.venv/bin/python',['-B',root+'driver.py',adapter],{detached:true,env:{PATH:'/usr/local/bin:/usr/bin:/bin',HOME:runtimeHome,PYTHONDONTWRITEBYTECODE:'1',RUST_LOG:'off',LATENCY_RUNTIME_HOME:runtimeHome,LATENCY_VCCLI_TEST_BIN:process.env.LATENCY_VCCLI_TEST_BIN??root+'vccli.test'},stdio:['pipe','pipe','pipe']});
    let text='';driver.stdout.on('data',b=>{if(secrets.some(s=>b.includes(s)))secretLeak=true;text+=b.toString();let at;while((at=text.indexOf('\n'))>=0){const line=text.slice(0,at);text=text.slice(at+1);try{driverEvents.push(JSON.parse(line));}catch{}}});driver.stderr.on('data',b=>{stderrBytes+=b.length;if(secrets.some(s=>b.includes(s)))secretLeak=true;});driver.stdin.on('error',()=>{});driverDone=new Promise(r=>driver.once('close',code=>{closed=true;r(code??-1);}));
    await event('boot_ready');command({endpoint:`ws://127.0.0.1:${server.address().port}/v1/ws`,bearer,grant:await grant()});await event('ready');
    native=connector.opened.at(-1);await until(()=>native.readers.size===1);nativeSource=native.source;nativeReaders=[...native.readers.values()];flushes=0;native.on('flush',()=>{flushes++;});
    const originalCapture=native.source.captureFrame.bind(native.source);native.source.captureFrame=async frame=>{const t=activeTrial;if(t){const b=Buffer.from(frame.data.buffer,frame.data.byteOffset,frame.data.byteLength);if(b.some(x=>x!==0)){if(!t.points_ns.native_input)t.points_ns.native_input=ns();t.native_hash.update(b);t.native_bytes+=b.length;t.native_packets++;}}return await originalCapture(frame);};
    const before=ns();command({op:'clock'});const c=await event('clock');const after=ns();assert(c.clock_ns>=before&&c.clock_ns<=after,'clock_domain_mismatch');sessionClock={bracket_ns:after-before,same_clock_verified:true};lastRenew=Date.now();
  }
  function command(v){driver.stdin.write(JSON.stringify(v)+'\n');}
  async function event(op,timeout=12000){let found;await until(()=>{assert(!secretLeak,'driver_secret_exposure');const f=driverEvents.find(e=>e.op==='failure');if(f){report.driver_failure=f;throw Error('driver_'+f.category);}const i=driverEvents.findIndex(e=>e.op===op);if(i>=0){found=driverEvents.splice(i,1)[0];return true;}return closed;},timeout);assert(found,'driver_'+op+'_missing');return found;}
  async function renew(){const before=flushes;command({op:'renew',grant:await grant()});const r=await event('renewed');assert(r.same_sid_pipes_epoch&&native.source===nativeSource&&nativeReaders.every(r=>[...native.readers.values()].includes(r))&&flushes===before,'renewal_mutated_media');lastRenew=Date.now();return {same_sid_pipes_epoch:true,native_source_readers_preserved:true,native_renewal_flushes:0};}
  async function stopSession(){activeTrial=null;command({op:'close'});const c=await event('closed');assert(c.all_reaped&&!c.owned_session,'child_cleanup_unconfirmed');assert(await bounded(driverDone,4000,'driver_exit_timeout')===0,'driver_exit_failed');await until(()=>sessions.sessionCount===0);assert(native.source.closed&&native.output.size===0&&native.readers.size===0,'native_cleanup_failed');driver=null;}
  async function runTrial(s,index,warmup=false){
    const id=++attempt,t={scenario:s.scenario,attempt:index,warmup,status:'failure',reason:null,path:'synthetic_mic_sfu_vcd_cli_sdk_websocket_adapter_cli_vcd_sfu',points_ns:{},fixture:{vad_ms:s.vad_ms,provider_ms:s.provider_ms,network_ms:s.network_ms,backpressure_ms:s.backpressure_ms},integrity:{},frequency:1100+220*(id%4),native_hash:createHash('sha256'),native_bytes:0,native_packets:0,hits:0,session:sessionSerial,clock:sessionClock};
    appendFileSync(out+'/attempts.jsonl',JSON.stringify({scenario:s.scenario,attempt:index,warmup,started_ns:ns()})+'\n');
    activeTrial=t;let silence=true,silenceTask;
    try{
      command({op:'prepare',attempt:id,response_samples:s.response_samples,frequency:t.frequency,fixture:t.fixture});await event('prepared');
      for(let n=0;n<10;n++){const data=new Int16Array(960);for(let i=0;i<960;i++)data[i]=Math.round(7000*Math.sin(2*Math.PI*440*(n*960+i)/48000));await source.captureFrame(new AudioFrame(data,48000,1,960));if(n===9)t.points_ns.mic_end=ns();else await sleep(20);}
      await source.waitForPlayout();t.points_ns.sourcequeue_end=ns();
      silenceTask=(async()=>{while(silence){await source.captureFrame(new AudioFrame(new Int16Array(960),48000,1,960));await sleep(20);}})();
      command({op:'finish'});
      let renewalPromise;if(s.renew)renewalPromise=(async()=>{await until(()=>t.points_ns.native_input,4000);await sleep(100);return renew();})();
      const finished=await event('finished',12000);Object.assign(t.points_ns,finished.points_ns);Object.assign(t.integrity,finished.integrity);t.status=finished.status;t.reason=finished.reason;
      if(renewalPromise)t.integrity.renewal=await renewalPromise;
      await until(()=>t.native_bytes>=t.integrity.pipe_bytes,3000);await sleep(400);
      t.integrity.native_bytes=t.native_bytes;t.integrity.native_packets=t.native_packets;t.integrity.native_sha256=t.native_hash.digest('hex');t.integrity.native_matches_pipe=t.native_bytes===t.integrity.pipe_bytes&&t.integrity.native_sha256===t.integrity.pipe_sha256;t.integrity.receiver_hits=t.hits;
      assert(t.status==='valid','driver_trial_'+t.status);assert(t.integrity.native_matches_pipe,'native_pipe_mismatch');assert(t.hits>=Math.floor(s.response_samples/24000*50*.5),'receiver_response_incomplete');
      for(const key of ['mic_end','sourcequeue_end','queue_end','commit','provider_audio','cli_packet','native_input','sfu_signal'])assert(Number.isSafeInteger(t.points_ns[key]),'missing_point_'+key);
      assert(t.points_ns.provider_audio>=t.points_ns.commit&&t.points_ns.cli_packet>=t.points_ns.provider_audio&&t.points_ns.native_input>=t.points_ns.cli_packet&&t.points_ns.sfu_signal>=t.points_ns.native_input,'timing_order_invalid');
      if(s.backpressure_ms)assert(t.integrity.max_drain_ns>=50e6&&t.integrity.max_drain_ns<100e6,'backpressure_not_observed');
    }catch(e){if(t.status==='valid')t.status='failure';t.reason=/^[a-zA-Z0-9_]+$/.test(e.message)?e.message:e.name;}
    finally{silence=false;if(silenceTask)await bounded(silenceTask,1000,'silence_cleanup');activeTrial=null;delete t.native_hash;delete t.native_bytes;delete t.native_packets;delete t.hits;delete t.frequency;appendFileSync(out+(warmup?'/warmups.jsonl':'/samples.jsonl'),JSON.stringify(t)+'\n');}
    return t;
  }
  const outcomes=[];
  for(const s of scenarios){
    phase=s.scenario;let valid=0,attempts=0,warmups=0,failures=0;
    async function ensureSession(){if(!driver){await startSession();if(s.warm){const w=await runTrial({...s,renew:false,backpressure_ms:0,response_samples:10800},++warmups,true);assert(w.status==='valid','warmup_failed');}}}
    while(valid<count&&attempts<Math.ceil(count*1.5)){
      attempts++;let reset=!s.warm;
      try{await ensureSession();if(s.warm&&Date.now()-lastRenew>9000)await renew();const t=await runTrial(s,attempts);if(t.status==='valid')valid++;else{failures++;reset=true;}}
      catch(e){failures++;reset=true;appendFileSync(out+'/samples.jsonl',JSON.stringify({scenario:s.scenario,attempt:attempts,warmup:false,status:'failure',reason:/^[a-zA-Z0-9_]+$/.test(e.message)?e.message:e.name,path:'synthetic_mic_sfu_vcd_cli_sdk_websocket_adapter_cli_vcd_sfu',points_ns:{},fixture:{vad_ms:s.vad_ms,provider_ms:s.provider_ms,network_ms:s.network_ms,backpressure_ms:s.backpressure_ms},integrity:{},session:sessionSerial})+'\n');}
      if(reset&&driver)await stopSession();
      // Preserve a healthy warm session; failed trials require a fresh one.
      if(driver&&driverEvents.some(e=>e.op==='failure'))await stopSession();
    }
    if(driver)await stopSession();outcomes.push({scenario:s.scenario,planned_valid:count,attempts,valid,failures,warmups,unattempted_target:Math.max(0,count-valid)});writeFileSync(out+'/outcomes.json',JSON.stringify(outcomes,null,2)+'\n');assert(valid===count,'insufficient_valid_'+s.scenario);
  }
  report.completed_attempts=attempt;report.output_directory=out;report.result='PASS_LOCAL_SYNTHETIC_SDK_CLI_VCD_SFU_DISTRIBUTION_ONLY';
}catch(e){report.failure={phase,category:/^[a-zA-Z0-9_]+$/.test(e.message)?e.message:e.name};}
finally{
  const errors=[];async function clean(cat,p,ms){try{await bounded(p,ms,cat);}catch{errors.push(cat);}}
  if(driver&&!closed){driver.kill('SIGTERM');await clean('driver_close',driverDone,5000);}
  if(driver)try{process.kill(-driver.pid,'SIGKILL');}catch(e){if(e.code!=='ESRCH')errors.push('driver_group_close');}
  if(peer)await clean('peer_close',(async()=>{await Promise.all(peer.readers.map(r=>r.cancel()));await peer.room.disconnect();await peer.track.close(false);await peer.source.close();})(),4000);
  if(sessions)await clean('sessions_close',sessions.stop(),4000);
  if(server){server.closeAllConnections();await clean('vcd_close',new Promise(r=>server.close(r)),2000);}
  await clean('container_remove',exec('docker',['rm','-f',name],{timeout:15000}).catch(e=>{if(!String(e.stderr).includes('No such container'))throw e;}),15500);docker?.stdin.destroy();
  const probe=await exec('docker',['ps','-aq','--filter',`name=^${name}$`],{timeout:3000}).catch(()=>({stdout:'unknown'}));report.resources_removed=probe.stdout.trim()==='';if(!report.resources_removed||errors.length)report.result='FAIL';
  try{dispose();}catch{errors.push('native_dispose');report.result='FAIL';}
  report.cleanup_failures=errors;report.driver_stderr_bytes=stderrBytes;report.total_ms=Math.round(performance.now()-started);
  const serialized=JSON.stringify(report,null,2);assert(!secrets.some(s=>serialized.includes(s)),'report_secret_exposure');writeFileSync(root+`attempt-${Date.now()}.json`,serialized+'\n');writeFileSync(root+'result.json',serialized+'\n');console.log(serialized);clearTimeout(mainDeadline);process.exitCode=report.result.startsWith('PASS')?0:2;
}
