import base64
s=open('src.html').read()
b=lambda f,m: 'data:%s;base64,%s'%(m,base64.b64encode(open(f,'rb').read()).decode())
s=s.replace('__ARCHIVO__',b('archivo.woff2','font/woff2')).replace('__FIGTREE__',b('figtree.woff2','font/woff2'))
s=s.replace('__LOGO__',b('mark-static.svg','image/svg+xml')).replace('__GSAP__',open('node_modules/gsap/dist/gsap.min.js').read())
open('index.html','w').write(s)
