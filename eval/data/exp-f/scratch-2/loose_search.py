from pathlib import Path
import re, json, math, collections, itertools
rows=[]
for p in sorted(Path('.').glob('*.txt')):
 for num,line in enumerate(p.read_text().splitlines(),1):
  if len(line)<40:continue
  tok=re.findall(r"[a-z]+|\d+(?:[.,]\d+)*",line.lower())
  if len(tok)<7:continue
  rows.append({'f':p.name,'n':num,'s':line,'t':tok})
print('rows',len(rows))
inv=collections.defaultdict(list)
for i,r in enumerate(rows):
 for ng in set(zip(r['t'],r['t'][1:],r['t'][2:],r['t'][3:])):
  inv[ng].append(i)
candidates=collections.defaultdict(set)
for ng,inds in inv.items():
 if len(inds)>12 or len({rows[i]['f'] for i in inds})<2:continue
 for a,b in itertools.combinations(inds,2):
  if rows[a]['f']!=rows[b]['f']:
   candidates[a,b].add(ng)
print('candidate pairs',len(candidates))
word_docs=collections.defaultdict(set)
word_counts=collections.defaultdict(collections.Counter)
for r in rows:
 word_counts[r['f']].update(r['t'])
 for w in set(r['t']):word_docs[w].add(r['f'])
stop=set('the of and a to in for shall be is by with as or on that an this under not are at which from it such any may have those where has pursuant its their paragraph article regulation directive member states european union commission point referred'.split())
results=[]
for (a,b),ngs in candidates.items():
 x,y=rows[a],rows[b]
 if max(len(x['s']),len(y['s']))>600:continue
 if not all(re.match('[A-Z]',r['s']) and r['s'].endswith('.') for r in [x,y]):continue
 if any(re.match(r'Article|Directive|Regulation|Council |Commission (Recommendation|Regulation|Decision)|Judgment|OJ ',r['s']) for r in [x,y]):continue
 u,v=set(x['t'])-stop,set(y['t'])-stop
 shared=u&v
 if len(shared)<4:continue
 weight=lambda w:math.log(80/(1+len(word_docs[w])))+0.2
 j=sum(weight(w) for w in shared)/(sum(weight(w) for w in u|v))
 if j<0.06:continue
 rarity=sum(weight(w)*(1/(word_counts[x['f']][w])+1/word_counts[y['f']][w]) for w in shared if w.isalpha())
 nums=lambda r:re.findall(r'\b(?:\d+(?:[.,]\d+)*|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|sixty|ninety|annually|monthly|weekly|daily)\b',r['s'].lower())
 nx,ny=nums(x),nums(y)
 if x['s']==y['s']:continue
 score=rarity*(0.5+j)*(1+min(len(ngs),10)/10)
 results.append({'score':round(score,3),'j':round(j,3),'ng':len(ngs),'numdiff':nx!=ny,'rare':round(rarity,3),'a':{k:x[k] for k in ['f','n','s']},'b':{k:y[k] for k in ['f','n','s']}})
results.sort(key=lambda r:r['score']/(30+len(r['a']['s'])+len(r['b']['s'])),reverse=True)
Path('_work/loose_pairs.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
for k,r in enumerate(results):
 print(f"\nPAIR {k} score={r['score']} J={r['j']} numdiff={r['numdiff']}")
 for p in [r['a'],r['b']]:print(f"{p['f']}:{p['n']} {p['s']}")
