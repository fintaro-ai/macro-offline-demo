"""MIT. Validate the scalar synthetic evidence contract; never authenticate events."""
import argparse
import collections
import hashlib
import json
import re
from pathlib import Path
from summarize import INTERVALS, OPTIONAL_INTERVALS, distribution

CONTRACT_PATH = Path(__file__).with_name('TIMING-CONTRACT.json')
CONTRACT = json.loads(CONTRACT_PATH.read_text())
STATUSES = set(CONTRACT['statuses'])
PARAMETERS = tuple(CONTRACT['parameters'])


def integer(value, minimum=0):
    return type(value) is int and minimum <= value < CONTRACT['safe_integer_max_exclusive']


def positive_integer(value):
    return integer(value, 1)


def key(row):
    if not isinstance(row, dict) or not isinstance(row.get('scenario'), str) or not row['scenario'].strip() or not positive_integer(row.get('attempt')) or type(row.get('warmup', False)) is not bool:
        raise ValueError('invalid record identity')
    return row['scenario'], row.get('warmup', False), row['attempt']


def audit(manifest, samples, warmups, journal, outcomes):
    errors = []
    invalid = set()
    def error(record, path, code, detail=None):
        item = {'record': record, 'path': path, 'code': code}
        if detail is not None:
            item['detail'] = detail
        errors.append(item)
    def check(test, record, path, code, detail=None):
        if not test:
            error(record, path, code, detail)
        return test
    if not isinstance(manifest, dict):
        manifest = {}; error('manifest', '', 'expected_object')
    target = manifest.get('count')
    if not positive_integer(target):
        error('manifest', 'count', 'positive_safe_integer_required'); target = 1
    declarations = manifest.get('scenarios', [])
    if not isinstance(declarations, list) or not declarations:
        error('manifest', 'scenarios', 'nonempty_array_required'); declarations = []
    scenarios = {}
    for index, scenario in enumerate(declarations):
        ref = 'manifest.scenarios[%d]' % index
        if not isinstance(scenario, dict) or not isinstance(scenario.get('scenario'), str) or not scenario['scenario'].strip():
            error(ref, 'scenario', 'nonempty_string_required'); continue
        name = scenario['scenario']
        if name in scenarios:
            error(ref, 'scenario', 'duplicate_identity'); continue
        scenarios[name] = scenario
        check(positive_integer(scenario.get('response_samples')), ref, 'response_samples', 'positive_safe_integer_required')
        for field in PARAMETERS:
            check(integer(scenario.get(field)), ref, field, 'nonnegative_safe_integer_required')
        for field in ('warm', 'renew'):
            check(type(scenario.get(field, False)) is bool, ref, field, 'boolean_required')
        check(scenario.get('backpressure_ms') in CONTRACT['backpressure']['supported_ms'], ref, 'backpressure_ms', 'unsupported_fixture')
    if 'limits' in manifest:
        check(manifest['limits'] == {'pipe_write_ms': 100, 'turn_flush_ms': 500}, 'manifest', 'limits', 'product_deadlines_changed')
    if 'planned_attempts' in manifest:
        check(manifest['planned_attempts'] == target*len(scenarios), 'manifest', 'planned_attempts', 'count_mismatch')

    inputs = {'samples': samples, 'warmups': warmups, 'journal': journal, 'outcomes': outcomes}
    for name, rows in list(inputs.items()):
        if not isinstance(rows, list):
            error(name, '', 'array_required'); inputs[name] = []
    samples, warmups, journal, outcomes = (inputs[n] for n in ('samples','warmups','journal','outcomes'))
    terminals, starts, refs = {}, {}, {}
    all_rows = []
    raw_start_counts = collections.Counter()
    paired_start_counts = collections.Counter()
    unpairable_starts = []
    unassigned_raw_starts = 0
    consumed_start_keys = set()
    for filename, rows in (('samples', samples), ('warmups', warmups), ('journal', journal)):
        mapping = starts if filename == 'journal' else terminals
        for index, row in enumerate(rows):
            ref = '%s[%d]' % (filename, index)
            indexed_errors_before = len(errors)
            if filename == 'journal':
                name = row.get('scenario') if isinstance(row,dict) else None
                known = isinstance(name,str) and name in scenarios
                bucket = (name, row.get('warmup') is True) if known else None
                if known:
                    raw_start_counts[bucket] += 1
                else:
                    unassigned_raw_starts += 1
            try:
                identity = key(row)
            except ValueError:
                error(ref, 'identity', 'invalid_identity')
                if filename == 'journal':
                    unpairable_starts.append({'record':ref,'scenario':name if known else None,'warmup':bucket[1] if known else None,'identity':None})
                continue
            refs[id(row)] = ref
            if filename == 'journal':
                if identity in terminals and identity not in consumed_start_keys:
                    consumed_start_keys.add(identity)
                    if known:
                        paired_start_counts[bucket] += 1
                else:
                    unpairable_starts.append({'record':ref,'scenario':name if known else None,'warmup':bucket[1] if known else None,'identity':identity})
            if identity[0] not in scenarios:
                error(ref, 'scenario', 'undeclared_scenario')
            if identity in mapping:
                error(ref, 'identity', 'duplicate_identity')
            else:
                mapping[identity] = row
            if filename == 'journal':
                check(positive_integer(row.get('started_ns')), ref, 'started_ns', 'positive_safe_integer_required')
                if identity[1] and identity[0] in scenarios:
                    check(scenarios[identity[0]].get('warm', False) is True, ref, 'warmup', 'cold_scenario_warmup')
            else:
                all_rows.append(row)
                check(identity[1] == (filename == 'warmups'), ref, 'warmup', 'wrong_terminal_file')
                check(isinstance(row.get('status'),str) and row['status'] in STATUSES, ref, 'status', 'unknown_status')
                check(positive_integer(row.get('session')), ref, 'session', 'positive_safe_integer_required')
                if identity[1] and identity[0] in scenarios:
                    check(scenarios[identity[0]].get('warm', False) is True, ref, 'warmup', 'cold_scenario_warmup')
            if len(errors) > indexed_errors_before:
                invalid.add(identity)

    interrupted = sorted(set(starts)-set(terminals))
    no_start = sorted(set(terminals)-set(starts))
    for identity in interrupted:
        error('journal:'+str(identity), 'terminal', 'missing_terminal')
    for identity in no_start:
        error('terminal:'+str(identity), 'start', 'missing_start')

    # The runtime numbers attempts monotonically from one, separately for warmups.
    for name in scenarios:
        for warm in (False, True):
            group = sorted((identity, row) for identity,row in starts.items() if identity[:2] == (name,warm))
            if group:
                numbers = [identity[2] for identity,row in group]
                check(numbers == list(range(1,len(group)+1)), 'journal:'+name, 'attempt', 'noncontiguous_attempts')
                stamps = [row.get('started_ns') for identity,row in group]
                if all(positive_integer(stamp) for stamp in stamps):
                    check(all(a<b for a,b in zip(stamps,stamps[1:])), 'journal:'+name, 'started_ns', 'attempt_time_reversed')

    session_clocks = {}
    for row in all_rows:
        if row.get('status') != 'valid' or row.get('scenario') not in scenarios:
            continue
        identity, ref = key(row), refs[id(row)]
        before = len(errors)
        scenario = scenarios[identity[0]]
        if identity[1]:
            scenario = {**scenario, **CONTRACT['warmup']}
            scenario['response_samples'] = CONTRACT['warmup']['response_samples']
        points, integ, clock, fixture = (row.get(k) for k in ('points_ns','integrity','clock','fixture'))
        for path, value in (('points_ns',points),('integrity',integ),('clock',clock),('fixture',fixture)):
            check(isinstance(value, dict), ref, path, 'object_required')
        points = points if isinstance(points, dict) else {}
        integ = integ if isinstance(integ, dict) else {}
        clock = clock if isinstance(clock, dict) else {}
        fixture = fixture if isinstance(fixture, dict) else {}
        for point in CONTRACT['required_points']:
            check(positive_integer(points.get(point)), ref, 'points_ns.'+point, 'positive_safe_integer_required')
        for a,b in CONTRACT['point_order']:
            if positive_integer(points.get(a)) and positive_integer(points.get(b)):
                check(points[a] <= points[b], ref, 'points_ns.'+b, 'reversed_time', a+' <= '+b)
        start = starts.get(identity, {}).get('started_ns')
        if positive_integer(start) and positive_integer(points.get('mic_start')):
            check(start <= points['mic_start'], ref, 'started_ns', 'start_after_mic_start')
        for field in CONTRACT['clock']['order']+['bracket_ns']:
            check(positive_integer(clock.get(field)), ref, 'clock.'+field, 'positive_safe_integer_required')
        check(clock.get('same_clock_verified') is True, ref, 'clock.same_clock_verified', 'true_required')
        if all(positive_integer(clock.get(k)) for k in CONTRACT['clock']['order']):
            b,stamp,a = (clock[k] for k in CONTRACT['clock']['order'])
            check(b <= stamp <= a, ref, 'clock.python_stamp_ns', 'stamp_outside_bracket')
            check(clock.get('bracket_ns') == a-b and a>b, ref, 'clock.bracket_ns', 'inconsistent_bracket')
            if positive_integer(points.get('mic_start')):
                check(a <= points['mic_start'], ref, 'clock.node_after_ns', 'probe_after_mic_start')
            if identity[1] and positive_integer(start):
                check(a <= start, ref, 'clock.node_after_ns', 'probe_after_warmup_start')
        session = row.get('session')
        if positive_integer(session):
            if session in session_clocks:
                check(clock == session_clocks[session], ref, 'clock', 'inconsistent_session_probe')
            else:
                session_clocks[session] = clock
        for parameter in PARAMETERS:
            check(integer(fixture.get(parameter)) and fixture[parameter] == scenario.get(parameter), ref, 'fixture.'+parameter, 'fixture_mismatch')
        response = scenario.get('response_samples')
        if positive_integer(response):
            context = {'scenario.response_samples':response}
            def resolve(expression):
                if type(expression) is int:
                    return expression
                if 'ref' in expression:
                    return context[expression['ref']]
                operator, args = next(iter(expression.items()))
                a,b = (resolve(arg) for arg in args)
                return {'mul':lambda:a*b, 'div':lambda:a//b, 'ceil_div':lambda:(a+b-1)//b}[operator]()
            counts = {}
            for field, expression in CONTRACT['integrity']['count_rules'].items():
                counts[field] = context[field] = resolve(expression)
            for field, expected in counts.items():
                check(integer(integ.get(field)) and integ[field] == expected, ref, 'integrity.'+field, 'count_mismatch', expected)
            check(integer(integ.get('receiver_hits')) and integ['receiver_hits'] >= response*25//24000, ref, 'integrity.receiver_hits', 'insufficient_correlated_receiver_hits')
        digest = integ.get('pipe_sha256')
        check(isinstance(digest,str) and re.fullmatch('[0-9a-f]{64}',digest) is not None, ref, 'integrity.pipe_sha256', 'sha256_required')
        check(isinstance(integ.get('native_sha256'),str) and re.fullmatch('[0-9a-f]{64}',integ['native_sha256']) is not None and integ['native_sha256'] == digest, ref, 'integrity.native_sha256', 'digest_mismatch')
        check(integ.get('native_matches_pipe') is True, ref, 'integrity.native_matches_pipe', 'true_required')
        check(integer(integ.get('max_drain_ns')), ref, 'integrity.max_drain_ns', 'nonnegative_safe_integer_required')
        if scenario.get('renew'):
            renewal = integ.get('renewal', {})
            if not isinstance(renewal, dict): renewal = {}
            for field, expected in CONTRACT['renewal'].items():
                if field == 'when': continue
                check(type(renewal.get(field)) is type(expected) and renewal.get(field) == expected, ref, 'integrity.renewal.'+field, 'renewal_evidence_mismatch')
            for field in CONTRACT['renewal_timing']['required_ns']:
                check(positive_integer(renewal.get(field)), ref, 'integrity.renewal.'+field, 'positive_safe_integer_required')
            def timing_value(path):
                value = row
                for component in path.split('.'):
                    value = value.get(component) if isinstance(value,dict) else None
                return value
            for relation in CONTRACT['renewal_timing']['relations']:
                left,right = (timing_value(relation[field]) for field in ('left','right'))
                if positive_integer(left) and positive_integer(right):
                    ordered = left < right if relation['operator']=='<' else left <= right
                    check(ordered, ref, relation['right'], 'renewal_time_order', relation['left']+' '+relation['operator']+' '+relation['right'])
        if scenario.get('backpressure_ms'):
            bp = CONTRACT['backpressure']
            for point in ('pipe_stop','pipe_resume'):
                check(positive_integer(points.get(point)), ref, 'points_ns.'+point, 'positive_safe_integer_required')
            if all(positive_integer(points.get(k)) for k in bp['order']):
                check(all(points[a] <= points[b] for a,b in zip(bp['order'],bp['order'][1:])), ref, 'points_ns.pipe_stop', 'backpressure_order')
                check(bp['pause_ns_min'] <= points['pipe_resume']-points['pipe_stop'] < bp['pause_ns_max_exclusive'], ref, 'points_ns.pipe_resume', 'backpressure_pause_out_of_range')
            check(integer(integ.get('max_drain_ns')) and bp['drain_ns_min'] <= integ['max_drain_ns'] < bp['drain_ns_max_exclusive'], ref, 'integrity.max_drain_ns', 'backpressure_drain_out_of_range')
        elif 'pipe_stop' in points or 'pipe_resume' in points:
            error(ref, 'points_ns.pipe_stop', 'unexpected_backpressure')
        if len(errors) > before or identity not in starts:
            invalid.add(identity)

    missing_warmups = []
    sessions = collections.defaultdict(list)
    for row in all_rows:
        if positive_integer(row.get('session')):
            sessions[row['session']].append(row)
    warmup_failure_parents = set()
    def failed_warmup_parent(row, failed):
        rule = CONTRACT['warmup_failure_parent_placeholder']
        if row.get('warmup',False) is not False or failed.get('warmup') is not True:
            return False
        if row.get('scenario') != failed.get('scenario') or row.get('session') != failed.get('session'):
            return False
        if any(type(row.get(field)) is not type(expected) or row.get(field) != expected for field,expected in rule['required_equal'].items()):
            return False
        if any(field in row for field in rule['required_absent']):
            return False
        parent_start = starts.get(key(row),{}).get('started_ns')
        warmup_start = starts.get(key(failed),{}).get('started_ns')
        return positive_integer(parent_start) and positive_integer(warmup_start) and parent_start <= warmup_start
    for session, rows in sessions.items():
        if len({r['scenario'] for r in rows}) > 1:
            error('session:'+str(session), 'scenario', 'session_crosses_scenarios')
        measured = [r for r in rows if not r.get('warmup',False)]
        if len(measured)>1 and any(not scenarios.get(r['scenario'],{}).get('warm',False) for r in measured):
            error('session:'+str(session), 'session', 'cold_session_reused')
        for failed in rows:
            if isinstance(failed.get('status'),str) and failed['status'] in STATUSES-{'valid'}:
                later = []
                for row in measured:
                    if row['scenario'] != failed['scenario'] or not (failed.get('warmup',False) or row['attempt']>failed['attempt']):
                        continue
                    if failed_warmup_parent(row,failed):
                        warmup_failure_parents.add(key(row))
                    else:
                        later.append(row)
                if later:
                    error('session:'+str(session), 'session', 'failed_session_reused')
        valid = [r for r in rows if r.get('scenario') in scenarios and r.get('status')=='valid' and key(r) not in invalid]
        valid.sort(key=lambda r:r['points_ns']['mic_start'])
        for previous, following in zip(valid, valid[1:]):
            if max(previous['points_ns']['pipe_finished'],previous['points_ns']['sfu_last_signal']) >= following['points_ns']['mic_start']:
                error(refs[id(following)], 'points_ns.mic_start', 'overlapping_session_turns'); invalid.add(key(following))
        for row in valid:
            if row.get('warmup',False) or not scenarios[row['scenario']].get('warm',False): continue
            preceding = any(w.get('warmup',False) and key(w) not in invalid and max(w['points_ns']['pipe_finished'],w['points_ns']['sfu_last_signal']) < row['points_ns']['mic_start'] for w in valid)
            if not preceding:
                missing_warmups.append(key(row)); invalid.add(key(row))
                error(refs[id(row)], 'warmup', 'missing_prior_same_session_warmup')

    outcome_map = {}
    for index, row in enumerate(outcomes):
        ref = 'outcomes[%d]' % index
        if not isinstance(row,dict) or not isinstance(row.get('scenario'),str) or row['scenario'] not in scenarios:
            error(ref, 'scenario', 'undeclared_scenario'); continue
        if row['scenario'] in outcome_map:
            error(ref, 'scenario', 'duplicate_identity')
        else: outcome_map[row['scenario']] = row
    report = {'scope':CONTRACT['scope'],'limitations':CONTRACT['limitations'],'method':CONTRACT['quantiles'],'unit':'ms','timestamp_unit':'ns','nominal_clock_resolution_ns':1,'required_valid_per_scenario':target,'scenarios':{}}
    mismatches = []
    for name, scenario in scenarios.items():
        rows = [r for r in samples if isinstance(r,dict) and r.get('scenario')==name]
        warm = [r for r in warmups if isinstance(r,dict) and r.get('scenario')==name]
        valid = [r for r in rows if r.get('status')=='valid']
        verified = [r for r in valid if id(r) in refs and key(r) not in invalid]
        counts = collections.Counter(str(r.get('status','missing')) for r in rows)
        missing = raw_start_counts[(name,False)]-paired_start_counts[(name,False)]
        intervals = {}
        auxiliary = {}
        # Avoid arithmetic on malformed rows while building diagnostics.
        # Only the final campaign gate decides publication.
        usable = len(verified)==len(valid) and all(id(r) in refs for r in valid)
        for interval, (a,b) in INTERVALS.items():
            values = [(r['points_ns'][b]-r['points_ns'][a])/1e6 for r in valid] if usable else []
            intervals[interval] = {**distribution(values), 'negative_count':sum(x<0 for x in values)}
        for interval, (a,b) in OPTIONAL_INTERVALS.items():
            values = [(r['points_ns'][b]-r['points_ns'][a])/1e6 for r in valid] if usable else []
            auxiliary[interval] = {**distribution(values), 'missing':0 if usable else len(valid), 'negative_count':sum(x<0 for x in values)}
        s = {'attempted':len(rows),'status_counts':dict(counts),'valid':len(valid),'validated_valid':len(verified),'failure_reasons':dict(collections.Counter(str(r.get('reason','unspecified')) for r in rows if r.get('status')!='valid')),'minimum_met':len(verified)>=target,'intervals':intervals,'auxiliary_intervals':auxiliary,'quantiles_withheld_due_to_invalid_evidence':False,'warmups':{'attempted':len(warm),'status_counts':dict(collections.Counter(str(r.get('status','missing')) for r in warm))},'target_valid':target,'target_remaining':max(0,target-len(valid)),'verified_target_remaining':max(0,target-len(verified)),'started_without_terminal':missing,'terminal_without_start':sum(k[0]==name and not k[1] for k in no_start),'denominator_including_interrupted':len(rows)+missing,'derived_padding_bytes':((scenario['response_samples']*4+1919)//1920)*1920-scenario['response_samples']*4 if positive_integer(scenario.get('response_samples')) else None}
        s['raw_starts'] = raw_start_counts[(name,False)]
        s['paired_starts'] = paired_start_counts[(name,False)]
        s['warmups']['raw_starts'] = raw_start_counts[(name,True)]
        s['warmups']['paired_starts'] = paired_start_counts[(name,True)]
        s['warmups']['started_without_terminal'] = raw_start_counts[(name,True)]-paired_start_counts[(name,True)]
        s['warmups']['terminal_without_start'] = sum(k[0]==name and k[1] for k in no_start)
        s['warmups']['denominator_including_interrupted'] = len(warm)+s['warmups']['started_without_terminal']
        report['scenarios'][name] = s
        expected = {'planned_valid':target,'attempts':len(rows),'valid':len(valid),'failures':len(rows)-len(valid),'warmups':len(warm),'unattempted_target':s['target_remaining']}
        outcome = outcome_map.get(name,{})
        for field, value in expected.items():
            if not integer(outcome.get(field)) or outcome[field]!=value:
                error('outcome:'+name, field, 'count_mismatch', value)
                if name not in mismatches: mismatches.append(name)
    # Final campaign gate, after every validation including the last outcome.
    # Raw statuses and denominators remain untouched. No error-to-scenario
    # attribution is needed to decide whether any quantile may be published.
    report['campaign_quantiles_withheld_due_to_validation_errors'] = bool(errors)
    for scenario_report in report['scenarios'].values():
        scenario_report['recordwise_validated_valid'] = scenario_report['validated_valid']
        if errors:
            scenario_report['validated_valid'] = 0
            scenario_report['minimum_met'] = False
            scenario_report['verified_target_remaining'] = target
            scenario_report['quantiles_withheld_due_to_invalid_evidence'] = True
            scenario_report['quantile_withholding_reason'] = 'campaign_validation_errors'
            for interval in scenario_report['intervals']:
                scenario_report['intervals'][interval] = {'n':0, 'negative_count':0}
            for interval in scenario_report['auxiliary_intervals']:
                scenario_report['auxiliary_intervals'][interval] = {'n':0, 'negative_count':0, 'missing':scenario_report['valid']}
    report['all_minima_met'] = bool(scenarios) and all(s['minimum_met'] for s in report['scenarios'].values())
    report['reconciliation'] = {'started':len(journal),'measured_terminal':len(samples),'warmup_terminal':len(warmups),'started_without_terminal':interrupted,'terminal_without_start':no_start,'warmup_failure_parent_placeholders':sorted(warmup_failure_parents),'invalid_success_integrity':sorted(invalid),'valid_without_session_warmup':missing_warmups,'outcome_mismatches':mismatches,'planned_valid_total':target*len(scenarios),'unpairable_raw_starts':unpairable_starts,'unassigned_raw_starts':unassigned_raw_starts,'raw_denominator_including_unpairable_starts':len(samples)+len(warmups)+len(unpairable_starts),'unassigned_measured_records':sum(not isinstance(r,dict) or not isinstance(r.get('scenario'),str) or r['scenario'] not in scenarios for r in samples)}
    report['validation'] = {'contract_version':CONTRACT['version'],'contract_sha256':hashlib.sha256(CONTRACT_PATH.read_bytes()).hexdigest(),'errors':errors,'error_count':len(errors),'source_disclosure':CONTRACT['sources']}
    report['complete_verified'] = report['all_minima_met'] and not errors
    report['distribution_verified'] = report['complete_verified'] and target>=100
    return report


def integrity_ok(row, scenario):
    """Compatibility helper: full single-turn contract, excluding warm-session history."""
    row = {**row, 'warmup':False}
    manifest = {'count':1,'scenarios':[{**scenario,'warm':False}]}
    identity = {k:row.get(k) for k in ('scenario','attempt')}
    points = row.get('points_ns',{})
    start = {**identity,'started_ns':points.get('mic_start')}
    outcome = {'scenario':row.get('scenario'),'planned_valid':1,'attempts':1,'valid':1,'failures':0,'warmups':0,'unattempted_target':0}
    return audit(manifest,[row],[],[start],[outcome])['complete_verified']


def jsonl(path):
    return [json.loads(x) for x in path.read_text().splitlines() if x.strip()] if path.exists() else []


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory', type=Path)
    p.add_argument('--out', type=Path, required=True)
    args = p.parse_args()
    root = args.directory
    try:
        manifest = json.loads((root/'manifest.json').read_text()) if (root/'manifest.json').exists() else {}
        result = audit(manifest,jsonl(root/'samples.jsonl'),jsonl(root/'warmups.jsonl'),jsonl(root/'attempts.jsonl'),json.loads((root/'outcomes.json').read_text()) if (root/'outcomes.json').exists() else [])
    except (OSError, ValueError, TypeError) as exc:
        result = {'complete_verified':False,'distribution_verified':False,'scope':CONTRACT['scope'],'validation':{'errors':[{'record':'input','path':'','code':'unreadable_or_invalid_json','detail':type(exc).__name__}]},'scenarios':{},'reconciliation':{}}
    args.out.write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps({'complete_verified':result['complete_verified'],'distribution_verified':result['distribution_verified'],'reconciliation':result['reconciliation'],'validation_errors':len(result['validation']['errors'])}))
    return 0 if result['complete_verified'] else 2


if __name__ == '__main__':
    raise SystemExit(main())
