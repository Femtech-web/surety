from pathlib import Path
from collections import Counter,defaultdict
import json,re,math
stop=set('the a an of to for and in on by or be shall this that with is as are at it which from not no may should their its have has such those any all other under referred article regulation directive european union member states commission council parliament point paragraph accordance laid down set out within than each where can will without one more including only when into means after before following period year years month months day days person persons'.split())
def tok(s):
 return [w[:-3]+'y' if w.endswith('ies') else w[:-1] if w.endswith('s') and not w.endswith('ss') else w for w in re.findall(r'[a-z]+(?:-[a-z]+)*',s.lower())]
freq={p.name:Counter(tok(p.read_text())) for p in Path('.').glob('*.txt')};df=Counter(w for ws in freq.values() for w in ws)
known=json.loads(Path('_work/known_subjects.json').read_text())+['consumer cancellation receipts','SME burden review']
out=[]
for p in sorted(Path('.').glob('*.txt')):
 candidates=[]
 for n,s in enumerate(p.read_text().splitlines(),1):
  if len(s)<50 or len(s)>350 or not s[0].isupper():continue
  if re.search(r'\b(Article|Articles|paragraph|subparagraph|Annex|Regulation|Directive|paragraphs)\b',s):continue
  if s.startswith(('Having regard','Acting in','Whereas','For the Council','For the European','ELI:','European Parliament','Official Journal','THE ','COUNCIL ')):continue
  if any(k.lower() in s.lower() for k in known):continue
  ws=set(tok(s))-stop
  if len(ws)<5:continue
  score=sum((1/math.sqrt(freq[p.name][w]))*math.log(1+df[w]) for w in ws)/len(ws)**.8
  rar=[w for w in ws if freq[p.name][w]<3 and df[w]>1]
  if len(rar)<3:continue
  candidates.append((score,n,s,rar))
 for score,n,s,rar in sorted(candidates,reverse=True)[:5]:out.append(f'{p.name}:{n} score={score:.2f} {rar}\n{s}\n')
Path('_work/outliers.txt').write_text('\n'.join(out))
print('lines',len(out))
