#!/usr/bin/env python3
"""Turns the results in data/ into data/commands.json, data/commands.csv, the website in docs/, llms.txt and the numbers in README.md."""
import csv,glob,html,json,os,re,shutil,sys
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(R); os.environ['ALL']='1'; sys.path.insert(0,'kill')
from commands import T; from words import W
REPO='https://github.com/NavjotSingh-ca/halfway'; SITE='https://navjotsingh-ca.github.io/halfway/'
RUNS=[r for r in ('first','second','third','fourth') if os.path.isdir('data/'+r)]   # our computer, GitHub's computers, a review that did many of them again, and a last check with safer cleanups
def load(r,i):
    if not os.path.exists(f'data/{r}/{i}.json'): return None
    d=json.load(open(f'data/{r}/{i}.json'))
    for x in d['kills']:
        # The kill came when the work was already done: an error like "already exists", or doing it twice, says nothing about being cut off.
        if x.get('finished_anyway') and (x['result']=='refuses' or x['result']=='silent' and not d['again']['right']): x['result']='late'
    return d
V={'broken':'the second try can say it worked while the result is wrong','stuck':'the second try can fail until you clean up','leftovers':'the second try repairs it, but extra files can stay behind or it ends with an error','safe':'safe to run again'}
NOT={'silent':'broken','fails':'stuck'}
out=[]
for t in T:
    runs=[(r,load(r,t['id'])) for r in RUNS]; runs=[(r,d) for r,d in runs if d]
    if not runs: continue
    k=[x for _,d in runs for x in d['kills'] if x.get('result','late')!='late']; n=lambda *a:sum(x['result'] in a for x in k)
    tested=dict(kills=len(k),fine=n('fine'),silent=n('silent'),fails=n('fails'),leftovers=n('leftovers','refuses'))
    v='broken' if tested['silent'] else 'stuck' if tested['fails'] else 'leftovers' if tested['leftovers'] else 'safe'
    own=[d for _,d in runs if d.get('cleanup')==t['fix']] or [d for _,d in runs if 'cleanup' not in d]   # only the kills after which today's cleanup was tried
    tried=[x[c] for d in own for x in d['kills'] for c in ('cleanup','cleanup_directly') if c in x]
    w=W[t['id']]; last=runs[-1][1]
    says=next((x['says'] for x in k if x['result']=='silent' and x.get('says')),next((x['says'] for x in k if x['result']=='fails' and x.get('says')),''))
    out.append(dict(id=t['id'],tool=t['tool'],title=t['title'],group=t['group'],version=' and '.join(dict.fromkeys((re.search(r'\d+(\.\d+)+',d['version']) or [d['version']])[0] for _,d in runs)),verdict=v,verdict_text=V[v],tested=tested,
        by_run={r:{**{q:sum(x.get('result')==q for x in d['kills']) for q in ('fine','silent','fails','refuses','leftovers')}} for r,d in runs},
        not_repeatable=any(d['again']['code']==0 and not d['again']['right'] for _,d in runs),
        why=w['why'],cleanup=w['cleanup'] if v!='safe' else 'Not needed. Run it again.',cleanup_worked=[sum(tried),len(tried)] if tried else None,warning=w['warning'] if v!='safe' else '',better=w['better'],it_said=says[-300:],match=w['match'],quoted=w['quoted'],like=w['like'],ok=w['ok'],far=w['far'],starts_clean=w['starts_clean'],order=list(W).index(t['id']),
        test=dict(command=t['cmd'],check=t['check'],cleanup=t['fix']),
        moments=[[round(x['at']/max(d['seconds'],.001),3),{'fine':0,'leftovers':1,'fails':2,'refuses':1,'silent':3}[x['result']]] for _,d in runs for x in d['kills'] if x.get('result','late')!='late']))
