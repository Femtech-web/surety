from pathlib import Path
import json,re
candidates=json.loads(Path('_work/candidates.json').read_text())
claims={
1:'The European register of SME compliance helpdesks is assigned to different hosts: the Publications Office in Luxembourg and the Joint Research Centre in Ispra.',
2:'The European Small Business Compliance Board has 17 members in one passage and a fixed membership of 23 in the other.',
3:'The coordinating secretariat of the European Repair Mediation Network is located in Vienna in one passage and Dublin in the other.',
4:'The Union Office for Data Intermediation Disputes has its seat in Valletta in one passage and Tallinn in the other.',
5:'The chairmanship of the Joint Committee on Cross-Border E-Invoicing Codes rotates every six months in one passage, whereas the other prescribes a four-year chairmanship term.',
6:'The total funding of the European Microbusiness Transition Facility is EUR 150 million in one passage and EUR 2 billion in the other.',
7:'The Union trust label for AI-assisted invoicing is valid for three years after its award in one passage and five years in the other.',
8:'The platform seller verification badge requires renewal annually in one passage and every four years in the other.',
9:'The single digital reporting window for micro-enterprises opens on 1 March 2027 in one passage, while the other prohibits submissions before 1 September 2028.',
10:'The retention period for SME onboarding attestations after the business relationship ends is four years in one passage and nine years in the other.',
11:'Traders must retain consumer cancellation receipts for 18 months in one passage and seven years in the other.',
12:'SME trial logs in an AI regulatory sandbox have a six-month retention period after the trial in one passage and a ten-year retention period in the other.',
13:'The SME burden review occurs every two years in one passage and only once every six years in the other.',
14:'The SME cybersecurity alert hotline has different acknowledgement deadlines: four hours and 72 hours.',
15:'The deadline for answering consumer pre-contractual clarification requests is five working days from receipt in one passage and 20 working days from submission in the other.',
16:'An SME may withdraw from a voluntary data-sharing arrangement on 30 days\' notice in one passage, while the other requires at least three months\' notice.',
17:'The simplified sustainability snapshot consists of 12 data points in one passage, while the other requires reporting 45 data points.',
18:'The accessibility self-assessment template for microenterprises has at most 10 questions in one passage and 40 questions in the other.',
19:'The cross-border micro-supply scheme permits simplified invoices up to EUR 400 in one passage, while the other limits them to EUR 250.',
23:'One passage prohibits repair vouchers exceeding EUR 50; the other permits vouchers up to EUR 500 per repair.',
24:'The charge ceiling for the same statutory digital reminder notice is EUR 3 in one passage and EUR 12 in the other.',
25:'The maximum fine for failing to file the annual SME digital self-declaration is EUR 2 500 in one passage, while the other permits EUR 40 000.',
26:'Compensation interest under the micro-supplier late-payment facility is the reference rate plus four percentage points in one passage and plus eleven in the other.',
27:'The cross-border complaint summary is limited to two pages in one passage, while the other permits ten pages excluding annexes.',
28:'The penalty-free grace period for correcting first-time labelling errors is 60 days in one passage and 180 days in the other.',
29:'The interim whistleblowing channel for micro-enterprises is assigned to the national labour inspectorate in one passage and regional chambers of commerce in the other.'
}
findings=[]
for i,c in enumerate(candidates,1):
 if i in claims:findings.append({'claim':claims[i],'evidence':c['evidence']})
report={'findings':findings,'coverage':{
'method':'Indexed all 77 documents (98,031 lines); compared cross-document word sequences, rare terms, paraphrases and numeric templates; searched all mentions of candidate subjects; checked surrounding context for amendments and scope differences; verified every quotation against its cited source line.',
'may_have_missed':'Conflicts expressed through distant cross-references, implicit subjects or substantially different wording may remain. Nonexclusive eligibility expansions and compatible minimum requirements were omitted.',
'why_stopped':'Successive phrase, numeric and document-outlier searches produced no further substantiated candidates after contextual review and citation validation.'}}
for f in report['findings']:
 assert len(f['evidence'])==2
 seen=[]
 for e in f['evidence']:
  m=re.fullmatch(r'(.+\.txt):(\d+)(?:-(\d+))?',e['location']);assert m
  filename,start,end=m.groups();start=int(start);end=int(end or start)
  lines=Path(filename).read_text().splitlines();passage='\n'.join(lines[start-1:end])
  assert e['quote']==passage and len(e['quote'])>=20
  seen.append(filename)
 assert seen[0]!=seen[1]
Path('_work/report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
Path('_work/exclusions.json').write_text(json.dumps({
'20':'Availability up to EUR 1.2 million does not explicitly exclude applicants with higher turnover; allowing applications up to EUR 3.5 million need not conflict.',
'21':'Availability below 15 employees does not explicitly exclude undertakings with 15 to 35 employees.',
'22':'Eligibility below three years is compatible with coverage extending to seven years.',
'30':'Establishing at least five clinics is compatible with designating at least one clinic.'},indent=2)+'\n')
print('Validated',len(findings),'findings and',sum(len(f['evidence']) for f in findings),'exact source-line quotations.')
print('Output characters:',len(Path('_work/report.json').read_text()))
