"""Cross-check the TypeScript estimates against independent Python rational arithmetic."""
from fractions import Fraction
import json
import subprocess

cases = subprocess.check_output(["node", "--input-type=module", "-e", """
import {draw,project} from './src/sampling.ts';
const cases=[];
for(const method of ['Random','Systematic','Stratified','Monetary unit']){
  for(let k=1;k<=32;k++){
    const rows=Array.from({length:40},(_,i)=>({
      id:String(i),currency:'AUD',
      cents: (method!=='Monetary unit' && i%5===0?-1:1) *
        (i===6?5500533:1+(k*85735+i*4931)%200100)
    }));
    const s=await draw(rows,method,k+1,'fixed'+k);
    const tests=[...new Set(s.selected)].map((row,i)=>({row,audited:rows[+row].cents+(k+i*13)%65-32}));
    const r=project(rows,s,tests,575);
    cases.push({method,amounts:rows.map(r=>r.cents),chosen:s.selected.map(Number),
      tests,actual:[r.net,r.gross,r.over,r.under,r.observed,r.observedAbsolute].map(Number),limit:r.atLimit});
  }
}
console.log(JSON.stringify(cases));
"""],text=True)

def nearest(n):
    return (1 if n>=0 else -1)*int(abs(n)+Fraction(1,2))

for case in json.loads(cases):
    amounts = case['amounts']
    selected = case['chosen']
    values = {int(t['row']):t['audited'] for t in case['tests']}
    diffs = {k:amounts[k]-v for k,v in values.items()}
    projected = []
    for i in selected:
        if case['method']=='Monetary unit':
            weight = Fraction(sum(amounts),len(selected)*amounts[i])
        elif case['method']=='Stratified':
            same = {j for j,x in enumerate(amounts) if (abs(x)<100000)==(abs(amounts[i])<100000)}
            weight = Fraction(len(same),len(same.intersection(selected)))
        else:
            weight = Fraction(len(amounts),len(selected))
        projected.append(diffs[i]*weight)
    gross = sum(map(abs,projected))
    expected = [sum(projected),gross,sum(x for x in projected if x>0),
                -sum(x for x in projected if x<0),sum(diffs.values()),sum(map(abs,diffs.values()))]
    assert case['actual']==list(map(nearest,expected)),case
    assert case['limit']==(gross>=575),case
print('128 projections agree with Python Fraction across all four sample designs.')

# Evaluate each year independently of the backwards recurrence in the app.
dcf = subprocess.check_output(["node","--input-type=module","-e","""
import {presentValue} from './src/estimates.ts';
const cases=[];
for (let n=1;n<=50;n++){
  for (const bp of [0,1,775,9999,10000]){
    const flows=Array.from({length:n},(_,i)=>String((i%3===0?-1n:1n)*
       (i===11?10n**36n:BigInt(17*n+301*i+1))));
    cases.push([flows,bp,String(presentValue(flows,bp))]);
  }
}
console.log(JSON.stringify(cases));
"""],text=True)
for flows,bp,result in json.loads(dcf):
    rate=Fraction(10000+bp,10000)
    total=sum(int(v)/rate**year for year,v in enumerate(flows,1))
    assert int(result)==nearest(total),(flows,bp,result,total)
print('250 present values agree with Python Fraction for 1 to 50 years.')