order={'broken':0,'stuck':1,'leftovers':2,'safe':3}
count={v:sum(c['verdict']==v for c in out) for v in V}
both=[c for c in out if {'first','second'}<=set(c['by_run'])]; third=[c for c in both if 'third' in c['by_run']]
def ver(c,*r): b={k:sum(c['by_run'][q][k] for q in r) for k in ('silent','fails','leftovers','refuses')}; return 'broken' if b['silent'] else 'stuck' if b['fails'] else 'leftovers' if b['leftovers'] or b['refuses'] else 'safe'
same=sum(ver(c,'first')==ver(c,'second') for c in both); before=lambda c:ver(c,*[r for r in c['by_run'] if r in ('first','second')]); again=sum(ver(c,'third')==before(c) for c in third)
once=sum(len({r=='second' for r in c['by_run']})==1 for c in out); kills=sum(c['tested']['kills'] for c in out); cl=[c['cleanup_worked'] for c in out if c['cleanup_worked']]
meta=dict(name='Halfway',about='What commands leave behind when they are killed halfway, and whether running them again repairs it.',website=SITE,repository=REPO,license='CC0-1.0 (data), MIT (code)',measured_on='2026-12-23',commands=len(out),kills=kills,**count,tested_twice=len(both),same_verdict_twice=same,tested_in_review=len(third),once=once,same_verdict_in_review=again,cleanup_worked=[sum(a for a,_ in cl),sum(b for _,b in cl)])
json.dump(dict(meta=meta,commands=out),open('data/commands.json','w'),indent=1,ensure_ascii=False); open('data/commands.json','a').write('\n')
with open('data/commands.csv','w',newline='') as f:
    c=csv.writer(f,lineterminator='\n'); c.writerow('id command version verdict kills fine silent fails leftovers cleanup warning'.split())
    for x in out: t=x['tested']; c.writerow([x['id'],x['title'],x['version'],x['verdict'],t['kills'],t['fine'],t['silent'],t['fails'],t['leftovers'],'' if x['verdict']=='safe' else x['cleanup'],'' if x['verdict']=='safe' else x['warning']])

e=html.escape; say=lambda n:f'{n:,}'
def strip(c,big=False):
    m=''.join(f'<i class=m{q} style="left:{min(99.3,p*100):.1f}%"></i>' for p,q in sorted(c['moments'],key=lambda x:x[1]))
    t=c['tested']; return f'<div class=run role=img aria-label="Killed {t["kills"]} times: {t["fine"]} fine, {t["leftovers"]} right but not clean, {t["fails"]} times the second try failed, {t["silent"]} times it said it worked but was wrong">{m}</div>'
def row(c):
    t=c['tested']; h=''
    n={'broken':t['silent'],'stuck':t['fails'],'leftovers':t['leftovers'],'safe':t['fine']}[c['verdict']]
    what={'broken':'wrong, but says it worked','stuck':'second try failed','leftovers':'right, but not clean','safe':'right'}[c['verdict']]
    if c['why']: h+=f'<p>{e(c["why"])}</p>'
    if c['it_said'] and c['verdict']=='broken': h+=f'<p>What the second try said while the result was wrong:</p><pre><code>{e(c["it_said"].strip())}</code></pre>'
    if c['verdict']!='safe':
        if c['warning']: h+=f'<p class=care>{e(c["warning"])}</p>'
        h+=f'<p><b>Clean up</b>{", worked "+str(c["cleanup_worked"][0])+" of "+str(c["cleanup_worked"][1])+" times" if c["cleanup_worked"] else ""}</p><pre><code>{e(c["cleanup"])}</code></pre>'
    if c['not_repeatable'] and c['verdict']!='broken': h+='<p>If the first try did finish, running it again changes the result a second time.</p>'
    if c['better']: h+=f'<p><b>Better next time</b></p><pre><code>{e(c["better"])}</code></pre>'
    h+=f'<p class=soft>Tested with {e(c["tool"])} {e(c["version"])}. <a href="{REPO}/blob/main/data/{list(c["by_run"])[-1]}/{c["id"]}.json">Every kill</a></p>'
    return f'<details id="{c["id"]}" class=v-{c["verdict"]}><summary><code>{e(c["title"])}</code>{strip(c)}<span class=score><b>{n} of {t["kills"]}</b> {what}</span></summary><div class=more>{h}</div></details>'
