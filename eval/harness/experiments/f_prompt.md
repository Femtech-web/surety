The files in your working directory are a document collection: EU legal acts in English, one act per .txt file (about 13 MB in total).

QUESTION:
Find every pair of passages, in two different documents, that make incompatible statements about the same specific subject (the same named register, body, scheme, deadline, threshold or amount). Differences the texts themselves explain (a different scope, an amendment, a different regime) are not contradictions.

HOW TO WORK:
- Use any shell tools, write and run scripts (Python 3 is available), and take as long as you need. There is no limit on time, tool calls or the number of findings.
- Work only from these files. Do not use outside knowledge of the real law: judge only what the texts say. There is no network, and other paths on this machine are not readable.
- Do not modify the documents. Put any scratch files under ./_work/.

Report only what is in the collection. Precision matters as much as recall: report nothing you cannot cite verbatim.

EVIDENCE:
Each finding cites exactly two passages, in two different documents. Each evidence item is {"location": "file.txt:line" or "file.txt:start-end", with 1-based line numbers in that file, "quote": verbatim text from those lines, at least 20 characters}. Quotes are checked by a machine against the files; a quote that is not verbatim counts as a failed citation.

WHEN YOU STOP:
In "coverage", say how you searched, what you might have missed and why, and why you decided to stop.

Your final message must be only the JSON object:
{"findings": [{"claim": "how the two passages conflict", "evidence": [{"location": "...", "quote": "..."}, {"location": "...", "quote": "..."}]}],
 "coverage": {"method": "...", "may_have_missed": "...", "why_stopped": "..."}}
