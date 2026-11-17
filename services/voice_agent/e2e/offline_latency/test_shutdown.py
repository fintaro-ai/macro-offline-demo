"""MIT regression: signal/deadline cleanup with the fixture's real stopped CLI."""
import argparse,json,os,signal,subprocess,time
from pathlib import Path
ROOT=Path(__file__).parent
def main():
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--output-root',type=Path,default=None,help='New directory for scalar shutdown receipts')
 args=parser.parse_args()
 OUTPUT=args.output_root or Path(os.environ.get('LATENCY_TEST_OUTPUT_ROOT',str(ROOT/('shutdown-'+str(time.time_ns())))))
 OUTPUT.mkdir(parents=True)
 results=[]
 for mode,signame in [('wait_signal','SIGTERM'),('wait_signal','SIGINT'),('hard_deadline',None)]:
  case=signame or mode;out=OUTPUT/case;out.mkdir()
  env={'PATH':'/usr/local/bin:/usr/bin:/bin','RUST_LOG':'off','LATENCY_COUNT':'1','LATENCY_SCENARIO':'warm_near90ms','LATENCY_OUT':str(out),'LATENCY_NODE_DEPS':os.environ.get('LATENCY_NODE_DEPS','/srv/test/pc-tool-dev2/DKS-843/sfu/node_modules'),'LATENCY_VCCLI_TEST_BIN':os.environ.get('LATENCY_VCCLI_TEST_BIN','/srv/test/pc-tool-dev2/DKS-843/sfu/vccli-current.test'),'LATENCY_RUNTIME_HOME':str(out/'home'),'LATENCY_PYTHON':os.environ.get('LATENCY_PYTHON',str(Path(os.environ.get('LATENCY_ADAPTER','/srv/test/pc-tool-dev2/DKS-846/lead/source/macro/services/voice_agent'))/'.venv/bin/python')),'LATENCY_TEST_ONLY':'1','LATENCY_TEST_ABORT_MODE':mode}
  p=subprocess.Popen(['node',str(ROOT/'run.mjs'),os.environ.get('LATENCY_VCD_DIST','/srv/test/pc-tool-dev2/DKS-832/sfu/candidate-vcd-dist'),os.environ.get('LATENCY_ADAPTER','/srv/test/pc-tool-dev2/DKS-846/lead/source/macro/services/voice_agent')],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
  started=time.monotonic();marker=None;stopped=False
  try:
   while time.monotonic()-started<30:
    if (out/'fixture-stopped.json').exists():
     marker=json.loads((out/'fixture-stopped.json').read_text());assert marker['node_pid']==p.pid
     status=Path('/proc')/str(marker['cli_pid'])/'status'
     stopped=status.exists() and '\nState:\tT' in status.read_text()
     if signame:assert stopped;os.kill(p.pid,getattr(signal,signame))
     break
    if p.poll() is not None:break
    time.sleep(.01)
   assert marker,'no_live_stopped_cli_marker'
   stdout,stderr=p.communicate(timeout=18)
   report=json.loads(stdout);(out/'report.json').write_text(json.dumps(report,indent=2)+'\n');assert report['failure']['category']==('signal_'+signame if signame else 'hard_deadline'),report
   assert report['resources_removed'] and not report['cleanup_failures'],'cleanup_not_confirmed'
   assert report['driver_group_stop_cleanup'],'group_cleanup_missing'
   for key in ['driver_pid','cli_pid']:assert not Path('/proc',str(marker[key])).exists(),key+'_still_exists'
   raw=(out/'warmups.jsonl').read_text() if (out/'warmups.jsonl').exists() else ''
   assert '"status":"abort"' in raw,'abort_journal_missing'
   warmup=json.loads(raw.splitlines()[-1]);assert 'native_bytes' in warmup['integrity'] and 'native_packets' in warmup['integrity'] and warmup.get('failure_phase'),'abort_counters_or_phase_missing'
   result={'case':case,'result':'PASS','live_cli_stopped_observed':stopped or mode=='hard_deadline','driver_and_cli_absent':True,'resources_removed':True,'cleanup_failures':[],'returncode':p.returncode,'total_ms':round((time.monotonic()-started)*1000),'stderr_bytes':len(stderr)}
  except BaseException as e:
   if p.poll() is None:os.kill(p.pid,signal.SIGTERM)
   try:stdout,stderr=p.communicate(timeout=18)
   except subprocess.TimeoutExpired:p.kill();stdout,stderr=p.communicate()
   result={'case':case,'result':'FAIL','category':type(e).__name__,'detail':str(e)[:200] if str(e).isidentifier() else None,'returncode':p.returncode,'stderr_bytes':len(stderr)}
  results.append(result);print(json.dumps(result),flush=True)
 (OUTPUT/'shutdown-tests.json').write_text(json.dumps(results,indent=2)+'\n')
 print(json.dumps({'output_directory':str(OUTPUT)}),flush=True)
 assert all(r['result']=='PASS' for r in results)

if __name__ == '__main__':
 main()
