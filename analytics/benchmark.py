"""Time the complete ledger pipeline on one million synthetic AUD records."""
from tempfile import TemporaryDirectory
from pathlib import Path
from time import perf_counter
import duckdb
from ledger import process

with TemporaryDirectory() as folder:
    root=Path(folder)
    csv=root/'ledger.csv'
    duckdb.sql("""SELECT i//2 AS journal, i%2+1 AS account, '2026-06-01' AS posting_date,
        (i%2)*11.27 AS debit, ((i+1)%2)*11.27 AS credit, 'Alex' AS entered_by,
        'automatic' AS entry_type FROM range(1000000) t(i)""").write_csv(str(csv),header=True)
    start=perf_counter()
    report=process(csv,root/'results',100,42,'systematic')
    assert report['accepted']==1000000 and report['debit']==report['credit']=='5635000.00'
    assert report['sample']['size']==100
    print('1M rows reconciled in %.2f seconds' % (perf_counter()-start))
