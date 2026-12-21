import tempfile
from pathlib import Path
import duckdb
from ledger import process


def test():
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        csv = root/'ledger.csv'
        csv.write_text('journal,account,posting_date,debit,credit,entered_by,entry_type\n'
                       '1,101,2026-06-06,1000.13,0,Pat,manual\n'
                       '1,201,2026-06-06,0,1000.13,Pat,manual\n')
        for i,method in enumerate(['random','systematic','random']):
            report=process(csv,root/str(i),1,45,method)
            assert report['debit']==report['credit']=='1000.13'
            assert len(duckdb.read_parquet(str(root/str(i)/'selected.parquet')).fetchall())==1
        assert (root/'0/selected.parquet').read_bytes()==(root/'2/selected.parquet').read_bytes()
        with csv.open('a') as f:
            f.write('2,101,2026-01-01,2.001,0,Pat,manual\n2,202,2026-01-01,0,2,Pat,manual\n')
        report=process(csv,root/'broken',1,45,'random')
        assert report['rejected']==report['unbalanced_journals']==1
        assert 'sample' not in report
        print('Ledger tests passed')


if __name__ == '__main__':
    test()
