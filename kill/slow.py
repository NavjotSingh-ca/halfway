"""A web server on this computer that sends files at a steady 12 MB per second, and can continue downloads."""
import http.server,os,sys,time
class H(http.server.BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def do_HEAD(s): s.do_GET(True)
    def do_GET(s,head=False):
        p=os.path.join(sys.argv[2],s.path.lstrip('/'))
        if not os.path.isfile(p): s.send_error(404); return
        b=open(p,'rb').read(); a=0; r=s.headers.get('Range')
        if r: a=int(r.split('=')[1].split('-')[0])
        if r and a>=len(b): s.send_response(416); s.send_header('Content-Range',f'bytes */{len(b)}'); s.send_header('Content-Length','0'); s.end_headers(); return
        s.send_response(206 if r else 200); s.send_header('Content-Length',str(len(b)-a)); s.send_header('Accept-Ranges','bytes'); s.send_header('Last-Modified','Mon, 01 Jan 2024 00:00:00 GMT')
        if r: s.send_header('Content-Range',f'bytes {a}-{len(b)-1}/{len(b)}')
        s.end_headers()
        if not head:
            try:
                for i in range(a,len(b),120000): s.wfile.write(b[i:i+120000]); time.sleep(.01)
            except OSError: pass
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()
