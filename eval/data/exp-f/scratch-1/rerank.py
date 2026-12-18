from pathlib import Path
from collections import Counter
import json,re,math
stop=set('the a an of to for and in on by or be shall this that with is as are at it which from not no may should their its have has such those any all other under referred article regulation directive european union member states commission council parliament point paragraph accordance laid down set out within than each where can will without one more including only when into means'.split())
def tok(s):
 return [w[:-3]+'y' if w.endswith('ies') else w[:-1] if w.endswith('s') and not w.endswith('ss') else w for w in re.findall('[a-z]+',s.lower())]
freq={p.name:Counter(tok(p.read_text())) for p in Path('.').glob('*.txt')}
out=[]
for i,x in enumerate(json.loads(Path('_work/pairs.json').read_text())):
 sa=x['a'][2];sb=x['b'][2]
 if max(len(sa),len(sb))>450:continue
 if any(re.match(r'^[‘’\d(]|^(Article|Directive|Regulation|Council|Commission Decision|OJ |The power to)',s) for s in [sa,sb]):continue
 if any('this Regulation' in s or 'this Directive' in s for s in [sa,sb]):continue
 if not sa[0].isupper() or not sb[0].isupper():continue
 if not (re.search(r'\b(shall|may|must|is|are|will|not)\b',sa) and re.search(r'\b(shall|may|must|is|are|will|not)\b',sb)):continue
 ta=set(tok(sa))-stop;tb=set(tok(sb))-stop
 ws=ta&tb
 value=sum(1/math.sqrt(freq[x['a'][0]][w]*freq[x['b'][0]][w]) for w in ws)
 x['newrank']=round(value/(min(len(ta),len(tb))**.3),3);x['orig']=i
 x['rare']=[w for w in ws if freq[x['a'][0]][w]<3 and freq[x['b'][0]][w]<3]
 out.append(x)
out.sort(key=lambda x:x['newrank'],reverse=True)
Path('_work/reranked.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
with Path('_work/reranked.txt').open('w') as f:
 for i,x in enumerate(out):
  f.write(f'[{i}] {x["newrank"]} rare={x["rare"]}\n')
  for side in ['a','b']:f.write(f'{x[side][0]}:{x[side][1]}: {x[side][2]}\n')
print('pairs',len(out))
