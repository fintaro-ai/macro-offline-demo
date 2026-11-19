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
let abortReason=null,cleanupPromise=null,rejectAbort;
const abortPromise=new Promise((_,reject)=>{rejectAbort=reject;});abortPromise.catch(()=>{});
function checkAbort(){if(abortReason)throw Error(abortReason);}
function requestAbort(reason){if(abortReason)return;abortReason=reason;process.exitCode=2;resourceRecord('abort',{category:reason});report.result='FAIL';report.failure={phase:'abort',category:reason};rejectAbort(Error(reason));void cleanup();}
const exec=promisify(execFile),sleep=ms=>{checkAbort();return Promise.race([new Promise(r=>setTimeout(r,ms)),abortPromise]);};
function assert(value,category){if(!value)throw Error(category);}
async function cleanupBounded(promise,ms,category){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(category)),ms);})]);}finally{clearTimeout(timer);}}
async function bounded(promise,ms,category){checkAbort();return await Promise.race([cleanupBounded(promise,ms,category),abortPromise]);}
async function until(check,ms=8000){const end=performance.now()+ms;for(;;){checkAbort();if(await check())return;if(performance.now()>end)throw Error('condition_timeout');await sleep(20);}}
async function port(){const s=netServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
function tone(samples,hz){let re=0,im=0,power=0;for(let i=0;i<samples.length;i++){const x=samples[i];power+=x*x;re+=x*Math.cos(2*Math.PI*hz*i/48000);im+=x*Math.sin(2*Math.PI*hz*i/48000);}return power?2*(re*re+im*im)/(samples.length*power):0;}
const report={scope:'LOCAL_SYNTHETIC_ADAPTER_REAL_CLI_VCD_SFU_ONLY',provider:'pinned_sdk_actual_loopback_websocket_mock_no_external_provider',isolation:'clean_env_loopback_bind_docker_host_network_no_namespace_egress_fence',real_login_verified:false,production_pass:false,result:'FAIL',events:[]};
let phase='setup',driver,docker,server,sessions,connector,peer,running=false,producer,driverDone,closed=false,driverEvents=[],stderrBytes=0,secretLeak=false;
const secrets=[],started=performance.now(),name='dks846-sfu-'+randomUUID(),apiKey=randomBytes(12).toString('hex'),apiSecret=randomBytes(32).toString('hex');secrets.push(apiKey,apiSecret);
let owner='fixture-owner-'+randomUUID(),human='synthetic-'+randomUUID(),generation=randomUUID(),roomName='local-'+randomUUID(),callId=randomUUID(),identity=participantPrefix(owner)+randomUUID();
const mainDeadline=setTimeout(()=>requestAbort('hard_deadline'),3600000);
process.on('SIGTERM',()=>requestAbort('signal_SIGTERM'));process.on('SIGINT',()=>requestAbort('signal_SIGINT'));
process.on('unhandledRejection',()=>requestAbort('unhandled_rejection'));

async function cleanup(){
  if(cleanupPromise)return await cleanupPromise;
  cleanupPromise=(async()=>{
  const errors=[];async function clean(cat,p,ms){try{await cleanupBounded(p,ms,cat);}catch{errors.push(cat);}}
  if(driver){
    const pgid=driver.pid;const signalGroup=sig=>{try{process.kill(-pgid,sig);}catch(e){if(e.code!=='ESRCH')errors.push('driver_group_'+sig);}};
    signalGroup('SIGCONT');signalGroup('SIGTERM');
    if(!closed){try{await cleanupBounded(driverDone,5000,'driver_term_timeout');}catch{report.driver_required_sigkill=true;}}
    signalGroup('SIGKILL');if(!closed)await clean('driver_kill_reap',driverDone,2000);
    report.driver_group_stop_cleanup=true;
  }
  if(peer)await clean('peer_close',(async()=>{await Promise.all(peer.readers.map(r=>r.cancel()));await peer.room.disconnect();await peer.track.close(false);await peer.source.close();})(),4000);
  if(sessions)await clean('sessions_close',sessions.stop(),4000);
  if(server){server.closeAllConnections();await clean('vcd_close',new Promise(r=>server.close(r)),2000);}
  await clean('container_remove',exec('docker',['rm','-f',name],{timeout:15000}).catch(e=>{if(!String(e.stderr).includes('No such container'))throw e;}),15500);docker?.stdin.destroy();
  const probe=await exec('docker',['ps','-aq','--filter',`name=^${name}$`],{timeout:3000}).catch(()=>({stdout:'unknown'}));report.resources_removed=probe.stdout.trim()==='';if(!report.resources_removed||errors.length)report.result='FAIL';
  try{dispose();}catch{errors.push('native_dispose');report.result='FAIL';}
  report.cleanup_failures=errors;
  })();return await cleanupPromise;
}

let resourceJournal=null;
function resourceRecord(event,values={}){if(resourceJournal)appendFileSync(resourceJournal,JSON.stringify({event,node_pid:process.pid,container_name:name,...values})+'\n');}

try{
  const count=Number(process.env.LATENCY_COUNT??100),selected=process.env.LATENCY_SCENARIO??'all';
  assert(Number.isInteger(count)&&count>0&&count<=1000,'invalid_count');
  const maxAttempts=process.env.LATENCY_MAX_ATTEMPTS===undefined?Math.ceil(count*1.5):Number(process.env.LATENCY_MAX_ATTEMPTS);
  assert(Number.isInteger(maxAttempts)&&maxAttempts>=count&&maxAttempts<=1000,'invalid_max_attempts');
  const plannedOut=resolve(root,process.env.LATENCY_OUT??'measurement');mkdirSync(plannedOut,{recursive:true});
  assert(!existsSync(plannedOut+'/samples.jsonl')&&!existsSync(plannedOut+'/resources.jsonl'),'output_exists');
  resourceJournal=plannedOut+'/resources.jsonl';resourceRecord('fixture_start');
  assert(existsSync(process.env.LATENCY_VCCLI_TEST_BIN??root+'vccli.test'),'fixture_binary_missing');
  await exec('docker',['image','inspect','livekit/livekit-server:v1.13.11','--format','{{.Id}}'],{timeout:3000});
  const p=await port(),tcp=await port(),udp=randomInt(20000,50000),url=`ws://127.0.0.1:${p}`;
  checkAbort();resourceRecord('container_start_requested');docker=spawn('docker',['run','--pull','never','--rm','--log-driver','none','-i','--name',name,'--network','host','livekit/livekit-server:v1.13.11','--config','/dev/stdin'],{env:{PATH:'/usr/local/bin:/usr/bin:/bin'},stdio:['pipe','ignore','ignore']});
  docker.stdin.on('error',()=>{});docker.stdin.end(`port: ${p}\nbind_addresses: [127.0.0.1]\nrtc:\n  node_ip: 127.0.0.1\n  use_external_ip: false\n  tcp_port: ${tcp}\n  udp_port: ${udp}\nkeys:\n  ${apiKey}: ${apiSecret}\nlogging:\n  level: error\n`);
  phase='sfu_start';await until(async()=>{try{return(await fetch(url.replace('ws:','http:'))).ok;}catch{return false;}},15000);
  const service=new RoomServiceClient(url.replace('ws:','http:'),apiKey,apiSecret);
  class Observed extends LiveKitConnector{opened=[];async join(...args){const p=await super.join(...args);this.opened.push(p);return p;}}
  connector=new Observed({macro:{url,macroOwnerSub:owner}});const registry=new Registry();registry.add(connector);sessions=new SessionManager({registry});sessions.start();
  const {privateKey,publicKey}=await generateKeyPair('RS256'),jwk={...await exportJWK(publicKey),kid:'fixture-key',alg:'RS256',use:'sig'};
  checkAbort();const issuer='https://auth.example.test',projectId='397905995252106880';
  const verifier=createVerifier({issuer,projectId,keySet:createLocalJWKSet({keys:[jwk]})});
  const bearer=await new SignJWT({[`urn:zitadel:iam:org:project:${projectId}:roles`]:{'vc.user':{'1':'fixture.test'}}}).setSubject(owner).setIssuer(issuer).setAudience([projectId]).setIssuedAt().setExpirationTime('60m').setProtectedHeader({alg:'RS256',kid:'fixture-key'}).sign(privateKey);secrets.push(bearer);
  checkAbort();server=createServer({registry,sessions,verifier});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  async function grant(){const now=Date.now();const token=await new SignJWT({iss:apiKey,sub:identity,exp:Math.floor(now/1000)+19,video:{room:roomName,roomJoin:true,canPublish:true,canSubscribe:true,canPublishData:false,canPublishSources:['microphone']},metadata:JSON.stringify({macroVoice:{version:1,generation,callId,workerId:'local-fixture-worker',controlVersion:1,humanIdentities:[human],leaseUntil:new Date(now+19000).toISOString()}}),attributes:{'macro.program':'bot','macro.voice.role':'speaking','macro.voice.generation':generation}}).setProtectedHeader({alg:'HS256'}).sign(new TextEncoder().encode(apiSecret));secrets.push(token);return{policyVersion:1,generation,controlVersion:1,botIdentity:identity,roomName,address:`livekit/macro/${roomName}`,humanIdentities:[human],leaseSeconds:20,expiresInSeconds:20,token};}
  checkAbort();phase='synthetic_peer';
  const room=new Room(),source=new AudioSource(48000,1,100),track=LocalAudioTrack.createAudioTrack('synthetic microphone',source);
  peer={room,source,track,readers:[],hits:[0,0,0,0,0,0],markers:[],frames:0,lastMarker:-1,markerRun:0};
  let activeTrial=null;
  room.on(RoomEvent.TrackSubscribed,(remote,_pub,participant)=>{if(participant.identity!==identity||remote.kind!==TrackKind.KIND_AUDIO)return;const reader=new AudioStream(remote,{sampleRate:48000,numChannels:1,frameSizeMs:20}).getReader();peer.readers.push(reader);void(async()=>{try{for(;;){const {value,done}=await reader.read();if(done)break;const t=activeTrial;if(!t)continue;const fraction=tone(value.data,t.frequency);if(fraction>.3){const stamp=Number(process.hrtime.bigint());t.hits++;if(!t.points_ns.sfu_signal)t.points_ns.sfu_signal=stamp;t.points_ns.sfu_last_signal=stamp;}}}catch{}})();});
  const t=new AccessToken(apiKey,apiSecret,{identity:human,ttl:3600});t.addGrant({roomJoin:true,room:roomName,canPublish:true,canSubscribe:true,canPublishData:false});const token=await t.toJwt();secrets.push(token);await room.connect(url,token);checkAbort();
  const options=new TrackPublishOptions();options.source=TrackSource.SOURCE_MICROPHONE;options.dtx=false;await room.localParticipant.publishTrack(track,options);checkAbort();
  const renewalFailureTest=process.env.LATENCY_TEST_ONLY==='1'&&count===1&&selected==='warm_renewal_multi'&&process.env.LATENCY_TEST_RENEWAL_FAILURE==='1';let renewalFailureInjected=false;
  const fixtureTestMode=process.env.LATENCY_TEST_ONLY==='1'&&count===1?process.env.LATENCY_TEST_ABORT_MODE:null;
  assert(!fixtureTestMode||['hard_deadline','wait_signal'].includes(fixtureTestMode),'invalid_fixture_test_mode');
  const recoveryTestMode=process.env.LATENCY_TEST_ONLY==='1'&&count===2?process.env.LATENCY_TEST_RECOVERY_MODE:null;
  assert(!recoveryTestMode||selected==='first_short'&&['reader_timeout','driver_exit'].includes(recoveryTestMode),'invalid_recovery_test_mode');
  assert(Number.isInteger(count)&&count>0&&count<=1000,'invalid_count');report.count=count;report.required_valid_per_scenario=count;report.distribution_minimum=100;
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
  writeFileSync(out+'/manifest.json',JSON.stringify({scope:report.scope,provider:report.provider,count,scenarios,clock:'Linux CLOCK_MONOTONIC nanoseconds: Node hrtime.bigint and Python monotonic_ns; per-session bracket verifies common clock',quantile:'nearest_rank_ceil_p_times_n',planned_attempts:scenarios.length*count,max_attempts_per_scenario:maxAttempts,warmups_separate:true,setup_limits:{driver_boot_ms:45000},limits:{pipe_write_ms:100,turn_flush_ms:500},gates:'No provider/human/release/production pass'},null,2)+'\n');
  let native=null,nativeSource=null,nativeReaders=null,flushes=0,sessionSerial=0,lastRenew=0,attempt=0,sessionClock=null,setupPhase=null;
  const recoveryRows=[];
  const ns=()=>Number(process.hrtime.bigint());
  async function startSession(){
    checkAbort();driverEvents=[];closed=false;native=null;sessionClock=null;sessionSerial++;generation=randomUUID();identity=participantPrefix(owner)+randomUUID();setupPhase='driver_spawn';
    driver=spawn(process.env.LATENCY_PYTHON??adapter+'/.venv/bin/python',['-B',root+'driver.py',adapter],{detached:true,env:{PATH:'/usr/local/bin:/usr/bin:/bin',HOME:runtimeHome,PYTHONDONTWRITEBYTECODE:'1',RUST_LOG:'off',LATENCY_RUNTIME_HOME:runtimeHome,LATENCY_VCCLI_TEST_BIN:process.env.LATENCY_VCCLI_TEST_BIN??root+'vccli.test',LATENCY_TEST_STOP_CLI:fixtureTestMode?'1':'0'},stdio:['pipe','pipe','pipe']});resourceRecord('driver_start',{driver_pid:driver.pid,driver_pgid:driver.pid,session:sessionSerial});
    let text='';driver.stdout.on('data',b=>{if(secrets.some(s=>b.includes(s)))secretLeak=true;text+=b.toString();let at;while((at=text.indexOf('\n'))>=0){const line=text.slice(0,at);text=text.slice(at+1);try{const e=JSON.parse(line);driverEvents.push(e);if(e.op==='fixture_cli_stopped'){assert(fixtureTestMode,'unexpected_fixture_event');writeFileSync(out+'/fixture-stopped.json',JSON.stringify({node_pid:process.pid,driver_pid:driver.pid,cli_pid:e.pid,stopped:true})+'\n');if(fixtureTestMode==='hard_deadline')requestAbort('hard_deadline');}}catch{}}});driver.stderr.on('data',b=>{stderrBytes+=b.length;if(secrets.some(s=>b.includes(s)))secretLeak=true;});driver.stdin.on('error',()=>{});driverDone=new Promise(r=>driver.once('close',code=>{closed=true;r(code??-1);}));
    setupPhase='driver_boot';await event('boot_ready',45000);setupPhase='media_admission';command({endpoint:`ws://127.0.0.1:${server.address().port}/v1/ws`,bearer,grant:await grant()});await event('ready');
    native=connector.opened.at(-1);setupPhase='native_reader_start';
    if(recoveryTestMode&&sessionSerial===1){
      await until(()=>native.readers.size===1);
      const children=readFileSync(`/proc/${driver.pid}/task/${driver.pid}/children`,'utf8').trim().split(/\s+/).filter(Boolean).map(Number);
      writeFileSync(out+'/recovery-injected.json',JSON.stringify({mode:recoveryTestMode,node_pid:process.pid,driver_pid:driver.pid,cli_pids:children,native_readers_before:native.readers.size})+'\n');
      if(recoveryTestMode==='reader_timeout'){
        native.subscribe=()=>{};for(const sid of [...native.readers.keys()])native.cancelReader(sid);
        assert(native.readers.size===0,'injected_reader_retained');
      }
      else{process.kill(driver.pid,'SIGKILL');await bounded(driverDone,3000,'injected_driver_exit_timeout');await event('closed',1000);}
    }
    await until(()=>native.readers.size===1);nativeSource=native.source;nativeReaders=[...native.readers.values()];flushes=0;native.on('flush',()=>{flushes++;});
    const originalCapture=native.source.captureFrame.bind(native.source);native.source.captureFrame=async frame=>{const t=activeTrial;if(t){const b=Buffer.from(frame.data.buffer,frame.data.byteOffset,frame.data.byteLength);if(b.some(x=>x!==0)){if(!t.points_ns.native_input)t.points_ns.native_input=ns();t.native_hash.update(b);t.native_bytes+=b.length;t.native_packets++;}}return await originalCapture(frame);};
    setupPhase='clock';const before=ns();command({op:'clock'});const c=await event('clock');const after=ns();assert(Number.isSafeInteger(c.clock_ns)&&c.clock_ns>=before&&c.clock_ns<=after,'clock_domain_mismatch');sessionClock={node_before_ns:before,python_stamp_ns:c.clock_ns,node_after_ns:after,bracket_ns:after-before,same_clock_verified:true};lastRenew=Date.now();setupPhase=null;
  }
  function command(v){driver.stdin.write(JSON.stringify(v)+'\n');}
  async function event(op,timeout=12000,expectedDriver=driver){let found;await until(()=>{assert(driver===expectedDriver,'driver_replaced');assert(!secretLeak,'driver_secret_exposure');const f=driverEvents.find(e=>e.op==='failure');if(f){report.driver_failure=f;throw Error('driver_'+f.category);}const i=driverEvents.findIndex(e=>e.op===op);if(i>=0){found=driverEvents.splice(i,1)[0];return true;}return closed;},timeout);assert(found,'driver_'+op+'_missing');return found;}
  async function renew(injectFailure=false){const expectedDriver=driver,before=flushes,g=await grant();assert(driver===expectedDriver,'driver_replaced');if(injectFailure){const claims=JSON.parse(Buffer.from(g.token.split('.')[1],'base64url').toString());claims.attributes['macro.voice.generation']='fixture-invalid-generation';g.token=await new SignJWT(claims).setProtectedHeader({alg:'HS256'}).sign(new TextEncoder().encode(apiSecret));try{await connector.resolve(['macro',roomName],undefined,{identity:{sub:owner,roles:['vc.user'],expiresAt:Date.now()+60000},livekit:{token:g.token}});}catch(error){writeFileSync(out+'/renewal-rejection.json',JSON.stringify({native_validation_rejected:true,code:error.code==='forbidden'?'forbidden':'unexpected',generation_finished_observed:Boolean(activeTrial?.points_ns.pipe_finished)})+'\n');throw error;}throw Error('fixture_invalid_grant_accepted');}command({op:'renew',grant:g});const r=await event('renewed',12000,expectedDriver);assert(r.same_sid_pipes_epoch&&native.source===nativeSource&&nativeReaders.every(r=>[...native.readers.values()].includes(r))&&flushes===before,'renewal_mutated_media');lastRenew=Date.now();return {same_sid_pipes_epoch:true,native_source_readers_preserved:true,native_renewal_flushes:0,started_ns:r.started_ns,completed_ns:r.completed_ns,during_response:r.during_response};}
  async function stopSession(){activeTrial=null;command({op:'close'});const c=await event('closed');assert(c.all_reaped&&!c.owned_session,'child_cleanup_unconfirmed');assert(await bounded(driverDone,4000,'driver_exit_timeout')===0,'driver_exit_failed');await until(()=>sessions.sessionCount===0);assert(native.source.closed&&native.output.size===0&&native.readers.size===0,'native_cleanup_failed');driver=null;}
  async function recoverSession(reason){
    activeTrial=null;const row={scenario:phase,session:sessionSerial,reason,setup_phase:setupPhase,native_session_acquired:Boolean(native),adapter_closed_receipt:false,forced_local_cleanup:true};
    const current=driver;
    if(current){
      const group=sig=>{try{process.kill(-current.pid,sig);}catch(e){if(e.code!=='ESRCH')throw Error('recovery_group_signal_failed');}};
      group('SIGCONT');group('SIGTERM');
      if(!closed){try{await cleanupBounded(driverDone,5000,'recovery_term_timeout');}catch{row.required_sigkill=true;}}
      group('SIGKILL');if(!closed)await cleanupBounded(driverDone,2000,'recovery_driver_reap_failed');
      row.driver_exit_confirmed=closed;row.driver_exit_code=await driverDone;
    }
    const owned=[...sessions.bySid.values()].filter(s=>s.owner===owner&&s.ps===native);
    assert([...sessions.bySid.values()].every(s=>owned.includes(s)),'recovery_foreign_session');
    await cleanupBounded(Promise.all(owned.map(s=>sessions.close(s,'fixture failed attempt recovery'))),5000,'recovery_native_close_failed');
    if(native)await cleanupBounded(native.leave(),4000,'recovery_native_leave_failed');
    await cleanupBounded(Promise.allSettled([...sessions.closing]),4000,'recovery_pending_close_failed');
    assert(sessions.sessionCount===0,'recovery_session_retained');
    if(native)assert(native.closed&&native.source.closed&&native.output.size===0&&native.readers.size===0,'recovery_native_retained');
    assert(!sessions.pending.size,'recovery_pending_join');
    row.native_closed=true;row.sessions_remaining=0;row.driver_failures=driverEvents.filter(e=>['failure','cleanup_failure'].includes(e.op));
    assert(!secretLeak,'driver_secret_exposure');
    recoveryRows.push(row);appendFileSync(out+'/recoveries.jsonl',JSON.stringify(row)+'\n');
    driver=null;native=null;setupPhase=null;
  }
  async function runTrial(s,index,warmup=false){
    const id=++attempt,t={scenario:s.scenario,attempt:index,warmup,status:'failure',reason:null,path:'synthetic_mic_sfu_vcd_cli_sdk_websocket_adapter_cli_vcd_sfu',points_ns:{},fixture:{vad_ms:s.vad_ms,provider_ms:s.provider_ms,network_ms:s.network_ms,backpressure_ms:s.backpressure_ms},integrity:{},frequency:1100+220*(id%4),native_hash:createHash('sha256'),native_bytes:0,native_packets:0,hits:0,session:sessionSerial,clock:sessionClock};
    if(warmup)appendFileSync(out+'/attempts.jsonl',JSON.stringify({scenario:s.scenario,attempt:index,warmup:true,started_ns:ns()})+'\n');
    activeTrial=t;let silence=true,silenceTask,trialPhase='prepare',renewalPromise,renewalCancelled=false;
    try{
      command({op:'prepare',attempt:id,response_samples:s.response_samples,frequency:t.frequency,fixture:t.fixture});await event('prepared');
      trialPhase='synthetic_question';for(let n=0;n<10;n++){const data=new Int16Array(960);for(let i=0;i<960;i++)data[i]=Math.round(7000*Math.sin(2*Math.PI*440*(n*960+i)/48000));if(n===0)t.points_ns.mic_start=ns();await source.captureFrame(new AudioFrame(data,48000,1,960));if(n===9)t.points_ns.mic_end=ns();else await sleep(20);}
      trialPhase='sourcequeue';await source.waitForPlayout();t.points_ns.sourcequeue_end=ns();
      silenceTask=(async()=>{while(silence){await source.captureFrame(new AudioFrame(new Int16Array(960),48000,1,960));await sleep(20);}})();
      command({op:'finish'});
      if(s.renew){const injectFailure=renewalFailureTest&&!renewalFailureInjected;if(injectFailure)renewalFailureInjected=true;
        renewalPromise=(async()=>{await until(()=>{assert(!renewalCancelled&&activeTrial===t,'renewal_cancelled');return t.points_ns.native_input;},4000);await sleep(100);assert(!renewalCancelled&&activeTrial===t,'renewal_cancelled');if(injectFailure)writeFileSync(out+'/renewal-injected.json',JSON.stringify({session:sessionSerial,native_input_observed:true,generation_finished_observed:Boolean(t.points_ns.pipe_finished),requested_ns:ns()})+'\n');return renew(injectFailure);})().then(value=>({ok:true,value}),error=>{t.renewal_failure=/^[a-zA-Z0-9_]+$/.test(error.message)?error.message:error.name;return{ok:false,error};});
      }
      trialPhase='provider_and_pipe';const finished=await event('finished',12000);Object.assign(t.points_ns,finished.points_ns);Object.assign(t.integrity,finished.integrity);t.status=finished.status;t.reason=finished.reason;
      if(renewalPromise){trialPhase='renewal';const outcome=await renewalPromise;if(!outcome.ok)throw outcome.error;t.integrity.renewal=outcome.value;const r=t.integrity.renewal;assert(r.during_response===true&&Number.isSafeInteger(r.started_ns)&&Number.isSafeInteger(r.completed_ns)&&r.started_ns>=Math.max(t.points_ns.cli_packet,t.points_ns.native_input)&&r.completed_ns>=r.started_ns&&r.completed_ns<t.points_ns.pipe_finished,'renewal_outside_active_response');}
      trialPhase='native_completion';await until(()=>t.native_bytes>=t.integrity.pipe_bytes,3000);trialPhase='receiver_tail';await sleep(400);
      t.integrity.native_bytes=t.native_bytes;t.integrity.native_packets=t.native_packets;t.integrity.native_sha256=t.native_hash.digest('hex');t.integrity.native_matches_pipe=t.native_bytes===t.integrity.pipe_bytes&&t.integrity.native_sha256===t.integrity.pipe_sha256;t.integrity.receiver_hits=t.hits;
      trialPhase='integrity';assert(t.status==='valid','driver_trial_'+t.status);assert(t.integrity.native_matches_pipe,'native_pipe_mismatch');assert(t.hits>=Math.floor(s.response_samples/24000*50*.5),'receiver_response_incomplete');
      trialPhase='timing';for(const key of ['mic_end','sourcequeue_end','queue_end','commit','provider_audio','cli_packet','native_input','sfu_signal'])assert(Number.isSafeInteger(t.points_ns[key]),'missing_point_'+key);
      assert(t.points_ns.provider_audio>=t.points_ns.commit&&t.points_ns.cli_packet>=t.points_ns.provider_audio&&t.points_ns.native_input>=t.points_ns.cli_packet&&t.points_ns.sfu_signal>=t.points_ns.native_input,'timing_order_invalid');
      trialPhase='backpressure';if(s.backpressure_ms)assert(t.integrity.max_drain_ns>=50e6&&t.integrity.max_drain_ns<100e6,'backpressure_not_observed');
    }catch(e){t.failure_phase=t.renewal_failure?'renewal':trialPhase;if(t.status==='valid')t.status='failure';t.reason=t.renewal_failure??(/^[a-zA-Z0-9_]+$/.test(e.message)?e.message:e.name);}
    finally{renewalCancelled=true;if(renewalPromise){try{const outcome=await cleanupBounded(renewalPromise,4000,'renewal_task_cleanup');if(!outcome.ok&&t.renewal_failure!=='renewal_cancelled'){t.status='failure';t.reason=t.renewal_failure;t.failure_phase='renewal';}}catch{t.status='failure';t.reason='renewal_task_cleanup';t.failure_phase='renewal';}}silence=false;if(silenceTask)await cleanupBounded(silenceTask,1000,'silence_cleanup').catch(()=>{});if(abortReason){t.status='abort';t.reason=abortReason;t.failure_phase=trialPhase;}t.integrity.native_bytes=t.native_bytes;t.integrity.native_packets=t.native_packets;t.integrity.receiver_hits=t.hits;if(!t.integrity.native_sha256)t.integrity.native_sha256=t.native_hash.digest('hex');t.integrity.native_matches_pipe=Number.isFinite(t.integrity.pipe_bytes)&&t.native_bytes===t.integrity.pipe_bytes&&t.integrity.native_sha256===t.integrity.pipe_sha256;activeTrial=null;delete t.native_hash;delete t.native_bytes;delete t.native_packets;delete t.hits;delete t.frequency;appendFileSync(out+(warmup?'/warmups.jsonl':'/samples.jsonl'),JSON.stringify(t)+'\n');}
    return t;
  }
  const outcomes=[];
  for(const s of scenarios){
    phase=s.scenario;let valid=0,attempts=0,warmups=0,failures=0;
    async function ensureSession(){if(!driver){await startSession();if(s.warm){const w=await runTrial({...s,renew:false,backpressure_ms:0,response_samples:10800},++warmups,true);assert(w.status==='valid','warmup_failed');}}}
    while(valid<count&&attempts<maxAttempts){
      checkAbort();attempts++;let reset=!s.warm,failedAttempt=false;
      appendFileSync(out+'/attempts.jsonl',JSON.stringify({scenario:s.scenario,attempt:attempts,warmup:false,started_ns:ns()})+'\n');
      try{await ensureSession();if(s.warm&&Date.now()-lastRenew>9000)await renew();const t=await runTrial(s,attempts);if(t.status==='valid')valid++;else{failures++;reset=true;failedAttempt=true;}}
      catch(e){failures++;reset=true;failedAttempt=true;appendFileSync(out+'/samples.jsonl',JSON.stringify({scenario:s.scenario,attempt:attempts,warmup:false,status:abortReason?'abort':'failure',reason:abortReason??(/^[a-zA-Z0-9_]+$/.test(e.message)?e.message:e.name),path:'synthetic_mic_sfu_vcd_cli_sdk_websocket_adapter_cli_vcd_sfu',failure_phase:setupPhase??'session_prepare',points_ns:{},fixture:{vad_ms:s.vad_ms,provider_ms:s.provider_ms,network_ms:s.network_ms,backpressure_ms:s.backpressure_ms},integrity:{},session:sessionSerial})+'\n');}
      checkAbort();if(reset&&driver){if(failedAttempt)await recoverSession('failed_attempt');else await stopSession();}
      // Preserve a healthy warm session; failed trials require a fresh one.
      if(driver&&driverEvents.some(e=>e.op==='failure'))throw Error('driver_failure_after_valid_trial');
    }
    if(driver)await stopSession();outcomes.push({scenario:s.scenario,planned_valid:count,attempts,valid,failures,warmups,unattempted_target:Math.max(0,count-valid)});writeFileSync(out+'/outcomes.json',JSON.stringify(outcomes,null,2)+'\n');assert(valid===count,'insufficient_valid_'+s.scenario);
  }
  report.completed_attempts=outcomes.reduce((n,s)=>n+s.attempts+s.warmups,0);report.completed_media_trials=attempt;report.measured_failures=outcomes.reduce((n,s)=>n+s.failures,0);report.recovered_failed_sessions=recoveryRows.length;report.output_directory=out;report.result=count>=100?'PASS_LOCAL_SYNTHETIC_SDK_CLI_VCD_SFU_DISTRIBUTION_ONLY':'PASS_LOCAL_SYNTHETIC_SDK_CLI_VCD_SFU_SMOKE_ONLY';
}catch(e){report.failure={phase,category:/^[a-zA-Z0-9_]+$/.test(e.message)?e.message:e.name};}

finally{
  await cleanup();resourceRecord('fixture_cleanup',{resources_removed:report.resources_removed,cleanup_failures:report.cleanup_failures??[]});const errors=report.cleanup_failures??[];
  report.cleanup_failures=errors;report.driver_stderr_bytes=stderrBytes;report.total_ms=Math.round(performance.now()-started);
  const serialized=JSON.stringify(report,null,2);assert(!secrets.some(s=>serialized.includes(s)),'report_secret_exposure');writeFileSync(root+`attempt-${Date.now()}.json`,serialized+'\n');writeFileSync(root+'result.json',serialized+'\n');console.log(serialized);clearTimeout(mainDeadline);process.exitCode=report.result.startsWith('PASS')?0:2;
}
