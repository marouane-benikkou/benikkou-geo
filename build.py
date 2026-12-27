import json,os,re,sys
src=open('src/index.html','r',encoding='utf-8').read()
js='export default '+json.dumps(src,ensure_ascii=False)+';\n'
open('src/app_html.js','w',encoding='utf-8').write(js)
print('app_html.js bytes',len(js))
