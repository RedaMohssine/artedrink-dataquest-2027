"""Build the offline platform: python build_platform.py DATA_FOLDER  ->  ArteDrink_Platform_v8.html
Aggregates sales by account x brand x branch x week (and month) with campaign / non-campaign discounts.
Every number shown in the page is recalculated in the browser from these aggregates when a selection changes.
Run run_model.py first (it writes model_predictions.json for Test 2)."""
import sys, json, csv
from pathlib import Path
import numpy as np, pandas as pd
from common import load, classify
ROOT = Path(__file__).resolve().parent

def main(folder):
    s, h = load(folder)
    s, basket = classify(folder, s, h)
    s['branch'] = s.BRANCH_CODE.fillna(0).astype(int)
    W0 = pd.Timestamp('2014-12-29')
    s['w'] = ((s.week - W0).dt.days // 7).astype(int)
    s['m'] = (s.date.dt.year - 2015) * 12 + s.date.dt.month - 1
    accounts = sorted(s.CodeClient.unique()); A = {a: i for i, a in enumerate(accounts)}
    brands = sorted(s.BRAND.unique()); B = {b: i for i, b in enumerate(brands)}
    s['ai'] = s.CodeClient.map(A); s['bi'] = s.BRAND.map(B)
    wk = s.groupby(['ai', 'bi', 'branch', 'w', 'camp']).agg(g=('BRUT', 'sum'), d=('REMISE', 'sum')).reset_index()
    mo = s.groupby(['ai', 'bi', 'branch', 'm', 'camp']).agg(g=('BRUT', 'sum'), d=('REMISE', 'sum')).reset_index()
    cls = s[s.REMISE != 0].groupby(['ai', 'bi', 'branch', 'w', 'classe']).REMISE.sum().reset_index()
    CL = sorted(cls.classe.unique()); cls['ci'] = cls.classe.map({c: i for i, c in enumerate(CL)})
    ch = s.groupby('CodeClient').TYPE_CANAL.first(); mb = s.groupby('CodeClient').branch.agg(lambda x: x.mode().iat[0])
    acc = [[a, ch[a].title(), int(mb[a]), int(a in basket)] for a in accounts]
    r2 = lambda v: round(float(v), 3)
    data = dict(
        accounts=acc, brands=brands, classes=CL, week0=str(W0.date()),
        weekly=[[int(r.ai), int(r.bi), int(r.branch), int(r.w), int(r.camp), r2(r.g), r2(r.d)] for r in wk.itertuples()],
        monthly=[[int(r.ai), int(r.bi), int(r.branch), int(r.m), int(r.camp), r2(r.g), r2(r.d)] for r in mo.itertuples()],
        classes_weekly=[[int(r.ai), int(r.bi), int(r.branch), int(r.w), int(r.ci), r2(r.REMISE)] for r in cls.itertuples()],
        model=json.load(open(ROOT / 'model_predictions.json')),
        kpi=list(csv.reader(open(ROOT / 'ArteDrink_KPI_dictionary.csv', encoding='utf-8-sig'))),
        meta=dict(rows=int(len(s)), gross=r2(s.BRUT.sum()), discount=r2(s.REMISE.sum()), first=str(s.date.min().date()), last=str(s.date.max().date())))
    html = (ROOT / 'template.html').read_text(encoding='utf-8')
    for k, f in [('@CSS@', 'style.css'), ('@ENGINE@', 'engine.js'), ('@APP@', 'app.js')]:
        html = html.replace(k, (ROOT / f).read_text(encoding='utf-8'))
    html = html.replace('@DATA@', json.dumps(data, separators=(',', ':')).replace('<', '\\u003c'))
    (ROOT / 'ArteDrink_Platform_v8.html').write_text(html, encoding='utf-8')
    if '--check' in sys.argv:  # aggregates for check_engine.js (node); not part of the delivery
        json.dump(data, open(ROOT / '_data_check.json', 'w'), separators=(',', ':'))
    print('rows', len(s), 'weekly', len(wk), 'monthly', len(mo), 'html KB', round(len(html) / 1024))

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    main(args[0] if args else '../../data')
