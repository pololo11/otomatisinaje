from datetime import date,timedelta
import unittest
import numpy as np
from sound import week,score
from voices import CAST,PROFILES,cues

class SoundTests(unittest.TestCase):
    def test_saturday_wib(self):
        saturday=date(2026,12,19)
        for i in range(7):
            for slot in ['1200','1800']:
                self.assertEqual(week(str(saturday+timedelta(days=i))+'-'+slot),saturday)
        self.assertEqual(str(week('2026-12-18-1800')),'2026-12-12')
        self.assertEqual(str(week('2026-12-26-1200')),'2026-12-26')
    def test_music(self):
        a=score('2026-12-19-1200')
        np.testing.assert_array_equal(a,score('2026-12-25-1800'))
        self.assertFalse(np.array_equal(a,score('2026-12-26-1200')))
        self.assertFalse(np.array_equal(a,score('2026-12-18-1800')))
    def test_speakers(self):
        self.assertEqual(len(set(PROFILES.values())),4)
        for room,names in CAST.items():
            lines=list(cues(['-',room]+list(range(10))))
            self.assertEqual([line[2] for line in lines[:4]],[names[2],names[1],names[0],names[1]])
            self.assertEqual([line[3] for line in lines],list(range(1,10)))
            self.assertEqual(set(names),{line[2] for line in lines})
            for (start,dur,_,_),nxt in zip(lines,lines[1:]):
                self.assertLessEqual(start+dur,nxt[0])
if __name__=='__main__':unittest.main()
