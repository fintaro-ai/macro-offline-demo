"""MIT. Independent scalar fixtures and chronological reviewer regressions."""
import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from audit_run import audit, CONTRACT
from summarize import distribution, summarize


def fixture(n=1, warm=False, backpressure=0, renew=False):
    scenario = dict(scenario='a',response_samples=10800,warm=warm,renew=renew,vad_ms=100,provider_ms=40,network_ms=0,backpressure_ms=backpressure)
    manifest = dict(count=n,scenarios=[scenario])
    samples, warmups, journal = [], [], []
    clock = dict(node_before_ns=10,python_stamp_ns=20,node_after_ns=30,bracket_ns=20,same_clock_verified=True)
    def row(attempt, base, iswarm=False):
        offsets = [('mic_start',100),('mic_end',300),('sourcequeue_end',320),('queue_end',330),('mock_last_input',340),('commit',400),('mock_audio_send',440),('provider_audio',441),('sdk_audio_frame',442),('cli_packet',443),('native_input',550),('sfu_signal',560),('sfu_last_signal',1000),('pipe_finished',990)]
        points = {name:base+offset*1_000_000 for name,offset in offsets}
        integ = dict(response_samples=10800,pipe_bytes=44160,native_bytes=44160,pipe_packets=23,native_packets=23,payload_samples=21600,drained_samples=21600,discarded_samples=0,unconfirmed_samples=0,pipe_sha256='1'*64,native_sha256='1'*64,native_matches_pipe=True,receiver_hits=22,provider_connections=1,max_drain_ns=7000)
        if backpressure and not iswarm:
            points.update(pipe_stop=points['cli_packet']+1000,pipe_resume=points['cli_packet']+90_001_000)
            integ['max_drain_ns']=89_000_000
        if renew and not iswarm:
            integ['renewal']=dict(same_sid_pipes_epoch=True,native_source_readers_preserved=True,native_renewal_flushes=0,started_ns=base+650_000_000,completed_ns=base+700_000_000,during_response=True)
        session = 1 if warm else attempt
        result = dict(scenario='a',attempt=attempt,warmup=iswarm,status='valid',session=session,points_ns=points,integrity=integ,clock=copy.deepcopy(clock),fixture={k:scenario[k] for k in ('vad_ms','provider_ms','network_ms','backpressure_ms')})
        if iswarm: result['fixture']['backpressure_ms']=0
        journal.append(dict(scenario='a',attempt=attempt,warmup=iswarm,started_ns=base+50_000_000))
        return result
    if warm: warmups.append(row(1,100_000_000,True))
    for index in range(1,n+1): samples.append(row(index,index*2_000_000_000))
    outcomes = [dict(scenario='a',planned_valid=n,attempts=n,valid=n,failures=0,warmups=len(warmups),unattempted_target=0)]
    return manifest,samples,warmups,journal,outcomes


