import re,json,math,collections,itertools
from pathlib import Path
stop=set('the of and a to in for shall be is by with as or on that an this under not are at which from it such any may have those where has pursuant its their paragraph article regulation directive member states european union commission point referred same each after before than up only within less more no been also they them into should must accordance all when until first second third years year months month days day hours hour one two three four five six seven eight nine ten twelve thirty sixty ninety period per following without either any both applies apply required requirements other once every then'.split())
def stem(w):return w[:-1] if w.endswith('s') and len(w)>4 and not w.endswith('ss') else w
outs={(r['f'],r['n']):r['score'] for r in json.loads(Path('_work/outliers.json').read_text())}
known={v['location'] for f in json.loads(Path('_work/findings_draft.json').read_text()) for v in f['evidence']}
rows=[];inv=collections.defaultdict(list);wc=collections.Counter();wd=collections.defaultdict(set)
for p in sorted(Path('.').glob('*.txt')):
 for n,s in enumerate(p.read_text().splitlines(),1):
  ts=[stem(w) for w in re.findall('[a-z]+',s.lower())];wc.update(ts)
  for w in set(ts):wd[w].add(p.name)
  if len(s)<35 or len(s)>400 or not re.match('[A-Z]',s) or not s.endswith('.'):continue
  if re.match(r'Article|Directive|Regulation|Council |Commission (Recommendation|Regulation|Decision)|Judgment|OJ ',s):continue
  if not re.search(r'\b(shall|must|is|are|has|may|will|lies)\b',s):continue
  rows.append({'f':p.name,'n':n,'s':s,'t':set(ts)-stop})
for i,r in enumerate(rows):
 for w in r['t']:
  if 2<=len(wd[w])<=7 and wc[w]<=20 and len(w)>4:inv[w].append(i)
cands=collections.defaultdict(set)
for w,inds in inv.items():
 for a,b in itertools.combinations(inds,2):
  if rows[a]['f']!=rows[b]['f']:cands[a,b].add(w)
res=[]
for (a,b),ws in cands.items():
 x,y=rows[a],rows[b];u,v=x['t'],y['t']
 if len(u&v)<3:continue
 if f"{x['f']}:{x['n']}" in known and f"{y['f']}:{y['n']}" in known:continue
 if x['s']==y['s'] or len(u^v)<2:continue
 score=sum(math.log(80/wc[w]) for w in ws)*(0.5+min(outs.get((r['f'],r['n']),0) for r in [x,y]))*(len(u&v)/len(u|v))
 res.append({'score':round(score,4),'w':sorted(ws),'a':{k:x[k] for k in ['f','n','s']},'b':{k:y[k] for k in ['f','n','s']}})
res.sort(key=lambda r:r['score'],reverse=True)
Path('_work/anchor_pairs.json').write_text(json.dumps(res,ensure_ascii=False,indent=2))
with open('_work/anchor_pairs.txt','w') as f:
 for i,p in enumerate(res):
  f.write('\n'+str(i)+' score='+str(p['score'])+' shared='+str(p['w'])+'\n')
  for x in [p['a'],p['b']]:f.write(x['f']+':'+str(x['n'])+' '+x['s']+'\n')
print('N',len(res))
print(Path('_work/anchor_pairs.txt').read_text()[:62000])
