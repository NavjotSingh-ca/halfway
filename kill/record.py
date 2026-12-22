"""Does every file that Python packages say they installed exist, with the right content? And does every wanted package import?"""
import sys,csv,base64,hashlib,pathlib,importlib
site=pathlib.Path(sys.argv[1]); bad=0; n=0; left=[x.name for x in site.glob('~*')]
for di in site.glob('*.dist-info'):
    if di.name[0]=='~': continue          # pip moved the old version aside, nothing uses it
    rec=di/'RECORD'
    if not rec.exists() or not (di/'METADATA').exists(): print('no RECORD or METADATA in',di.name); bad+=1; continue
    for row in csv.reader(rec.open()):
        p=site/row[0]; n+=1
        if row[1] and '__pycache__' not in row[0]:
            if not p.exists(): print('missing',row[0]); bad+=1
            elif row[1].split('=')[1]!=base64.urlsafe_b64encode(hashlib.sha256(p.read_bytes()).digest()).decode().rstrip('='): print('damaged',row[0]); bad+=1
sys.path.insert(0,str(site))
for m in sys.argv[2:]:
    try: importlib.import_module(m)
    except Exception as e: print('import',m,repr(e)[:150]); bad+=1
print(bad,'problems',*(['left behind:']+left if left else [])); sys.exit(1 if bad or not n else 3 if left else 0)
