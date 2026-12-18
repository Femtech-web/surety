import json,re
from pathlib import Path
specs=[
('The platform seller verification badge must be renewed annually in one document and every four years in the other.', 'ai-act.txt',42,'toy-safety.txt',1274),
('The SME cybersecurity alert hotline has an acknowledgement deadline of four hours in one document and 72 hours in the other.', 'accounting-directive.txt',347,'taxonomy.txt',768),
('The Union trust label for AI-assisted invoicing is valid for three years in one document and five years in the other.', 'company-law.txt',1191,'gdpr.txt',226),
('The simplified sustainability snapshot contains 12 data points in one document and requires reporting on 45 in the other.', 'gdpr.txt',768,'temporary-agency-work.txt',116),
('Logs of SME trials in an AI regulatory sandbox must be retained for six months in one document and ten years in the other.', 'aml-regulation.txt',109,'vat-implementing-regulation.txt',351),
('The annual-turnover eligibility ceiling for the VAT cash-accounting passport is EUR 1 200 000 in one document and EUR 3 500 000 in the other.', 'machinery.txt',2296,'vida-directive.txt',513),
('Responsibility for operating the interim whistleblowing channel for micro-enterprises is assigned to the national labour inspectorate in one document and regional chambers of commerce in the other.', 'batteries.txt',201,'work-life-balance.txt',62),
('The total funding of the European Microbusiness Transition Facility is EUR 150 million in one document and EUR 2 billion in the other.', 'ai-act.txt',284,'unfair-commercial-practices.txt',217),
('The coordinating secretariat of the European Repair Mediation Network is located in Vienna in one document and Dublin in the other.', 'copyright-dsm.txt',108,'machinery.txt',1309),
('The seat of the Union Office for Data Intermediation Disputes is Valletta in one document and Tallinn in the other.', 'gdpr.txt',299,'insurance-distribution.txt',356),
('The maximum length of the cross-border complaint summary is two pages in one document and ten pages excluding annexes in the other.', 'aml-regulation.txt',1701,'ecommerce.txt',146),
('Compensation interest under the micro-supplier late-payment facility is the reference rate plus four percentage points in one document and plus eleven in the other.', 'customs-code.txt',2066,'nis2.txt',1186),
('The digital first-filing exemption has a start-up age limit of less than three years in one document and seven years in the other.', 'aml-regulation.txt',685,'vida-regulation.txt',102),
('The chair of the Joint Committee on Cross-Border E-Invoicing Codes rotates every six months in one document and is elected for a four-year term in the other.', 'ai-act.txt',1039,'vat-directive.txt',1256),
('The accessibility self-assessment template for microenterprises has no more than 10 questions in one document and 40 questions in the other.', 'ai-act.txt',1842,'vat-directive.txt',2627),
('Eligibility for the light-touch registration regime is limited to fewer than 15 persons in one document and extends to 35 employees in the other.', 'toy-safety.txt',1235,'vat-directive.txt',2928),
('The maximum fine for failing to file the annual SME digital self-declaration is EUR 2 500 in one document but can reach EUR 40 000 in the other.', 'dsa.txt',202,'professional-qualifications.txt',1705),
('The charge per statutory digital reminder notice is capped at EUR 3 in one document and EUR 12 in the other.', 'payment-services.txt',1375,'product-safety.txt',570),
('An SME can withdraw from a voluntary data-sharing arrangement on 30 days\' notice in one document, while the other requires at least three months\' notice.', 'data-act.txt',1085,'payment-services.txt',793),
('The penalty-free grace period for correcting first-time labelling errors is 60 days in one document and 180 days in the other.', 'ai-act.txt',111,'digital-markets-act.txt',1117),
('The single digital reporting window for micro-enterprises opens on 1 March 2027 in one document, while the other prohibits submissions before 1 September 2028.', 'cbam.txt',841,'construction-products.txt',1093),
('Simplified invoices under the cross-border micro-supply scheme are permitted up to EUR 400 in one document but limited to EUR 250 in the other.', 'csddd.txt',506,'customs-code.txt',1428),
('SME onboarding attestations must be retained for four years after the business relationship ends in one document and nine years in the other.', 'data-act.txt',279,'deforestation.txt',921),
('Hosting the European register of SME compliance helpdesks is assigned to the Publications Office in Luxembourg in one document and the Joint Research Centre in Ispra in the other.', 'ai-act.txt',845,'aml-regulation.txt',801),
('The SME burden review takes place every two years in one document and every six years in the other.', 'public-procurement.txt',1839,'restructuring.txt',119),
('The European Small Business Compliance Board has 17 members in one document and 23 members in the other.', 'ecodesign.txt',50,'eidas.txt',338),
('Traders must reply to consumer pre-contractual clarification requests within five working days in one document and 20 working days in the other.', 'mortgage-credit.txt',413,'osh-framework.txt',66),
('Consumer cancellation receipts must be stored for 18 months in one document and seven years in the other.', 'accessibility-act.txt',416,'services-directive.txt',871),
('Repair vouchers are permitted up to EUR 500 per repair in one document but capped at EUR 50 in the other.', 'whistleblowing.txt',94,'aml-regulation.txt',1787),
]
findings=[]
for claim,f,n,g,m in specs:
 findings.append({'claim':claim,'evidence':[{'location':f'{p}:{line}','quote':Path(p).read_text().splitlines()[line-1]} for p,line in [(f,n),(g,m)]]})
Path('_work/findings_draft.json').write_text(json.dumps(findings,ensure_ascii=False,indent=2))
with open('_work/context.txt','w') as out:
 for i,f in enumerate(findings):
  out.write(f'\nFINDING {i+1}: {f["claim"]}\n')
  for ev in f['evidence']:
   p,n=ev['location'].split(':');n=int(n);ls=Path(p).read_text().splitlines()
   hs=[(j+1,s) for j,s in enumerate(ls[:n-1]) if re.match(r'Article \d|CHAPTER|ANNEX',s)]
   out.write(f'\n{p}:{n} NEAREST HEADING: {hs[-1] if hs else "recitals"}\n')
   for j in range(max(0,n-3),min(len(ls),n+2)):
    out.write(f'{j+1} {ls[j]}\n')
print('Draft findings',len(findings))
print('Context chars',Path('_work/context.txt').stat().st_size)
