import sys
from playwright.sync_api import sync_playwright
U=sys.argv[-1]; only=sys.argv[1:-1]
EX=["kafei/scene","mao/scene","nihao/hear","ninhao/pick","x_feiji/build","duibuqi/build","x_xiuxi/hbuild","huoguo/melody","tn_ma/tone","g_persona/x0","g_33/x10","son_jqx/x24","d_clase/x30","d_perdon/x33","x_xiuxi/speak"]
V={"m":(390,844),"s":(320,568),"l":(1180,820),"p":(820,1180)}
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    for v in (only or V):
        c=b.new_context(viewport=dict(zip(("width","height"),V[v])),device_scale_factor=1,has_touch=True)
        g=c.new_page(); g.on("console",lambda m: errs.append((v,m.text)) if m.type=="error" else None); g.on("pageerror",lambda e: errs.append((v,str(e))))
        for i,e in enumerate(EX):
            g.goto("about:blank"); g.goto(f"{U}/#101:{e}"); g.locator(".panel h1").wait_for(); g.wait_for_timeout(750)
            g.screenshot(path=f"/tmp/shots/{v}-{i:02d}.png")
            o=g.evaluate("()=>{const p=document.querySelector('.panel-in');return [document.documentElement.scrollWidth-innerWidth,p.scrollHeight-p.clientHeight,p.scrollWidth-p.clientWidth]}")
            if o[0]>0 or o[2]>0 or (o[1]>0 and v!="s"): errs.append((v,e,"overflow",o))
        c.close()
    b.close()
print("problems:",errs or "none")
