import re,collections,math,json
from pathlib import Path
stop=set('the of and a to in for shall be is by with as or on that an this under not are at which from it such any may have those where has pursuant its their paragraph article regulation directive member states european union commission point referred same each after before than up only within less more no been also they them into should must accordance all when until first second third years year months month days day hours hour one two three four five six seven eight nine ten twelve thirty sixty ninety period per following without either any both applies apply required requirements other once every then'.split())
rows=[]
for p in sorted(Path('.').glob('*.txt')):
 ls=p.read_text().splitlines();wc=collections.Counter(re.findall('[a-z]+',p.read_text().lower()))
 for n,s in enumerate(ls,1):
  if len(s)<45 or len(s)>400 or not re.match('[A-Z]',s) or not s.endswith('.'):continue
  if re.match(r'Article|Directive|Regulation|Council |Commission (Recommendation|Regulation|Decision)|Judgment|OJ |[A-Z]+[0-9 ]',s):continue
  if not re.search(r'\b(shall|must|is|are|has|may|will|lies)\b',s):continue
  ts=set(re.findall('[a-z]+',s.lower()))-stop
  if len(ts)<4:continue
  rarity=sum(1/(wc[w]**0.7) for w in ts)/len(ts)
  prev=set(re.findall('[a-z]+',' '.join(ls[max(0,n-5):n-1]).lower()))-stop
  post=set(re.findall('[a-z]+',' '.join(ls[n:n+4]).lower()))-stop
  context=len(ts&(prev|post))/len(ts)
  score=rarity*(1-context/2)
  rows.append({'score':round(score,4),'rarity':round(rarity,4),'context':round(context,4),'f':p.name,'n':n,'s':s})
rows.sort(key=lambda r:r['score'],reverse=True)
Path('_work/outliers.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
with open('_work/outliers.txt','w') as f:
 for i,r in enumerate(rows):f.write(f"{i} score={r['score']} {r['f']}:{r['n']}: {r['s']}\n")
print('N',len(rows))
print(Path('_work/outliers.txt').read_text()[:100000])
