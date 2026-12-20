"""Shared data loading and discount classification. Reads the supplied data folder; writes nothing."""
from pathlib import Path
import numpy as np, pandas as pd

def find(folder, name):
    folder = Path(folder)
    for sub in ('', 'data', 'csv', 'data/csv'):
        p = folder / sub / name
        if p.is_file(): return p
    raise FileNotFoundError(f'{name} not found under {folder}')

def strip(df):
    for c in df.columns:
        if df[c].dtype == object: df[c] = df[c].str.strip()
    df.columns = [c.strip() for c in df.columns]
    return df

def load(folder):
    """sales_rows (latin-1, NULL = missing, padded text), joined to invoice_head for the branch."""
    s = strip(pd.read_csv(find(folder, 'sales_rows.csv'), encoding='latin-1', na_values=['NULL'], keep_default_na=False, low_memory=False))
    s['date'] = pd.to_datetime(dict(year=s.ANNEE, month=s.MOIS, day=s.JOUR))
    s['BRUT'] = s.CA_NET + s.REMISE                      # gross at list price = net + discount (free goods included)
    s['week'] = s.date - pd.to_timedelta(s.date.dt.weekday, unit='D')
    h = strip(pd.read_csv(find(folder, 'invoice_head.csv'), na_values=['NULL'], keep_default_na=False, low_memory=False))
    s = s.merge(h[['SINVOICE_CODE', 'BRANCH_CODE']].rename(columns={'SINVOICE_CODE': 'NUMERO_FACTURE'}), on='NUMERO_FACTURE', how='left')
    s['code'] = s.PROMO_CODE_ARTICLE.replace('', np.nan).fillna(s.PROMO_CODE_MIX_ARTICLE.replace('', np.nan))
    return s, h

def classify(folder, s, h):
    """Team rule classes: each promo code x channel is split into episodes (gaps > 8 weeks).
    permanent = > 26 weeks; long = 5-26 weeks; flash = <= 4 weeks; account deal = 1-2 users.
    Campaign = flash or long. Lines without a code take the class of their invoice's rules."""
    pdt = strip(pd.read_csv(find(folder, 'promo_details.csv'), low_memory=False, na_values=['NULL'], usecols=['SINVOICE_CODE', 'PROMO_CODE']))
    hd = h[['SINVOICE_CODE', 'THEDATE', 'Code client']].copy()
    hd['date'] = pd.to_datetime(hd.THEDATE.str[:10]); hd['week'] = hd.date - pd.to_timedelta(hd.date.dt.dayofweek, unit='D')
    canal = s.groupby('CodeClient').TYPE_CANAL.first()
    u = pdt.drop_duplicates().merge(hd.rename(columns={'Code client': 'client'})[['SINVOICE_CODE', 'client', 'week']], on='SINVOICE_CODE')
    u['canal'] = u.client.map(canal); u = u.dropna(subset=['canal'])
    W0, G = u.week.min(), 8; rows = []
    for (code, ch), d in u.groupby(['PROMO_CODE', 'canal']):
        w = np.sort(((d.week.unique() - W0) / np.timedelta64(7, 'D')).astype(int)); cut = np.concatenate([[0], np.cumsum(np.diff(w) - 1 > G)])
        for e in np.unique(cut):
            a, b = W0 + pd.Timedelta(weeks=int(w[cut == e].min())), W0 + pd.Timedelta(weeks=int(w[cut == e].max()))
            users = d[d.week.between(a, b)].client.nunique(); dur = (b - a).days // 7 + 1
            rows.append((code, ch, a, b, 'deal' if users < 3 else 'flash' if dur <= 4 else 'long' if dur <= 26 else 'permanent'))
    EP = pd.DataFrame(rows, columns=['PROMO_CODE', 'canal', 'debut', 'fin', 'classe'])
    x = u.merge(EP, on=['PROMO_CODE', 'canal']); x = x[(x.week >= x.debut) & (x.week <= x.fin)]
    ic = x.groupby(['SINVOICE_CODE', 'PROMO_CODE']).classe.first().reset_index().rename(columns={'SINVOICE_CODE': 'NUMERO_FACTURE', 'PROMO_CODE': 'code'})
    s = s.merge(ic, on=['NUMERO_FACTURE', 'code'], how='left')
    fac = ic.groupby('NUMERO_FACTURE').classe.agg(lambda c: c.iat[0] if c.nunique() == 1 else 'mixed')
    m = s.classe.isna() & (s.REMISE > 0); s.loc[m, 'classe'] = s.loc[m, 'NUMERO_FACTURE'].map(fac)
    s.loc[(s.REMISE > 0) & s.classe.isna(), 'classe'] = 'unmatched'
    s['camp'] = s.classe.isin(['flash', 'long']).astype(int)
    # direct basket users (13% SLV+MNT/BRZ basket codes), used to separate the basket from the drift analysis
    p = strip(pd.read_csv(find(folder, 'promo_details.csv'), low_memory=False, na_values=['NULL']))
    bc = p[p.PROMO_CODE.str.contains('13%') & p.PROMO_CODE.str.contains('SLV') & (p.PROMO_CODE.str.contains('MNT') | p.PROMO_CODE.str.contains('BRZ'))]
    basket = set(s[s.NUMERO_FACTURE.isin(set(bc.SINVOICE_CODE))].CodeClient.unique())
    return s, basket
