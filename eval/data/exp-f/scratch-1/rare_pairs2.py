from pathlib import Path
from collections import defaultdict, Counter
from itertools import combinations
import re, json,math
rows=[]; df=Counter(); wf={}
stop=set('the a an of to for and in on by or be shall this that with is as are at it which from not no may should their its have has such those any all other under referred article regulation directive european union member states commission council parliament point paragraph accordance laid down set out within than each where can will without one more including only when into means'.split())
def tok(s):
 return [w[:-3]+'y' if w.endswith('ies') else w[:-1] if w.endswith('s') and not w.endswith('ss') else w for w in re.findall('[a-z]+',s.lower())]
for p in sorted(Path('.').glob('*.txt')):
 ls=p.read_text().splitlines();wf[p.name]=Counter(tok(' '.join(ls)))
 for n,s in enumerate(ls,1):
  ts=set(tok(s))-stop
  df.update(ts)
  if len(s)<50 or len(s)>750 or len(ts)<4:continue
  if re.match(r'^\(?\d+\) ?(?:Regulation|Directive|Council|Commission|Decision)|^(?:Regulation|Directive|Council Regulation|Commission Regulation) .*European Parliament',s) or 'OJ L' in s or 'OJ C' in s:continue
  rows.append((p.name,n,s,ts))
inv=defaultdict(list)
for i,r in enumerate(rows):
 for w in r[3]:
  if 2<=df[w]<=24:inv[w].append(i)
pairs=defaultdict(list)
for w,ids in inv.items():
 for a,b in combinations(ids,2):
  if rows[a][0]!=rows[b][0]:pairs[a,b].append(w)
out=[]
for (a,b),ws in pairs.items():
 if not ws:continue
 fa,na,sa,ta=rows[a]; fb,nb,sb,tb=rows[b]
 rarity=sum(math.log(50000/df[w])**2 for w in ws)
 anomaly=sum(1/math.sqrt(wf[fa][w]*wf[fb][w]) for w in ws)
 score=rarity*(anomaly**1.5)/math.sqrt(min(len(ta),len(tb)))
 if not (re.search(r'\b(shall|may|must|is|are|will|not)\b',sa) and re.search(r'\b(shall|may|must|is|are|will|not)\b',sb)):continue
 if len((ta&tb)-stop)<3:continue
 out.append({'score':round(score,1),'words':ws,'a':[fa,na,sa],'b':[fb,nb,sb]})
out.sort(key=lambda x:x['score'],reverse=True)
Path('_work/rare_pairs2.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
with Path('_work/rare_pairs2.txt').open('w') as f:
 for i,x in enumerate(out):
  f.write(f'[{i}] {x["score"]} {", ".join(x["words"])}\n')
  for side in ['a','b']:f.write(f'{x[side][0]}:{x[side][1]}: {x[side][2]}\n')
print('rows',len(rows),'pairs',len(out))
