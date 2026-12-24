#!/usr/bin/env python3
"""Kill a command halfway, run the very same command again, and check the result.

  python3 kill/run.py                 test everything in kill/commands.py
  python3 kill/run.py npm-install     test one command (or several)

For every command:
  1. Run it to the end three times: that must work, and gives the time it takes and when it writes files.
  2. Kill it at many moments (half of them spread over the whole run, half while it is writing files).
     After each kill, run the same command again, then check the result.
  3. If the result is wrong or the second try fails: run the cleanup, and check again.
  4. Kill it again and run the cleanup directly, without the second try.
Results go to data/<run>/<id>.json. RUN=second python3 kill/run.py makes another run next to the first.
"""
import json, os, shutil, signal, statistics, subprocess, sys, time
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
sys.path.insert(0,HERE)
S=os.environ.get('SHARED','/tmp/halfway-shared'); W=os.environ.get('WORK','/tmp/halfway-work')
RUN=os.environ.get('RUN','first'); KILLS=int(os.environ.get('KILLS',20)); TERMS=int(os.environ.get('TERMS',10)); DIRECT=int(os.environ.get('DIRECT',6))
ENV={**os.environ,'S':S,'K':HERE,'CI':'1','LC_ALL':'C.UTF-8','GIT_TERMINAL_PROMPT':'0','GIT_AUTHOR_NAME':'a','GIT_AUTHOR_EMAIL':'a@a','GIT_COMMITTER_NAME':'a','GIT_COMMITTER_EMAIL':'a@a',
     'GIT_CONFIG_COUNT':'2','GIT_CONFIG_KEY_0':'gc.auto','GIT_CONFIG_VALUE_0':'0','GIT_CONFIG_KEY_1':'maintenance.auto','GIT_CONFIG_VALUE_1':'false',   # no cleaning up in the background while a result is checked
     'PATH':S+'/bin:'+os.environ['PATH']}

def start(cmd,d): return subprocess.Popen(['bash','-c',cmd],cwd=d,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,start_new_session=True,env=ENV)
def sh(cmd,d,limit=240):
    """Run to the end. Gives (exit code, output, seconds)."""
    log=open(W+f'/{os.getpid()}.log','w+b'); t=time.time()
    p=subprocess.Popen(['bash','-c',cmd],cwd=d,stdin=subprocess.DEVNULL,stdout=log,stderr=subprocess.STDOUT,start_new_session=True,env=ENV)
    try: c=p.wait(limit)
    except subprocess.TimeoutExpired: os.killpg(p.pid,signal.SIGKILL); p.wait(); c='hangs'
    took=time.time()-t; log.seek(0); o=log.read().decode(errors='replace'); log.close(); return c,o,took
def kill(cmd,d,at,sig):
    """Start it and kill the whole group after `at` seconds. False if it was done by then."""
    p=subprocess.Popen(['bash','-c',cmd],cwd=d,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True,env=ENV)
    try: p.wait(at); return False
    except subprocess.TimeoutExpired: pass
    try: os.killpg(p.pid,sig)
    except ProcessLookupError: return False
    try: p.wait(5)
    except subprocess.TimeoutExpired: pass
    try: os.killpg(p.pid,signal.SIGKILL)       # like most tools: ask first, then force
    except ProcessLookupError: pass
    p.wait(); time.sleep(0.02); return True
def fresh(t):
    d=f'{W}/{t["id"]}'
    for _ in range(20):                          # something the command left running may still be writing
        if subprocess.run(['rm','-rf',d],stderr=subprocess.DEVNULL).returncode==0 and not os.path.exists(d): break
        time.sleep(.3)
    os.makedirs(d)
    c,o,_=sh(t['setup'],d) if t['setup'] else (0,'',0)
    if c: raise SystemExit(f'{t["id"]}: setup fails: {o[-600:]}')
    return d
def window(d,t0,took):
    """When the first and the last file changed, in seconds after the start."""
    lo,hi=None,None
    for r,ds,fs in os.walk(d):
        for n in fs+ds:
            try: c=os.lstat(os.path.join(r,n)).st_ctime-t0
            except OSError: continue
            if c>0.001: lo=c if lo is None or c<lo else lo; hi=c if hi is None or c>hi else hi
    return (max(0,lo-0.005),min(took,hi+0.005)) if lo is not None else (0,took)
def tail(o,n=400): return o.strip().replace(W+'/','').replace(S+'/','')[-n:]

