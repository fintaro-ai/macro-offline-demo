"""MIT. Real failed-session recovery; no provider, credentials or product edits."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import time


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-root', type=Path, required=True)
    args = parser.parse_args()
    args.output_root.mkdir(parents=True, exist_ok=False)
    root = Path(__file__).resolve().parent
    results = []
    required = ['LATENCY_NODE_DEPS', 'LATENCY_VCCLI_TEST_BIN', 'LATENCY_PYTHON',
                'LATENCY_VCD_DIST', 'LATENCY_ADAPTER']
    for name in required:
        if not os.environ.get(name):
            parser.error(name + ' must be explicitly set')
    for mode in ('reader_timeout', 'driver_exit'):
        out = args.output_root / mode
        env = {name: os.environ[name] for name in required}
        env.update(PATH='/usr/local/bin:/usr/bin:/bin', RUST_LOG='off',
                   LATENCY_COUNT='2', LATENCY_SCENARIO='first_short',
                   LATENCY_TEST_ONLY='1', LATENCY_TEST_RECOVERY_MODE=mode,
                   LATENCY_OUT=str(out), LATENCY_RUNTIME_HOME=str(out / 'home'))
        started = time.monotonic()
        p = subprocess.run(['node', str(root / 'run.mjs'), env['LATENCY_VCD_DIST'],
                            env['LATENCY_ADAPTER']], env=env, capture_output=True,
                           timeout=90, check=False)
        report = json.loads(p.stdout)
        (out / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
        samples = [json.loads(line) for line in (out / 'samples.jsonl').read_text().splitlines()]
        journal = [json.loads(line) for line in (out / 'attempts.jsonl').read_text().splitlines()]
        recoveries = [json.loads(line) for line in (out / 'recoveries.jsonl').read_text().splitlines()]
        injected = json.loads((out / 'recovery-injected.json').read_text())
        outcome = json.loads((out / 'outcomes.json').read_text())[0]
        assert p.returncode == 0 and not p.stderr
        assert report['result'].endswith('SMOKE_ONLY')
        assert report['resources_removed'] and not report['cleanup_failures']
        assert len(samples) == len(journal) == 3
        assert [r['status'] for r in samples] == ['failure', 'valid', 'valid']
        assert [r['attempt'] for r in samples] == [r['attempt'] for r in journal] == [1, 2, 3]
        assert journal[0]['started_ns'] < journal[1]['started_ns']
        assert samples[0]['failure_phase'] == 'native_reader_start'
        assert samples[0]['reason'] == ('condition_timeout' if mode == 'reader_timeout' else 'driver_closed_missing')
        assert injected['native_readers_before'] == 1
        assert recoveries[0]['driver_exit_confirmed'] and recoveries[0]['native_closed']
        assert recoveries[0]['forced_local_cleanup'] and not recoveries[0]['adapter_closed_receipt']
        assert outcome['attempts'] == 3 and outcome['valid'] == 2 and outcome['failures'] == 1
        assert samples[1]['session'] > samples[0]['session']
        assert all(not Path('/proc', str(pid)).exists() for pid in [injected['driver_pid'], *injected['cli_pids']])
        result = {'case': mode, 'result': 'PASS', 'attempts': 3, 'valid': 2, 'failures': 1,
                  'started_equals_terminal': True, 'owned_driver_and_cli_absent': True,
                  'forced_recovery_not_adapter_receipt': True,
                  'resources_removed': True, 'elapsed_ms': round((time.monotonic() - started) * 1000)}
        results.append(result)
        print(json.dumps(result), flush=True)
    (args.output_root / 'test-results.json').write_text(json.dumps(results, indent=2) + '\n')


if __name__ == '__main__':
    main()
