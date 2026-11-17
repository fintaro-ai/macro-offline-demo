"""Independent known-value checks for required denominator and quantiles."""
import unittest
from summarize import POINTS, distribution, summarize

class AnalysisTests(unittest.TestCase):
    def test_nearest_rank_preserves_outlier(self):
        d=distribution(list(range(1,100))+[10000])
        self.assertEqual((d['p50'],d['p90'],d['p95'],d['p99'],d['max']),(50,90,95,99,10000))
    def test_denominator_and_scenarios_are_separate(self):
        points={p:i*1_000_000 for i,p in enumerate(POINTS)}
        rows=[{'scenario':'a','attempt':i,'status':'valid','points_ns':points} for i in range(100)]
        rows += [{'scenario':'a','attempt':100,'status':'timeout','reason':'receiver'}, {'scenario':'b','attempt':0,'status':'abort','reason':'expiry'}]
        s=summarize(rows,['a','b'])
        self.assertFalse(s['all_minima_met'])
        self.assertEqual(s['scenarios']['a']['attempted'],101)
        self.assertEqual(s['scenarios']['a']['intervals']['synthetic_mic_to_sfu']['p95'],6)
        self.assertEqual(s['scenarios']['b']['valid'],0)
    def test_no_silent_invalid_or_duplicate_valid(self):
        row={'scenario':'a','attempt':0,'status':'valid','points_ns':{}}
        with self.assertRaises(ValueError):summarize([row],['a'])
        row['status']='timeout'
        with self.assertRaises(ValueError):summarize([row,row],['a'])
    def test_invalid_measurement_configuration_rejected(self):
        for scenarios,required in [([],100),(['a','a'],100),([''],100),(['a'],0),(['a'],-1)]:
            with self.assertRaises(ValueError):summarize([],scenarios,required)

if __name__ == '__main__':unittest.main()
