from math import comb
import json,subprocess
cases=[[n,d,c] for n in (1,2,5,10,20,50,100,250,1000) for d in range(1,min(n,20)+1) for c in (50,90,95,99)]
sizes=json.loads(subprocess.check_output(['node','--input-type=module','-e',
    'import {discoverySize} from "./src/sampling.ts"; console.log(JSON.stringify(JSON.parse(process.argv[1]).map(c=>discoverySize(...c))))',json.dumps(cases)]))
for (n,d,c),s in zip(cases,sizes,strict=True):
    bound=(100-c)*comb(n,d)
    assert 100*comb(n-s,d)<=bound<100*comb(n-s+1,d)
print(len(cases),'exact finite population confidence checks passed')
