import re,json,sys
s=open(sys.argv[1]).read()
name=re.search(r'<name>([^<]*)</name>',s).group(1)
pts=[[round(float(a),6),round(float(b),6),round(float(c),1)] for a,b,c in re.findall(r'lat="([-\d.]+)" lon="([-\d.]+)">\s*<ele>([-\d.]+)',s)]
open(sys.argv[2],'w').write('export const DEFAULT_GPX = '+json.dumps({'name':name,'pts':pts},separators=(',',':'))+';\n')
print(len(pts))
