"""MIT. Scalar-only offline latency analysis; no pooled transport quantiles."""
import argparse
import collections
import json
import math
from pathlib import Path

POINTS = ('mic_end', 'queue_end', 'commit', 'provider_audio', 'cli_packet', 'native_input', 'sfu_signal')
INTERVALS = {
    'mic_to_queue': ('mic_end', 'queue_end'),
    'queue_to_commit': ('queue_end', 'commit'),
    'mock_commit_to_audio': ('commit', 'provider_audio'),
    'sdk_audio_to_cli': ('provider_audio', 'cli_packet'),
    'cli_to_native': ('cli_packet', 'native_input'),
    'native_to_sfu': ('native_input', 'sfu_signal'),
    'synthetic_mic_to_sfu': ('mic_end', 'sfu_signal'),
    'queue_to_sfu': ('queue_end', 'sfu_signal'),
    'post_mock_audio_to_sfu': ('provider_audio', 'sfu_signal'),
}
OPTIONAL_INTERVALS = {
    'mic_to_sourcequeue': ('mic_end', 'sourcequeue_end'),
    'sourcequeue_to_sfu': ('sourcequeue_end', 'sfu_signal'),
    'provider_wire_to_sdk_frame': ('provider_audio', 'sdk_audio_frame'),
    'sdk_frame_to_cli': ('sdk_audio_frame', 'cli_packet'),
    'mock_send_to_wire': ('mock_audio_send', 'provider_audio'),
}

def distribution(values):
    ordered = sorted(values)
    if not ordered:
        return {'n': 0}
    return {'n': len(ordered), **{f'p{p}': ordered[math.ceil(len(ordered)*p/100)-1] for p in (50,90,95,99)}, 'max': ordered[-1], 'min': ordered[0]}

def summarize(records, scenarios, required=100):
    if type(required) is not int or required < 1:
        raise ValueError('required must be a positive integer')
    if not scenarios or any(not isinstance(s,str) or not s.strip() for s in scenarios):
        raise ValueError('scenario names must be nonempty')
    if len(set(scenarios)) != len(scenarios):
        raise ValueError('duplicate scenario declaration')
    groups = collections.defaultdict(list)
    seen = set()
    for record in records:
        name = record['scenario']
        if name not in scenarios:
            raise ValueError('undeclared scenario: '+name)
        key = (name, record['attempt'])
        if record['status'] not in ('valid','timeout','abort','failure'):
            raise ValueError('unknown terminal status')
        if key in seen:
            raise ValueError('duplicate attempt')
        seen.add(key)
        groups[name].append(record)
    report = {'scope': 'OFFLINE_SYNTHETIC_ONLY_NOT_REAL_PROVIDER_OR_HUMAN_P95',
              'method': 'nearest-rank: sorted[ceil(p*n)-1], no trimming, no pooling',
              'unit': 'ms', 'required_valid_per_scenario': required, 'scenarios': {}}
    for name in scenarios:
        rows = groups[name]
        status = collections.Counter(r['status'] for r in rows)
        valid = [r for r in rows if r['status'] == 'valid']
        values = {key: [] for key in INTERVALS}
        optional = {key: [] for key in OPTIONAL_INTERVALS}
        for r in valid:
            points = r['points_ns']
            if any(type(points.get(p)) is not int for p in POINTS):
                raise ValueError('valid record has absent/noninteger endpoint')
            if any(points[b] < points[a] for a,b in zip(('commit','provider_audio','cli_packet','native_input','sfu_signal'), ('provider_audio','cli_packet','native_input','sfu_signal'))):
                raise ValueError('valid record has reversed endpoint')
            for key,(a,b) in INTERVALS.items():
                values[key].append((points[b]-points[a])/1_000_000)
            for key,(a,b) in OPTIONAL_INTERVALS.items():
                if type(points.get(a)) is int and type(points.get(b)) is int:
                    optional[key].append((points[b]-points[a])/1_000_000)
        failures = collections.Counter(str(r.get('reason','unspecified')) for r in rows if r['status'] != 'valid')
        report['scenarios'][name] = {
            'attempted': len(rows), 'status_counts': dict(status), 'valid': len(valid),
            'failure_reasons': dict(failures), 'minimum_met': len(valid)>=required,
            'intervals': {key: {**distribution(v), 'negative_count':sum(x<0 for x in v)} for key,v in values.items()},
            'auxiliary_intervals': {key: {**distribution(v),'missing':len(valid)-len(v),'negative_count':sum(x<0 for x in v)} for key,v in optional.items()},
        }
    report['all_minima_met'] = all(s['minimum_met'] for s in report['scenarios'].values())
    return report

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('records',type=Path)
    p.add_argument('--scenarios',required=True,help='Comma-separated predeclared scenario names')
    p.add_argument('--required',type=int,default=100)
    p.add_argument('--out',type=Path,required=True)
    a=p.parse_args()
    records=[json.loads(line) for line in a.records.read_text().splitlines() if line.strip()]
    result=summarize(records,a.scenarios.split(','),a.required)
    a.out.write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps({'attempted':len(records),'all_minima_met':result['all_minima_met'],'scenarios':{n:{k:v for k,v in s.items() if k!='intervals'} for n,s in result['scenarios'].items()}}))
    return 0 if result['all_minima_met'] else 2

if __name__ == '__main__':
    raise SystemExit(main())
