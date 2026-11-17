"""MIT. Reproduce asynchronous renewal rejection and prove terminal/scoped recovery."""
import argparse
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import time


def jsonl(path):
    return [json.loads(line) for line in path.read_text().splitlines()] if path.exists() else []


def cleanup_crashed_fixture(resources):
    rows = jsonl(resources)
    for pid in {r['driver_pid'] for r in rows if 'driver_pid' in r}:
        for sig in [signal.SIGCONT, signal.SIGTERM]:
            try:
                os.kill(-pid, sig)
            except ProcessLookupError:
                pass
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            try:
                os.kill(-pid, 0)
            except ProcessLookupError:
                break
            time.sleep(.02)
        try:
            os.kill(-pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    for name in {r['container_name'] for r in rows if 'container_name' in r}:
        assert name.startswith('dks846-sfu-')
        p = subprocess.run(['docker', 'rm', '-f', name], capture_output=True, timeout=20)
        assert p.returncode == 0 or b'No such container' in p.stderr
        p = subprocess.run(['docker', 'ps', '-aq', '--filter', 'name=^' + name + '$'], capture_output=True, timeout=5)
        assert p.returncode == 0 and not p.stdout.strip()


def verify_fixed(out, report, returncode, stderr_bytes):
    """Validate existing immutable receipts; prior setup failures remain counted."""
    samples, warmups, journal = [jsonl(out / name) for name in ['samples.jsonl', 'warmups.jsonl', 'attempts.jsonl']]
    marker = json.loads((out / 'renewal-injected.json').read_text())
    assert returncode == 0 and stderr_bytes == 0
    assert report['result'].endswith('SMOKE_ONLY')
    failures=[r for r in samples if r['status']=='failure'];valid=[r for r in samples if r['status']=='valid']
    assert report['measured_failures']==len(failures)>=1
    assert report['resources_removed'] and not report['cleanup_failures']
    assert len(valid)==1 and samples[0]['status']=='failure' and samples[-1]['status']=='valid'
    assert all(r['status']=='failure' for r in samples[:-1])
    injected=[r for r in failures if r.get('session')==marker['session'] and r.get('failure_phase')=='renewal' and r.get('renewal_failure')=='VcError' and r.get('reason')=='VcError']
    assert len(injected)==1
    fault=injected[0]
    assert fault['attempt']<valid[0]['attempt'] and fault['session']<valid[0]['session']
    assert samples.index(fault)<samples.index(valid[0])
    assert fault['points_ns']['native_input']<=marker['requested_ns']<valid[0]['points_ns']['mic_start']
    fault_starts=[r for r in journal if not r.get('warmup') and r['scenario']==fault['scenario'] and r['attempt']==fault['attempt']]
    assert len(fault_starts)==1 and fault_starts[0]['started_ns']<=marker['requested_ns']
    renewal=valid[0]['integrity']['renewal'];points=valid[0]['points_ns']
    assert renewal['during_response'] is True and max(points['cli_packet'],points['native_input'])<=renewal['started_ns']<=renewal['completed_ns']<points['pipe_finished']
    assert marker['native_input_observed'] and not marker['generation_finished_observed']
    rejection=json.loads((out/'renewal-rejection.json').read_text());assert rejection['native_validation_rejected'] and rejection['code']=='forbidden' and not rejection['generation_finished_observed']
    assert len(journal) == len(samples) + len(warmups)
    assert len({(r['scenario'], r['attempt'], r['warmup']) for r in journal}) == len(journal)
    assert json.loads((out / 'manifest.json').read_text())['max_attempts_per_scenario'] == 3
    assert jsonl(out / 'resources.jsonl')[-1]['event'] == 'fixture_cleanup'
    assert jsonl(out / 'resources.jsonl')[-1]['resources_removed']
    return {'case': 'fixed_real_renewal_reject', 'result': 'PASS', 'measured_failure': len(failures), 'measured_valid': len(valid), 'injected_failure_attempt':fault['attempt'], 'injected_failure_session':fault['session'], 'additional_failure_reasons':[r.get('reason') for r in failures if r is not fault], 'journal_equals_terminal': True, 'failure_before_generation_finished': True, 'recovery_to_fresh_session': True, 'max_attempts_declared': 3, 'resources_removed': True, 'stderr_bytes': stderr_bytes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-root', type=Path, required=True)
    parser.add_argument('--baseline-harness', type=Path)
    args = parser.parse_args()
    args.output_root.mkdir(parents=True, exist_ok=False)
    fixture = Path(__file__).resolve().parent
    required = ['LATENCY_NODE_DEPS', 'LATENCY_VCCLI_TEST_BIN', 'LATENCY_PYTHON',
                'LATENCY_VCD_DIST', 'LATENCY_ADAPTER']
    for key in required:
        if not os.environ.get(key):
            parser.error(key + ' must be explicitly set')
    env = {key: os.environ[key] for key in required}
    env.update(PATH='/usr/local/bin:/usr/bin:/bin', RUST_LOG='off', LATENCY_COUNT='1',
               LATENCY_SCENARIO='warm_renewal_multi')
    results = []
    if args.baseline_harness:
        baseline = args.output_root / 'baseline-source'
        baseline.mkdir()
        for name in ['run.mjs', 'driver.py', 'fixture_exec.py']:
            shutil.copyfile(args.baseline_harness / name, baseline / name)
        p = baseline / 'run.mjs'
        code = p.read_text()
        code = code.replace("async function renew(){const before=flushes;command({op:'renew',grant:await grant()});", "async function renew(injectFailure=false){const before=flushes,g=await grant();if(injectFailure){const claims=JSON.parse(Buffer.from(g.token.split('.')[1],'base64url').toString());claims.attributes['macro.voice.generation']='fixture-invalid-generation';g.token=await new SignJWT(claims).setProtectedHeader({alg:'HS256'}).sign(new TextEncoder().encode(apiSecret));try{await connector.resolve(['macro',roomName],undefined,{identity:{sub:owner,roles:['vc.user'],expiresAt:Date.now()+60000},livekit:{token:g.token}});}catch(error){writeFileSync(out+'/renewal-rejection.json',JSON.stringify({native_validation_rejected:true,code:error.code==='forbidden'?'forbidden':'unexpected',generation_finished_observed:Boolean(activeTrial?.points_ns.pipe_finished)})+'\\n');throw error;}throw Error('fixture_invalid_grant_accepted');}command({op:'renew',grant:g});")
        assert 'return renew();})();' in code
        code = code.replace('return renew();})();', "writeFileSync(root+'renewal-injected.json',JSON.stringify({native_input_observed:Boolean(t.points_ns.native_input),generation_finished_observed:Boolean(t.points_ns.pipe_finished)})+'\\n');return renew(true);})();")
        code = code.replace("checkAbort();docker=spawn", "appendFileSync(root+'owned-resources.jsonl',JSON.stringify({node_pid:process.pid,container_name:name})+'\\n');checkAbort();docker=spawn")
        code = code.replace("stdio:['pipe','pipe','pipe']});\n    let text", "stdio:['pipe','pipe','pipe']});appendFileSync(root+'owned-resources.jsonl',JSON.stringify({driver_pid:driver.pid,container_name:name})+'\\n');\n    let text")
        p.write_text(code)
        out = args.output_root / 'baseline-output'
        baseline_env = dict(env, LATENCY_OUT=str(out), LATENCY_RUNTIME_HOME=str(out / 'home'))
        try:
            p = subprocess.run(['node', str(baseline / 'run.mjs'), env['LATENCY_VCD_DIST'], env['LATENCY_ADAPTER']], env=baseline_env, capture_output=True, timeout=90)
            journal = jsonl(out / 'attempts.jsonl')
            samples = jsonl(out / 'samples.jsonl')
            assert p.returncode == 1 and not p.stdout
            assert p.stderr and b'Error:' in p.stderr and b'renew' in p.stderr
            marker=json.loads((baseline/'renewal-injected.json').read_text());assert marker['native_input_observed'] and not marker['generation_finished_observed']
            rejection=json.loads((out/'renewal-rejection.json').read_text());assert rejection['native_validation_rejected'] and rejection['code']=='forbidden' and not rejection['generation_finished_observed']
            assert journal and not (baseline / 'result.json').exists()
            results.append({'case': 'baseline_real_renewal_reject', 'result': 'REPRODUCED_UNHANDLED_REJECTION', 'returncode': p.returncode, 'stdout_bytes': len(p.stdout), 'stderr_bytes': len(p.stderr), 'measured_started_without_terminal': sum(not r.get('warmup') for r in journal)-len(samples), 'finally_receipt_absent': True})
            (args.output_root/'baseline-result.json').write_text(json.dumps(results[-1],indent=2)+'\n')
        finally:
            cleanup_crashed_fixture(baseline / 'owned-resources.jsonl')
    out = args.output_root / 'fixed-output'
    fixed_env = dict(env, LATENCY_OUT=str(out), LATENCY_RUNTIME_HOME=str(out / 'home'),
                     LATENCY_MAX_ATTEMPTS='3', LATENCY_TEST_ONLY='1', LATENCY_TEST_RENEWAL_FAILURE='1')
    p = subprocess.run(['node', str(fixture / 'run.mjs'), env['LATENCY_VCD_DIST'], env['LATENCY_ADAPTER']], env=fixed_env, capture_output=True, timeout=120)
    report = json.loads(p.stdout)
    (out / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
    results.append(verify_fixed(out, report, p.returncode, len(p.stderr)))
    (args.output_root / 'test-results.json').write_text(json.dumps(results, indent=2) + '\n')
    print(json.dumps(results), flush=True)


if __name__ == '__main__':
    main()