H={'broken':('Says it worked, but it is wrong','The dangerous ones. The second try ends without an error, and something is missing, damaged or there twice.'),
 'stuck':('Fails until you clean up','Annoying, but honest: the second try stops with an error.'),
 'leftovers':('Right, but not clean','The result is complete. Extra files stay behind, or the second try ends with an error anyway.'),
 'safe':('Safe to run again','Right after every kill we tried.')}
secs=''
for v,(h,p) in H.items():
    l=sorted([c for c in out if c['verdict']==v],key=lambda c:-(c['tested']['silent'] or c['tested']['fails'] or c['tested']['leftovers'])/c['tested']['kills'])
    if l: secs+=f'<section id="{v}"><h2>{h}</h2><p>{p}</p>'+''.join(map(row,l))+'</section>'
page=open('site/page.html').read()
star=next((c for c in out if c['id']=='npm-install'),out[0])
for a,b in dict(SECTIONS=secs,REPO=REPO,SITE=SITE,STAR=strip(star),COMMANDS=str(len(out)),KILLS=say(kills),BROKEN=str(count['broken']),STUCK=str(count['stuck']),SAMELINE=f'{same} of {len(both)} commands got the same verdict on two different computers.' if both else '').items(): page=page.replace('{{'+a+'}}',b)
shutil.rmtree('docs',ignore_errors=True); os.makedirs('docs')
open('docs/index.html','w').write(page); open('docs/.nojekyll','w').close()
for f in ('style.css','look.js','text.woff2','code.woff2','icon.svg','share.png'): shutil.copy('site/'+f,'docs/')
shutil.copy('bin/know.js','docs/'); shutil.copy('data/commands.json','docs/')
txt=f"# Halfway\n\n> {meta['about']} {len(out)} commands, killed {say(kills)} times.\n\nData: {SITE}commands.json\nMCP server: npx -y github:NavjotSingh-ca/halfway mcp\n\n"
for v,(h,_) in H.items(): txt+=f'## {h}\n\n'+'\n'.join(f'- {c["title"]}'+('' if v=='safe' else (f'\n  Careful: {c["warning"]}' if c['warning'] else '')+'\n\n'+'\n'.join('      '+l for l in c['cleanup'].split('\n'))+'\n') for c in out if c['verdict']==v)+'\n\n'
open('docs/llms.txt','w').write(txt.strip()+'\n')
if os.path.exists('README.md'):
    s=open('README.md').read()
    worst=sorted([c for c in out if c['verdict']=='broken'],key=lambda c:-c['tested']['silent']/c['tested']['kills'])
    tab='\n| Command | Second try says it worked, but the result is wrong |\n| --- | --- |\n'+'\n'.join(f'| `{c["title"].replace("|",chr(92)+"|")}` | {c["tested"]["silent"]} of {c["tested"]["kills"]} kills |' for c in worst)+'\n'
    for k,v in dict(commands=len(out),kills=say(kills),broken=count['broken'],stuck=count['stuck'],leftovers=count['leftovers'],safe=count['safe'],both=len(both),same=same,review=len(third),once=once,again=again,cleanups=f"{say(meta['cleanup_worked'][0])} of {say(meta['cleanup_worked'][1])}",table=tab).items(): s=re.sub(rf'(<!--{k}-->).*?(<!--/-->)',lambda m:m[1]+str(v)+m[2],s,flags=re.S)
    open('README.md','w').write(s)
print(meta)
for c in out:
    if c['cleanup_worked'] and c['cleanup_worked'][0]<c['cleanup_worked'][1]: print('cleanup not always right:',c['id'],c['cleanup_worked'])
    if c in both and ver(c,'first')!=ver(c,'second') or c in third and ver(c,'third')!=before(c): print('other verdict:',c['id'],c['by_run'])
