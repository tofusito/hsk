"""Records a short round on a phone, with its sound: video.py <out.mp4> <url>"""
import sys, base64, subprocess, tempfile, os
from playwright.sync_api import sync_playwright
out,U=sys.argv[1:]; T=tempfile.mkdtemp(); fr=[]; snd=[]
HOOK="""const P=HTMLMediaElement.prototype,p=P.play,q=P.pause;P.play=function(){const u=this.src,t=Date.now();const r=p.call(this);if(this.dataset.n)window.__end(+this.dataset.n,t);const n=(window.__n=(window.__n||0)+1);this.dataset.n=n;fetch(u).then(x=>x.arrayBuffer()).then(b=>{let s='';for(const c of new Uint8Array(b))s+=String.fromCharCode(c);window.__snd(n,t,btoa(s))});return r};P.pause=function(){if(!this.paused&&this.dataset.n)window.__end(+this.dataset.n,Date.now());return q.call(this)}"""
ends={}
with sync_playwright() as p:
    b=p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required","--force-device-scale-factor=2"])
    c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,has_touch=True,bypass_csp=True); g=c.new_page()
    g.expose_function("__snd",lambda n,t,d: snd.append((n,t,d))); g.expose_function("__end",lambda n,t: ends.setdefault(n,t)); g.add_init_script(HOOK)
    ex="kafei/scene nihao/hear x_feiji/build huoguo/melody d2/x31 genwodu/speak".split()
    g.goto("about:blank"); s=c.new_cdp_session(g)
    def frame(e): fr.append((e["metadata"]["timestamp"]*1000,e["data"])); s.send("Page.screencastFrameAck",{"sessionId":e["sessionId"]})
    s.on("Page.screencastFrame",frame)
    g.goto(U+"/#"+",".join("101:"+x for x in ex)); g.locator(".panel h1").wait_for()
    s.send("Page.startScreencast",{"format":"jpeg","quality":88,"maxWidth":780,"maxHeight":1688})
    w=g.wait_for_timeout; go=lambda: (w(2300),g.get_by_role("button",name="Seguir").click())
    w(2300); g.get_by_role("button",name="café").click(); go()
    w(2600); g.get_by_role("button",name="Lento").first.click(); w(2300); g.locator(".opt",has_text="de tú").click(); go()
    w(1500)
    for h in ("你们","看","飞机"): g.locator("[aria-label=Fichas] button").filter(has=g.locator(".han",has_text=h).and_(g.get_by_text(h,exact=True))).click(); w(1000)
    g.get_by_role("button",name="Comprobar").click(); w(1200); go()
    w(2300); o=g.locator(".opt"); i=next(k for k in range(o.count()) if "bajo, alto" not in o.nth(k).inner_html()); o.nth(i).click(); go()
    w(4300); g.locator(".opt",has_text="De usted").click(); go()
    w(1200); g.get_by_role("button",name="Escuchar").click(); w(2300); g.get_by_role("button",name="Suena bien").click()
    w(1800); o=g.locator(".opt"); [o.nth(k).click() for k in range(o.count()) if "bajo, alto" in o.nth(k).inner_html()]; go(); w(2200)
    s.send("Page.stopScreencast"); w(200); b.close()
t0=fr[0][0]; end=fr[-1][0]+1200
with open(T+"/v.txt","w") as f:
    for i,(t,d) in enumerate(fr):
        open(f"{T}/{i}.jpg","wb").write(base64.b64decode(d)); n=fr[i+1][0] if i+1<len(fr) else end
        f.write(f"file '{T}/{i}.jpg'\nduration {(n-t)/1000:.4f}\n")
a=["ffmpeg","-y","-loglevel","error","-f","concat","-safe","0","-i",T+"/v.txt"]; fl=[]; k=0
for n,t,d in sorted(snd):
    if t<t0-50: continue
    k+=1; open(f"{T}/{k}.bin","wb").write(base64.b64decode(d)); a+=["-i",f"{T}/{k}.bin"]
    cut=f"atrim=0:{max(.05,(ends[n]-t)/1000):.3f}," if n in ends else ""
    fl.append(f"[{k}:a]{cut}aresample=44100,adelay={max(0,int(t-t0))}:all=1[a{k}]")
fl.append("".join(f"[a{i}]" for i in range(1,k+1))+f"amix={k}:normalize=0:duration=longest,apad[a]")
a+=["-filter_complex",";".join(fl),"-map","0:v","-map","[a]","-r","30","-pix_fmt","yuv420p","-c:v","libx264","-preset","veryfast","-crf","22","-c:a","aac","-t",f"{(end-t0)/1000:.2f}","-movflags","+faststart",out]
subprocess.run(a,check=True); print("frames",len(fr),"sounds",k,"seconds",round((end-t0)/1000,1))
