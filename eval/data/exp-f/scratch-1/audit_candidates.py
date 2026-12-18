from pathlib import Path
import json
items=[
('Register host', 'ai-act.txt:845', 'aml-regulation.txt:801'),
('Board membership', 'ecodesign.txt:50','eidas.txt:338'),
('Repair network secretariat','copyright-dsm.txt:108','machinery.txt:1309'),
('Data intermediation office seat','gdpr.txt:299','insurance-distribution.txt:356'),
('E-invoicing committee chair','ai-act.txt:1039','vat-directive.txt:1256'),
('Microbusiness facility funding','ai-act.txt:284','unfair-commercial-practices.txt:217'),
('Invoicing trust label validity','company-law.txt:1191','gdpr.txt:226'),
('Seller badge renewal','ai-act.txt:42','toy-safety.txt:1274'),
('Reporting window opening','cbam.txt:841','construction-products.txt:1093'),
('Onboarding attestation retention','data-act.txt:279','deforestation.txt:921'),
('Consumer cancellation receipt retention','accessibility-act.txt:416','services-directive.txt:871'),
('AI sandbox trial log retention','aml-regulation.txt:109','vat-implementing-regulation.txt:351'),
('SME burden review frequency','public-procurement.txt:1839','restructuring.txt:119'),
('Cybersecurity alert acknowledgement','accounting-directive.txt:347','taxonomy.txt:768'),
('Pre-contractual clarification deadline','mortgage-credit.txt:413','osh-framework.txt:66'),
('Voluntary data-sharing withdrawal notice','data-act.txt:1085','payment-services.txt:793'),
('Sustainability snapshot data points','gdpr.txt:768','temporary-agency-work.txt:116'),
('Accessibility self-assessment questions','ai-act.txt:1842','vat-directive.txt:2627'),
('Micro-supply invoice ceiling','csddd.txt:506','customs-code.txt:1428'),
('VAT cash-accounting passport turnover ceiling','machinery.txt:2296','vida-directive.txt:513'),
('Light-touch registration workforce ceiling','toy-safety.txt:1235','vat-directive.txt:2928'),
('Digital first-filing exemption age limit','aml-regulation.txt:685','vida-regulation.txt:102'),
('Repair voucher ceiling','aml-regulation.txt:1787','whistleblowing.txt:94'),
('Reminder notice charge ceiling','payment-services.txt:1375','product-safety.txt:570'),
('SME declaration non-filing fine ceiling','dsa.txt:202','professional-qualifications.txt:1705'),
('Micro-supplier late-payment interest','customs-code.txt:2066','nis2.txt:1186'),
('Complaint summary page limit','aml-regulation.txt:1701','ecommerce.txt:146'),
('First labelling error grace period','ai-act.txt:111','digital-markets-act.txt:1117'),
('Whistleblowing channel operator','batteries.txt:201','work-life-balance.txt:62'),
('Regional cyber clinic minimum','eidas.txt:601','radio-equipment.txt:667'),
]
all_lines={p.name:p.read_text().splitlines() for p in Path('.').glob('*.txt')}
out=[]
with Path('_work/contexts.txt').open('w') as f:
 for i,(name,a,b) in enumerate(items,1):
  f.write(f'[{i}] {name}\n'); evidence=[]
  for loc in [a,b]:
   fn,n=loc.split(':');n=int(n);ls=all_lines[fn]
   evidence.append({'location':loc,'quote':ls[n-1]})
   for pos in range(max(1,n-1),min(len(ls),n+1)+1):
    s=ls[pos-1]; f.write(f'{fn}:{pos}: {s if len(s)<450 or pos==n else s[:447]+"..."}\n')
  f.write('\n');out.append({'subject':name,'evidence':evidence})
Path('_work/candidates.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
print('documents',len(all_lines),'lines',sum(map(len,all_lines.values())),'candidates',len(out))
