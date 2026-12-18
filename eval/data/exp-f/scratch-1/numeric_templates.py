from pathlib import Path
from collections import defaultdict
from itertools import combinations
import re,json
numbers=set('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion first second third fourth fifth sixth seventh eighth ninth tenth'.split())
g=defaultdict(list)
for p in Path('.').glob('*.txt'):
 for n,s in enumerate(p.read_text().splitlines(),1):
  if len(s)<65 or 'OJ ' in s:continue
  ts=re.findall(r'\w+',s.lower())
  if len(ts)<11:continue
  norm=tuple('#' if t.isdigit() or t in numbers else t for t in ts)
  if '#' not in norm:continue
  g[norm].append((p.name,n,s,ts))
out=[]
for norm,ls in g.items():
 for a,b in combinations(ls,2):
  if a[0]==b[0] or a[3]==b[3]:continue
  if any('this directive' in s[2].lower() or 'this regulation' in s[2].lower() for s in [a,b]):continue
  out.append([a[:3],b[:3]])
Path('_work/numeric_templates.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
for i,(a,b) in enumerate(out):
 print(f'[{i}]')
 for f,n,s in [a,b]:print(f'{f}:{n}: {s}')
print('pairs',len(out))
