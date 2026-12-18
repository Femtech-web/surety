import re,json,math,collections,itertools
from pathlib import Path
stop=set('the of and a to in for shall be is by with as or on that an this under not are at which from it such any may have those where has pursuant its their paragraph article regulation directive member states european union commission point referred same each after before than up only within less more no been also they them into should must accordance all when until first second third'.split())
nums=set('one two three four five six seven eight nine ten twelve fifteen twenty thirty forty fifty sixty ninety hundred million billion annually months years days hours'.split())
def stem(w):
 return w[:-1] if w.endswith('s') and len(w)>4 and not w.endswith('ss') else w
outs={(r['f'],r['n']):r['score'] for r in json.loads(Path('_work/outliers.json').read_text())}
known={(v['location']) for f in json.loads(Path('_work/findings_draft.json').read_text()) for v in f['evidence']}
rows=[]; inv=collections.defaultdict(list);wd=collections.defaultdict(set)
for p in sorted(Path('.').glob('*.txt')):
 for n,s in enumerate(p.read_text().splitlines(),1):
  ts=[stem(w) for w in re.findall('[a-z]+|[0-9]+',s.lower())]
  for w in set(ts):wd[w].add(p.name)
  if len(s)<40 or len(s)>400 or not re.match('[A-Z]',s) or not s.endswith('.'):continue
  if re.match(r'Article|Directive|Regulation|Council |Commission (Recommendation|Regulation|Decision)|Judgment|OJ ',s):continue
  if not re.search(r'\b(shall|must|is|are|has|may|will|lies)\b',s):continue
  rows.append({'f':p.name,'n':n,'s':s,'t':ts})
for i,r in enumerate(rows):
 for ng in set(zip(r['t'],r['t'][1:],r['t'][2:])):
  if all(w in stop or w in nums or w.isdigit() for w in ng):continue
  inv[ng].append(i)
cands=set()
for ng,inds in inv.items():
 if len(inds)>20:continue
 for a,b in itertools.combinations(inds,2):
  if rows[a]['f']!=rows[b]['f']:cands.add((a,b))
res=[]
for a,b in cands:
 x,y=rows[a],rows[b];u,v=set(x['t'])-stop,set(y['t'])-stop
 if len(u&v)<3:continue
 if f"{x['f']}:{x['n']}" in known and f"{y['f']}:{y['n']}" in known:continue
 if x['s']==y['s']:continue
 weight=lambda w:math.log(80/(1+len(wd[w])))+0.2
 j=sum(weight(w) for w in u&v)/sum(weight(w) for w in u|v)
 if j<0.12:continue
 d=(u^v)-nums
 if len(d)<2:continue
 uncommon=[w for w in u&v if len(wd[w])<=8 and len(w)>3 and w not in nums]
 score=(0.5+min(outs.get((r['f'],r['n']),0) for r in [x,y]))*(j+0.05*len(uncommon))
 res.append({'score':round(score,4),'j':round(j,3),'a':{k:x[k] for k in ['f','n','s']},'b':{k:y[k] for k in ['f','n','s']}})
res.sort(key=lambda r:r['score'],reverse=True)
Path('_work/stem_pairs.json').write_text(json.dumps(res,ensure_ascii=False,indent=2))
with open('_work/stem_pairs.txt','w') as f:
 for i,p in enumerate(res):
  f.write('\n'+str(i)+' score='+str(p['score'])+' J='+str(p['j'])+'\n')
  for x in [p['a'],p['b']]:f.write(x['f']+':'+str(x['n'])+' '+x['s']+'\n')
print('N',len(res))
print(Path('_work/stem_pairs.txt').read_text()[:75000])
