from pathlib import Path
from collections import defaultdict, Counter
from itertools import combinations
import re, json, math, difflib
rows=[]
for p in sorted(Path('.').glob('*.txt')):
 for n,s in enumerate(p.read_text().splitlines(),1):
  tok=re.findall(r"[a-z]+(?:[-’'][a-z]+)*|\d+",s.lower())
  if len(s)<55 or len(tok)<9: continue
  rows.append((p.name,n,s,tok))
inv=defaultdict(list)
for i,(f,n,s,t) in enumerate(rows):
 for ng in set(tuple(t[k:k+4]) for k in range(len(t)-3)):
  inv[ng].append(i)
pairs=defaultdict(float); shared=Counter()
for ng, ids in inv.items():
 if len(ids)<2 or len(ids)>18 or len(set(rows[i][0] for i in ids))<2: continue
 if all(w in {'the','a','an','of','to','for','and','in','on','by','or','be','shall','this','that','with','is','as','are','at','it','which','from','not','no'} for w in ng): continue
 for a,b in combinations(ids,2):
  if rows[a][0]==rows[b][0]: continue
  if min(len(rows[a][2]),len(rows[b][2]))>700: continue
  pairs[a,b]+=math.log(100/len(ids)); shared[a,b]+=1
out=[]
for (a,b),score in pairs.items():
 fa,na,sa,ta=rows[a]; fb,nb,sb,tb=rows[b]
 la,lb=len(ta),len(tb)
 if sa==sb:continue
 # Retain short, similar passages and strong rare phrase links.
 ratio=shared[a,b]/min(la-3,lb-3)
 nums_a=re.findall(r'\d+',sa);nums_b=re.findall(r'\d+',sb)
 if ratio<.09 and shared[a,b]<3:continue
 rank=score/(min(la,lb)**.5) * (1 if max(la,lb)<130 else .65)
 out.append({'rank':round(rank,3),'shared':shared[a,b],'ratio':round(ratio,2),'a':[fa,na,sa],'b':[fb,nb,sb]})
out.sort(key=lambda x:x['rank'],reverse=True)
Path('_work/pairs.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
with Path('_work/pairs.txt').open('w') as f:
 for k,x in enumerate(out):
  f.write(f"[{k}] rank={x['rank']} shared={x['shared']} ratio={x['ratio']}\n")
  for side in ['a','b']:f.write(f"{x[side][0]}:{x[side][1]}: {x[side][2]}\n")
print('rows',len(rows),'shingles',len(inv),'candidate pairs',len(out))
