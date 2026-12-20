"""Test 2: machine learning vs rule-based baselines, walk-forward.
Target: each account's gross sales over the next 13 weeks. Origins every 4 weeks from Jan 2016 to Dec 2017.
Rules: last 13 weeks (MA13) and same 13 weeks last year. ML: Ridge (log) and LightGBM (L1), refit at each origin
on origins whose 13-week target was complete before the test origin. Writes model_predictions.json.
Usage: python run_model.py DATA_FOLDER"""
import sys, json, warnings
import numpy as np, pandas as pd
from sklearn.linear_model import Ridge
import lightgbm as lgb
from common import load
warnings.filterwarnings('ignore')

def main(folder):
    s, _ = load(folder)
    s = s[s.date < '2018-03-05']
    weeks = pd.date_range('2015-01-05', '2018-02-26', freq='7D')
    W = s.groupby(['CodeClient', 'week']).agg(b=('BRUT', 'sum'), r=('REMISE', 'sum')).reset_index()
    P = W.pivot(index='week', columns='CodeClient', values='b').reindex(weeks).fillna(0)
    R = W.pivot(index='week', columns='CodeClient', values='r').reindex(weeks).fillna(0)
    ch = s.groupby('CodeClient').TYPE_CANAL.first(); br = s.groupby('CodeClient').BRANCH_CODE.agg(lambda x: x.mode().iat[0])
    origins = pd.date_range('2016-01-04', '2017-12-04', freq='28D'); rows = []
    for o in origins:
        i = weeks.get_loc(o)
        for a in s.CodeClient.unique():
            x = P[a].values
            rows.append(dict(o=o, a=a, y=x[i:i+13].sum(), l13=x[i-13:i].sum(), l26=x[i-26:i].sum()/2, l52=x[i-52:i].sum()/4,
                             ly=x[i-52:i-39].sum(), ly_prev=x[i-65:i-52].sum(), rr=R[a].values[i-13:i].sum()/max(x[i-13:i].sum(), 1),
                             nz=(x[i-13:i] > 0).sum(), dir=int(ch[a] == 'DIRECT'), br2=int(br[a] == 2), m=o.month))
    D = pd.DataFrame(rows); D = D[(D.l52 > 0) | (D.y > 0)]
    F = ['l13', 'l26', 'l52', 'ly', 'ly_prev', 'rr', 'nz', 'dir', 'br2', 'm']; out = []
    for o in origins:
        tr = D[D.o + pd.Timedelta(weeks=13) <= o]; te = D[D.o == o]
        if tr.o.nunique() < 6 or te.empty: continue
        rg = Ridge(alpha=1.0).fit(np.c_[np.log1p(tr[F[:5]]), tr[F[5:]]], np.log1p(tr.y))
        pr = np.expm1(rg.predict(np.c_[np.log1p(te[F[:5]]), te[F[5:]]])).clip(0)
        gb = lgb.LGBMRegressor(n_estimators=200, learning_rate=0.05, num_leaves=8, min_child_samples=10, objective='l1', verbose=-1).fit(tr[F], tr.y)
        pg = gb.predict(te[F]).clip(0)
        for (_, r), p1, p2 in zip(te.iterrows(), pr, pg):
            out.append([r.a, str(r.o.date()), round(r.y, 2), round(r.l13, 2), round(r.ly, 2), round(float(p1), 2), round(float(p2), 2)])
    json.dump({'columns': ['account', 'origin', 'actual', 'rule_ma13', 'rule_last_year', 'ridge', 'lightgbm'], 'rows': out},
              open('model_predictions.json', 'w'))
    Q = pd.DataFrame(out, columns=['a', 'o', 'y', 'r13', 'rly', 'ridge', 'lgbm'])
    print('cases', len(Q), 'WAPE', {m: round(100 * (Q[m] - Q.y).abs().sum() / Q.y.sum(), 1) for m in ['r13', 'rly', 'ridge', 'lgbm']})

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '../../data')