class AuditTests(unittest.TestCase):
    def rejected(self, mutate, args=None):
        args = list(args or fixture()); mutate(args)
        result = audit(*args)
        self.assertFalse(result['complete_verified'])
        self.assertGreater(result['validation']['error_count'],0)
        return result

    def test_closed_smoke_and_distribution(self):
        r = audit(*fixture()); self.assertTrue(r['complete_verified']); self.assertFalse(r['distribution_verified'])
        r = audit(*fixture(100)); self.assertTrue(r['distribution_verified'])
        self.assertEqual(r['scenarios']['a']['derived_padding_bytes'],960)
        self.assertTrue(audit(*fixture(warm=True,backpressure=90,renew=True))['complete_verified'])

    def test_every_required_endpoint_is_mandatory(self):
        for point in CONTRACT['required_points']:
            with self.subTest(point=point):
                self.rejected(lambda a,p=point:a[1][0]['points_ns'].pop(p))

    def test_counterexamples_from_all_three_review_rounds(self):
        cases = {
            'unknown_status':lambda a:a[1][0].update(status='banana'),
            'unknown_warmup':lambda a:a[2].append(dict(scenario='unknown',attempt=1,warmup=True,status='failure')),
            'unknown_start':lambda a:a[3][0].update(scenario='unknown'),
            'unknown_outcome':lambda a:a[4].append(dict(scenario='unknown')),
            'duplicate_outcome_correct_last':lambda a:a[4].insert(0,dict(scenario='a',attempts=999)),
            'duplicate_terminal':lambda a:a[1].append(copy.deepcopy(a[1][0])),
            'duplicate_start':lambda a:a[3].append(copy.deepcopy(a[3][0])),
            'missing_start':lambda a:a[3].clear(),
            'noncontiguous_attempts':lambda a:(a[3][0].update(attempt=2),a[1][0].update(attempt=2)),
            'missing_outcome':lambda a:a[4].clear(),
            'future_start':lambda a:a[3][0].update(started_ns=a[1][0]['points_ns']['mic_start']+1),
            'invalid_digest':lambda a:a[1][0]['integrity'].update(pipe_sha256='garbage'),
            'wrong_native_digest':lambda a:a[1][0]['integrity'].update(native_sha256='2'*64),
            'mock_input_after_commit':lambda a:a[1][0]['points_ns'].update(mock_last_input=a[1][0]['points_ns']['commit']+1),
            'receiver_last_before_first':lambda a:a[1][0]['points_ns'].update(sfu_last_signal=a[1][0]['points_ns']['sfu_signal']-1),
            'finish_before_first_packet':lambda a:a[1][0]['points_ns'].update(pipe_finished=1),
            'missing_warmup':lambda a:a[0]['scenarios'][0].update(warm=True),
            'missing_renewal':lambda a:a[0]['scenarios'][0].update(renew=True),
            'wrong_fixture':lambda a:a[1][0]['fixture'].update(vad_ms=1),
            'session_bool':lambda a:a[1][0].update(session=True),
            'identity_bool':lambda a:a[1][0].update(attempt=True),
            'backpressure_without_receipt':lambda a:(a[0]['scenarios'][0].update(backpressure_ms=90),a[1][0]['fixture'].update(backpressure_ms=90),a[1][0]['integrity'].update(max_drain_ns=90_000_000)),
        }
        for name, mutation in cases.items():
            with self.subTest(case=name): self.rejected(mutation)

    def test_counts_and_clock_are_not_flags_only(self):
        for field in CONTRACT['integrity']['count_rules']:
            with self.subTest(field=field): self.rejected(lambda a,f=field:a[1][0]['integrity'].update({f:-1}))
        for field in CONTRACT['clock']['required']:
            with self.subTest(field=field): self.rejected(lambda a,f=field:a[1][0]['clock'].pop(f))
        for changes in [dict(bracket_ns=-1),dict(bracket_ns=21),dict(python_stamp_ns=31),dict(python_stamp_ns=9),dict(same_clock_verified=False),dict(node_after_ns=3_000_000_000,bracket_ns=2_999_999_990)]:
            with self.subTest(changes=changes): self.rejected(lambda a,c=changes:a[1][0]['clock'].update(c))

    def test_pause_duration_is_independent_evidence(self):
        for duration in (1,79_999_999,100_000_000):
            with self.subTest(duration=duration):
                self.rejected(lambda a,d=duration:a[1][0]['points_ns'].update(pipe_resume=a[1][0]['points_ns']['pipe_stop']+d),fixture(backpressure=90))
        for duration in (80_000_000,99_999_999):
            a=fixture(backpressure=90); a[1][0]['points_ns']['pipe_resume']=a[1][0]['points_ns']['pipe_stop']+duration
            self.assertTrue(audit(*a)['complete_verified'])

    def test_warmup_finishing_during_question_is_rejected(self):
        a=fixture(warm=True); p=a[1][0]['points_ns']
        self.rejected(lambda x:x[2][0]['points_ns'].update(pipe_finished=p['mic_start']+1),a)
        self.rejected(lambda x:x[2][0].update(session=2),fixture(warm=True))
        self.rejected(lambda x:x[2][0]['integrity'].update(provider_connections=2),fixture(warm=True))
        self.rejected(lambda x:x[1][0]['integrity'].update(provider_connections=2),fixture(warm=True))
        self.rejected(lambda x:x[2].append(copy.deepcopy(x[2][0])),fixture(warm=True))

    def test_errors_and_interrupted_starts_stay_in_denominator(self):
        for status in ('failure','timeout','abort'):
            a=fixture(); a[1].append(dict(scenario='a',attempt=2,status=status,reason='control',session=2))
            a[3].append(dict(scenario='a',attempt=2,started_ns=5_000_000_000)); a[4][0].update(attempts=2,failures=1)
            r=audit(*a); self.assertTrue(r['complete_verified']);self.assertEqual(r['scenarios']['a']['denominator_including_interrupted'],2)
            self.assertEqual(r['scenarios']['a']['status_counts'][status],1)
        r=self.rejected(lambda a:a[3].append(dict(scenario='a',attempt=2,started_ns=5_000_000_000)))
        self.assertEqual(r['scenarios']['a']['denominator_including_interrupted'],2)
        self.assertEqual(r['scenarios']['a']['warmups']['attempted'],0)

    def test_failed_session_cannot_supply_retry(self):
        a=fixture(warm=True)
        failed=dict(scenario='a',attempt=1,status='failure',reason='control',session=1)
        a[1][0]['attempt']=2;a[3][-1]['attempt']=2
        a[1].insert(0,failed);a[3].append(dict(scenario='a',attempt=1,started_ns=1_500_000_000));a[4][0].update(attempts=2,failures=1)
        self.assertFalse(audit(*a)['complete_verified'])

    def test_no_invented_sourcequeue_queue_or_pipe_receiver_order(self):
        a=fixture();p=a[1][0]['points_ns'];p['sourcequeue_end']=p['queue_end']+1
        p['pipe_finished']=p['sfu_last_signal']+1
        p['sourcequeue_end']=p['commit']+1
        p['queue_end']=p['mic_end']-1
        result=audit(*a);self.assertTrue(result['complete_verified'])
        self.assertEqual(result['scenarios']['a']['intervals']['mic_to_queue']['negative_count'],1)
        summary=summarize(a[1],['a'],1)
        self.assertEqual(summary['scenarios']['a']['intervals']['mic_to_queue']['negative_count'],1)
        self.assertLess(summary['scenarios']['a']['intervals']['mic_to_queue']['p95'],0)
        # Measured journal is before new-session setup clock in the runtime.
        a=fixture();a[3][0]['started_ns']=1
        self.assertTrue(audit(*a)['complete_verified'])

    def test_legacy_incomplete_is_reported_without_fabrication(self):
        a=fixture();a[1][0]['points_ns'].pop('mic_start');a[1][0]['clock']={'same_clock_verified':True,'bracket_ns':20}
        r=audit(*a);self.assertFalse(r['complete_verified']);s=r['scenarios']['a']
        self.assertEqual(s['attempted'],1);self.assertEqual(s['valid'],1);self.assertEqual(s['validated_valid'],0)
        self.assertTrue(s['quantiles_withheld_due_to_invalid_evidence'])
        self.assertEqual(s['intervals']['synthetic_mic_to_sfu'],{'n':0,'negative_count':0})
        self.assertNotIn('mic_start',a[1][0]['points_ns'])

    def test_nearest_rank_no_trimming_and_scenarios_separate(self):
        self.assertEqual(distribution(list(range(1,100))+[10000]),dict(n=100,p50=50,p90=90,p95=95,p99=99,max=10000,min=1))
        a=fixture(100);b=copy.deepcopy(a)
        b[0]['scenarios'][0]['scenario']='second';b[4][0]['scenario']='second'
        for row in b[1]+b[3]:row['scenario']='second'
        for row in b[1]:
            row['session']+=100
            for name in ('sfu_signal','sfu_last_signal'):row['points_ns'][name]+=1_000_000_000
        a[0]['scenarios'].extend(b[0]['scenarios']);a[1].extend(b[1]);a[3].extend(b[3]);a[4].extend(b[4])
        r=audit(*a);self.assertTrue(r['complete_verified'])
        self.assertEqual(r['scenarios']['second']['intervals']['synthetic_mic_to_sfu']['p95']-r['scenarios']['a']['intervals']['synthetic_mic_to_sfu']['p95'],1000)

    def test_malformed_inputs_are_structured_not_crashes(self):
        for change in [lambda a:a[1].append(None),lambda a:a[1][0].update(status=[]),lambda a:a[4].append(dict(scenario=[])),lambda a:a[0].update(scenarios=[None]),lambda a:a[1][0].update(points_ns=None),lambda a:a[1][0].update(integrity=None),lambda a:a[1][0].update(clock=None)]:
            with self.subTest(change=change):self.rejected(change)

    def test_review5_response_must_follow_own_question_start(self):
        a=fixture()
        points=a[1][0]['points_ns']
        end=max(points.values())+1_000_000_000
        points.update(mic_start=end,mic_end=end+200_000_000,sourcequeue_end=end+220_000_000)
        r=audit(*a);s=r['scenarios']['a']
        self.assertFalse(r['complete_verified']);self.assertEqual(s['validated_valid'],0)
        self.assertTrue(s['quantiles_withheld_due_to_invalid_evidence'])
        self.assertEqual(s['intervals']['synthetic_mic_to_sfu']['n'],0)
        self.assertEqual({e['detail'] for e in r['validation']['errors'] if e['code']=='reversed_time'}, {'mic_start <= queue_end','mic_start <= mock_last_input'})

    def test_review5_indexed_evidence_error_invalidates_claimed_success(self):
        for changes in (dict(session=True),dict(warmup=True)):
            a=fixture();a[1][0].update(changes)
            r=audit(*a);s=r['scenarios']['a']
            self.assertFalse(r['complete_verified']);self.assertEqual(s['valid'],1)
            self.assertEqual(s['validated_valid'],0)
            self.assertTrue(s['quantiles_withheld_due_to_invalid_evidence'])
            self.assertEqual(s['intervals']['synthetic_mic_to_sfu']['n'],0)

    def test_review5_every_raw_start_counts_once_in_denominator(self):
        for extra in (dict(scenario='a',attempt=1,started_ns=50_000_000),dict(scenario='a',attempt=True,started_ns=1),dict(scenario='a',started_ns=1),dict(scenario='a',attempt=2,warmup='malformed',started_ns=1)):
            a=fixture();a[3].append(extra)
            r=audit(*a);s=r['scenarios']['a']
            self.assertFalse(r['complete_verified'])
            self.assertEqual(s['raw_starts'],2);self.assertEqual(s['paired_starts'],1)
            self.assertEqual(s['denominator_including_interrupted'],2)
            self.assertEqual(s['started_without_terminal'],1)
            self.assertEqual(len(r['reconciliation']['unpairable_raw_starts']),1)
            self.assertEqual(r['reconciliation']['raw_denominator_including_unpairable_starts'],2)
        a=fixture();a[3].extend([copy.deepcopy(a[3][0]) for _ in range(3)])
        r=audit(*a);self.assertEqual(r['scenarios']['a']['denominator_including_interrupted'],4)
        self.assertEqual(r['scenarios']['a']['paired_starts'],1)
        a=fixture(warm=True);a[3].append(copy.deepcopy(a[3][0]));r=audit(*a)
        self.assertEqual(r['scenarios']['a']['warmups']['denominator_including_interrupted'],2)
        self.assertEqual(r['scenarios']['a']['denominator_including_interrupted'],1)
        a=fixture();a[3].extend([None,dict(scenario='unknown',attempt=1,started_ns=1)])
        r=audit(*a);self.assertEqual(r['reconciliation']['unassigned_raw_starts'],2)
        self.assertEqual(r['reconciliation']['raw_denominator_including_unpairable_starts'],3)
        self.assertEqual(r['scenarios']['a']['denominator_including_interrupted'],1)

    def test_review6_all_validation_errors_trigger_final_campaign_gate(self):
        def noncontiguous(a):
            a[1][0]['attempt']=2;a[3][0]['attempt']=2
        def failure(a,status='failure',session=True):
            a[1].append(dict(scenario='a',attempt=2,status=status,session=session,reason='review6'))
            a[3].append(dict(scenario='a',attempt=2,started_ns=5_000_000_000))
            a[4][0].update(attempts=2,failures=1)
        def cold_reuse(a):
            row=copy.deepcopy(a[1][0]);row['attempt']=2
            row['points_ns']={k:v+10_000_000_000 for k,v in row['points_ns'].items()}
            a[1].append(row);a[3].append(dict(scenario='a',attempt=2,started_ns=12_050_000_000))
            a[0]['count']=2;a[4][0].update(planned_valid=2,attempts=2,valid=2)
        def malformed_failure(a):
            a[1].append(dict(scenario='a',attempt=True,status='failure',session=2))
            a[4][0].update(attempts=2,failures=1)
        def before_question(a):
            p=a[1][0]['points_ns'];end=max(p.values())+1_000_000_000
            p.update(mic_start=end,mic_end=end+200_000_000,sourcequeue_end=end+220_000_000)
        mutations = {
            'noncontiguous_own_identity':noncontiguous,
            'known_failure_session_bool':failure,
            'known_unknown_status':lambda a:failure(a,status='banana',session=2),
            'cold_session_reused':cold_reuse,
            'known_malformed_failure':malformed_failure,
            'all_response_before_question':before_question,
            'missing_clockstamp':lambda a:a[1][0]['clock'].pop('python_stamp_ns'),
            'duplicate_raw_start':lambda a:a[3].append(copy.deepcopy(a[3][0])),
            'malformed_raw_start':lambda a:a[3].append(dict(scenario='a',attempt=True,started_ns=1)),
            'digest_mismatch':lambda a:a[1][0]['integrity'].update(native_sha256='f'*64),
            'receiver_zero':lambda a:a[1][0]['integrity'].update(receiver_hits=0),
            'last_payload_missing':lambda a:a[1][0]['integrity'].update(drained_samples=21599),
            'outcome_count_mismatch':lambda a:a[4][0].update(valid=999),
            'unknown_outcome':lambda a:a[4].append(dict(scenario='unassigned')),
            'unassigned_raw_start':lambda a:a[3].append(None),
            'unassigned_terminal':lambda a:a[1].append(dict(scenario='unassigned',attempt=1,status='failure',session=2)),
        }
        for name, mutate in mutations.items():
            with self.subTest(case=name):
                a=list(fixture());mutate(a);r=audit(*a)
                self.assertGreater(r['validation']['error_count'],0)
                self.assertTrue(r['campaign_quantiles_withheld_due_to_validation_errors'])
                self.assertFalse(r['all_minima_met']);self.assertFalse(r['complete_verified'])
                for report in r['scenarios'].values():
                    self.assertEqual(report['validated_valid'],0)
                    self.assertFalse(report['minimum_met'])
                    self.assertEqual(report['verified_target_remaining'],a[0]['count'])
                    self.assertTrue(report['quantiles_withheld_due_to_invalid_evidence'])
                    for interval in list(report['intervals'].values())+list(report['auxiliary_intervals'].values()):
                        self.assertEqual(interval['n'],0)
                        self.assertFalse(any(key in interval for key in ('p50','p90','p95','p99','max','min')))
                self.assertEqual(r['scenarios']['a']['attempted'],sum(row.get('scenario')=='a' for row in a[1]))
                self.assertEqual(r['scenarios']['a']['valid'],sum(row.get('scenario')=='a' and row.get('status')=='valid' for row in a[1]))

    def test_campaign_gate_includes_scenarios_without_own_errors(self):
        a=fixture();second=copy.deepcopy(a)
        second[0]['scenarios'][0]['scenario']='second';second[1][0].update(scenario='second',session=2)
        second[3][0]['scenario']='second';second[4][0]['scenario']='second'
        a[0]['scenarios'].extend(second[0]['scenarios']);a[1].extend(second[1]);a[3].extend(second[3]);a[4].extend(second[4])
        a[4][-1]['valid']=999
        r=audit(*a)
        for report in r['scenarios'].values():
            self.assertEqual(report['recordwise_validated_valid'],1)
            self.assertEqual(report['validated_valid'],0)
            self.assertEqual(report['intervals']['synthetic_mic_to_sfu']['n'],0)
            self.assertEqual(report['denominator_including_interrupted'],1)

    def test_normal_failure_statuses_do_not_trigger_campaign_gate(self):
        for status in ('failure','timeout','abort'):
            a=fixture();a[1].append(dict(scenario='a',attempt=2,status=status,session=2,reason='control'))
            a[3].append(dict(scenario='a',attempt=2,started_ns=5_000_000_000));a[4][0].update(attempts=2,failures=1)
            r=audit(*a);s=r['scenarios']['a']
            self.assertEqual(r['validation']['error_count'],0)
            self.assertFalse(r['campaign_quantiles_withheld_due_to_validation_errors'])
            self.assertEqual(s['validated_valid'],1);self.assertEqual(s['intervals']['synthetic_mic_to_sfu']['n'],1)
            self.assertEqual(s['status_counts'][status],1);self.assertEqual(s['denominator_including_interrupted'],2)

    def test_v3_actual_renewal_must_finish_during_response(self):
        args=fixture(warm=True,renew=True)
        result=audit(*args)
        self.assertTrue(result['complete_verified'])
        self.assertEqual(result['validation']['error_count'],0)
        self.assertNotIn('renewal',args[2][0]['integrity'])
        cases = {
            'missing_started':lambda r,p:r.pop('started_ns'),
            'missing_completed':lambda r,p:r.pop('completed_ns'),
            'missing_during':lambda r,p:r.pop('during_response'),
            'false_during':lambda r,p:r.update(during_response=False),
            'truthy_during':lambda r,p:r.update(during_response=1),
            'bool_started':lambda r,p:r.update(started_ns=True),
            'bool_completed':lambda r,p:r.update(completed_ns=True),
            'zero_started':lambda r,p:r.update(started_ns=0),
            'unsafe_completed':lambda r,p:r.update(completed_ns=2**53),
            'before_native':lambda r,p:r.update(started_ns=p['native_input']-1),
            'completion_before_start':lambda r,p:r.update(completed_ns=r['started_ns']-1),
            'completion_at_finish':lambda r,p:r.update(completed_ns=p['pipe_finished']),
            'completion_after_finish':lambda r,p:r.update(completed_ns=p['pipe_finished']+1),
            'entirely_after_finish':lambda r,p:r.update(started_ns=p['pipe_finished']+1,completed_ns=p['pipe_finished']+2),
        }
        for name, mutation in cases.items():
            with self.subTest(case=name):
                args=fixture(warm=True,renew=True);row=args[1][0]
                mutation(row['integrity']['renewal'],row['points_ns'])
                result=audit(*args);scenario=result['scenarios']['a']
                self.assertGreater(result['validation']['error_count'],0)
                self.assertFalse(result['complete_verified'])
                self.assertEqual(scenario['valid'],1)
                self.assertEqual(scenario['validated_valid'],0)
                self.assertEqual(scenario['denominator_including_interrupted'],1)
                self.assertTrue(scenario['quantiles_withheld_due_to_invalid_evidence'])
                self.assertTrue(all(i['n']==0 for i in list(scenario['intervals'].values())+list(scenario['auxiliary_intervals'].values())))
        # Nanosecond resolution allows equal native/start and start/completion.
        args=fixture(renew=True);row=args[1][0]
        row['integrity']['renewal'].update(started_ns=row['points_ns']['native_input'],completed_ns=row['points_ns']['native_input'])
        self.assertTrue(audit(*args)['complete_verified'])
        args=fixture(renew=True);row=args[1][0]
        row['integrity']['renewal']['completed_ns']=row['points_ns']['pipe_finished']-1
        self.assertTrue(audit(*args)['complete_verified'])

    def warmup_failure_parent_fixture(self):
        a=fixture(warm=True)
        failed=copy.deepcopy(a[2][0]);failed.update(status='failure',reason='injected_warmup_failure')
        failed_start=copy.deepcopy(a[3][0])
        for row in a[1]+a[2]:
            row.update(attempt=2,session=2)
            row['points_ns']={k:v+2_000_000_000 for k,v in row['points_ns'].items()}
        for start in a[3]:
            start['attempt']=2;start['started_ns']+=2_000_000_000
        parent=dict(scenario='a',attempt=1,warmup=False,session=1,status='failure',reason='warmup_failed',failure_phase='session_prepare',points_ns={},integrity={})
        a[1].insert(0,parent);a[2].insert(0,failed)
        a[3].extend([dict(scenario='a',attempt=1,warmup=False,started_ns=50_000_000),failed_start])
        a[4][0].update(attempts=2,failures=1,warmups=2)
        return a

    def test_failed_warmup_parent_placeholder_and_fresh_session_are_legitimate(self):
        a=self.warmup_failure_parent_fixture();r=audit(*a);s=r['scenarios']['a']
        self.assertTrue(r['complete_verified'])
        self.assertEqual(r['validation']['errors'],[])
        self.assertEqual(s['validated_valid'],1)
        self.assertEqual(s['denominator_including_interrupted'],2)
        self.assertEqual(s['status_counts'],{'failure':1,'valid':1})
        self.assertEqual(s['warmups']['denominator_including_interrupted'],2)
        self.assertEqual(r['reconciliation']['warmup_failure_parent_placeholders'],[('a',False,1)])

    def test_failed_warmup_parent_exception_cannot_mask_real_session_reuse(self):
        # A real media failure, clock evidence, wrong reason or parent started
        # after warmup cannot masquerade as the enclosing preparation attempt.
        for change in (lambda p,j:p.update(points_ns={'mic_start':200_000_000}),lambda p,j:p.update(integrity={'pipe_bytes':1920}),lambda p,j:p.update(clock={}),lambda p,j:p.update(reason='other_failure'),lambda p,j:p.update(failure_phase='renewal'),lambda p,j:j.update(started_ns=160_000_000)):
            a=self.warmup_failure_parent_fixture();parent=a[1][0]
            journal=next(row for row in a[3] if row['attempt']==1 and row.get('warmup') is False)
            change(parent,journal);r=audit(*a)
            self.assertFalse(r['complete_verified'])
            self.assertIn('failed_session_reused',{e['code'] for e in r['validation']['errors']})
            self.assertEqual(r['scenarios']['a']['validated_valid'],0)
        a=self.warmup_failure_parent_fixture()
        # The valid measured successor actually reuses the failed session.
        a[1][1]['session']=1;r=audit(*a)
        self.assertFalse(r['complete_verified'])
        self.assertIn('failed_session_reused',{e['code'] for e in r['validation']['errors']})
        self.assertEqual(r['scenarios']['a']['intervals']['synthetic_mic_to_sfu']['n'],0)

    def test_help_needs_no_campaign_or_external_resources(self):
        p=subprocess.run([sys.executable,str(Path(__file__).with_name('audit_run.py')),'--help'],capture_output=True,text=True)
        self.assertEqual(p.returncode,0);self.assertIn('--out',p.stdout)


if __name__=='__main__': unittest.main()