def test(t):
    if t['once']:
        c,o,_=sh(t['once'],S,900)
        if c: raise SystemExit(f'{t["id"]}: preparing fails: {o[-900:]}')
    cmd,check=t['cmd'],t['check']; times=[]; again=None
    for i in range(3):
        d=fresh(t); t0=time.time(); c,o,s=sh(cmd,d); times.append(s)
        if c: raise SystemExit(f'{t["id"]}: does not work without a kill: {o[-900:]}')
        win=window(d,t0,s)
        c,o,_=sh(check,d)
        if c: raise SystemExit(f'{t["id"]}: the check fails without a kill: {o[-900:]}')
    c,o,_=sh(cmd,d); g,go,_=sh(check,d); again={'code':c,'right':g==0,'says':tail(o,200) if c or g else ''}
    took=statistics.median(times)
    out=[]
    def moments(n):
        i=0
        while True:                                  # whole run, then while writing, in turns
            f=((i//2)*0.6180339887+0.31)%1
            yield took*f if i%2==0 else win[0]+(win[1]-win[0])*f
            i+=1
    def batch(sig,n,direct=False):
        got=0
        for k,at in enumerate(moments(n)):
            if got>=n or k>=n*3: break
            d=fresh(t)
            if not kill(cmd,d,at,sig): continue
            got+=1; r={'at':round(at,3),'signal':sig.name[3:]}
            if direct:
                c,o,_=sh(t['fix'],d); g,go,_=sh(check,d); r.update(cleanup_directly=c==0 and g==0)
                if not r['cleanup_directly']: r['cleanup_says']=tail(o+'\n'+go)
                out.append(r); continue
            g,_,_=sh(check,d) if not t['id'] in ('zip-create','tar-create') else (1,'',0); r['finished_anyway']=g in (0,3)
            c,o,_=sh(cmd,d); g,go,_=sh(check,d)
            r.update(code=c,right=g in (0,3),result=('fine' if g==0 else 'leftovers' if g==3 else 'silent') if c==0 else 'refuses' if g in (0,3) else 'fails')
            if r['result']!='fine':
                r['says']=tail(o); r['wrong']=tail(go,300)
                if t['fix']:
                    c,o,_=sh(t['fix'],d); g,go,_=sh(check,d); r['cleanup']=c==0 and g==0
                    if not r['cleanup']: r['cleanup_says']=tail(o+'\n'+go)
            out.append(r)
    if t['sig']: batch(signal.Signals[t['sig']],KILLS+TERMS)                # this entry is about one kind of stop, such as Ctrl-C
    else: batch(signal.SIGKILL,KILLS); batch(signal.SIGTERM,TERMS)
    if t['fix']: batch(signal.Signals[t['sig'] or 'SIGKILL'],DIRECT,True)
    v=sh(t['version'],S)[1].strip().splitlines()
    res=dict(id=t['id'],version=v[0].strip() if v else '',seconds=round(took,2),writes=[round(x,2) for x in win],again=again,cleanup=t['fix'],kills=out)
    os.makedirs(f'{ROOT}/data/{RUN}',exist_ok=True); json.dump(res,open(f'{ROOT}/data/{RUN}/{t["id"]}.json','w'),indent=1,ensure_ascii=False)
    subprocess.run(['rm','-rf',f'{W}/{t["id"]}'])
    a=[r for r in out if 'result' in r]; n=lambda x:sum(r['result']==x for r in a)
    dc=[r['cleanup'] for r in a if 'cleanup' in r]; dd=[r['cleanup_directly'] for r in out if 'cleanup_directly' in r]
    print(f"{t['id']:30}{took:6.2f}s killed {len(a):3} fine {n('fine'):3} SILENT {n('silent'):3} fails {n('fails'):3} refuses {n('refuses'):2} left {n('leftovers'):2} | cleanup {sum(dc)}/{len(dc)} direct {sum(dd)}/{len(dd)} | again {again['code']} {again['right']}",flush=True)

if __name__=='__main__':
    from commands import T
    os.makedirs(S+'/bin',exist_ok=True); os.makedirs(W,exist_ok=True)
    want=sys.argv[1:]; bad=0
    for t in T:
        if want and t['id'] not in want: continue
        if not want and os.path.exists(f'{ROOT}/data/{RUN}/{t["id"]}.json') and not os.environ.get('REDO'): continue
        if os.environ.get('PART') and T.index(t)%int(os.environ['PART'].split('/')[1])!=int(os.environ['PART'].split('/')[0]): continue
        try: test(t)
        except SystemExit as e: print('!!',e,flush=True); bad=1
        except Exception as e: print('!!',t['id'],repr(e),flush=True); bad=1
    sys.exit(bad)
