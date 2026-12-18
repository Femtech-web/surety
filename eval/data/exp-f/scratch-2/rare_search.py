import re, json, math, collections, itertools
from pathlib import Path
rows=[]; total=collections.Counter(); wc=collections.defaultdict(collections.Counter);wd=collections.defaultdict(set)
for p in sorted(Path('.').glob('*.txt')):
 for num,line in enumerate(p.read_text().splitlines(),1):
  tok=set(re.findall(r'[a-z]+',line.lower()))
  wc[p.name].update(re.findall('[a-z]+',line.lower()))
  total.update(re.findall('[a-z]+',line.lower()))
  for w in tok:wd[w].add(p.name)
  if len(line)>35 and len(line)<600 and re.search(r'\b(shall|must|may|is|are|has|will)\b',line) and not re.match(r'\(?\d|[‘“"\']|Article|Directive|Regulation',line):
   rows.append({'f':p.name,'n':num,'s':line,'t':tok})
inv=collections.defaultdict(list)
for i,r in enumerate(rows):
 for w in r['t']:
  if 2<=len(wd[w])<=12 and wc[r['f']][w]<=3 and len(w)>3:inv[w].append(i)
cands=collections.defaultdict(set)
for w,inds in inv.items():
 if len(inds)>50:continue
 for a,b in itertools.combinations(inds,2):
  if rows[a]['f']!=rows[b]['f']:cands[a,b].add(w)
res=[]
for (a,b),ws in cands.items():
 if len(ws)<2:continue
 x,y=rows[a],rows[b]
 score=sum(math.log(80/(1+len(wd[w])))/(1+math.log(total[w]/2)) for w in ws)
 score=score/(len(x['s'])+len(y['s'])+100)**0.4
 res.append({'score':round(score,4),'w':sorted(ws),'a':{k:x[k] for k in ['f','n','s']},'b':{k:y[k] for k in ['f','n','s']}})
res.sort(key=lambda r:r['score'],reverse=True)
Path('_work/rare_pairs.json').write_text(json.dumps(res,ensure_ascii=False,indent=2))
with open('_work/rare_pairs.txt','w') as f:
 for i,p in enumerate(res):
  f.write('\n'+str(i)+' score='+str(p['score'])+' shared='+str(p['w'])+'\n')
  for x in [p['a'],p['b']]:f.write(x['f']+':'+str(x['n'])+' '+x['s']+'\n')
print('N',len(res))
print(Path('_work/rare_pairs.txt').read_text()[:62000])
