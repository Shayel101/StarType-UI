import unittest, tempfile, os
from unittest.mock import patch
import duckdb
from server.archive import research, sectors, lookup, catalog, position
class Archive(unittest.TestCase):
    def test_lookup(self):
        with patch('server.archive.tap',return_value=[[1234567890123456789,1,2,3,None,None,.001]]):
            row=lookup('1,2')[0]
            self.assertEqual(row['id'],'1234567890123456789')
            self.assertEqual(row['sep'],3.6)
        with self.assertRaises(ValueError): position('90,91')
    @unittest.skipUnless(os.getenv("STARTYPE_RUN"),"No saved run configured")
    def test_research(self):
        rows=research("")["rows"]
        self.assertTrue(rows)
        self.assertTrue(all(row["status"] in ("insufficient","disagreement") for row in rows))
        self.assertEqual(research(rows[0]["source_id"])["rows"],rows[:1])
    def test_cadence(self):
        r=dict(target_name="123",sequence_number=82,s_ra=22.,s_dec=10.,obsid="456",obs_id="standard",t_exptime=120)
        with patch('server.archive.Observations.query_criteria',return_value=[dict(r,t_exptime=20,obs_id='fast'),r]):
            self.assertEqual([s['obs'] for s in sectors(22.,10.)],['456'])
    def test_local(self):
        with tempfile.TemporaryDirectory() as temp:
            path=temp+'/data.parquet'
            duckdb.sql(f"copy (select 1234567890123456789 as source_id, 12 as ra, 2 as dec) to '{path}' (format parquet)")
            with patch.dict(os.environ,STARTYPE_CATALOG=path):
                self.assertEqual(catalog('1234567890123456789')[0]['ra'],12)
                self.assertEqual(catalog('1234567890123456788'),[])
