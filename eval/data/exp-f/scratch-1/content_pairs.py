from pathlib import Path
from collections import defaultdict, Counter
from itertools import combinations
import re, json,math
stop=set('the a an of to for and in on by or be shall this that with is as are at it which from not no may should their its have has such those any all other under referred article regulation directive european union member states commission council parliament point paragraph accordance laid down set out within than each where can will without one more including only when into means'.split())
def tok(s):
 return [w[:-3]+'y' if w.endswith('ies') else w[:-1] if w.endswith('s') and not w.endswith('ss') else w for w in re.findall(r'[a-z]+(?:-[a-z]+)*|\d+',s.lower())]
rows=[];freq={}
for p in sorted(Path('.').glob('*.txt')):
 freq[p.name]=Counter(tok(p.read_text()))
 for n,s in enumerate(p.read_text().splitlines(),1):
  if len(s)<45 or len(s)>750 or not s[0].isupper():continue
  if re.search(r'\b(Article|Articles|paragraph|subparagraph|Annex|Regulation|Directive|paragraphs)\b',s):continue
  if s.startswith(('Having regard','Acting in','Whereas','For the Council','For the European')):continue
  ts=[w for w in tok(s) if w not in stop]
  if len(ts)<4:continue
  rows.append((p.name,n,s,ts))
inv=defaultdict(list)
for i,r in enumerate(rows):
 for ng in set(tuple(r[3][k:k+2]) for k in range(len(r[3])-1)):
  inv[ng].append(i)
pairs=Counter()
for ng,ids in inv.items():
 if len(ids)>28:continue
 for a,b in combinations(ids,2):
  if rows[a][0]!=rows[b][0]:pairs[a,b]+=1
out=[]
for (a,b),shared in pairs.items():
 fa,na,sa,ta=rows[a];fb,nb,sb,tb=rows[b]
 if sa==sb or ta==tb:continue
 ws=set(ta)&set(tb)
 if len(ws)<3:continue
 value=sum(1/math.sqrt(freq[fa][w]*freq[fb][w]) for w in ws)
 score=value/(min(len(set(ta)),len(set(tb)))**.3)
 out.append({'score':round(score,3),'shared':shared,'a':[fa,na,sa],'b':[fb,nb,sb]})
out.sort(key=lambda x:x['score'],reverse=True)
Path('_work/content_pairs.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
with Path('_work/content_pairs.txt').open('w') as f:
 for i,x in enumerate(out):
  f.write(f'[{i}] {x["score"]} shared={x["shared"]}\n')
  for side in ['a','b']:f.write(f'{x[side][0]}:{x[side][1]}: {x[side][2]}\n')
print('rows',len(rows),'pairs',len(out))
