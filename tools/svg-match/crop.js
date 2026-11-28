// node crop.js <svg|model> <x0> <y0> <w> <h> <zoom> <out.png> : original | render | mismatches (red), side by side
const fs=require('fs');const {load,render,score}=require('./compare.js');const {gen}=require('./gen.js');const {PNG}=require('pngjs');
const [svg,x0,y0,w,h,k,outP]=process.argv.slice(2).map((v,i)=>i==0||i==6?v:+v);
const R=load(__dirname+'/../../i/monster2.png');const px=render(gen(fs.readFileSync(svg,'utf8')),173,180);const s=score(R.data,px,173*180,24);
const out=new PNG({width:w*k*3+12,height:h*k});out.data.fill(255);
for(let y=0;y<h*k;y++)for(let x=0;x<w*k;x++){const pi=(y0+(y/k|0))*173+x0+(x/k|0),si=pi*4;
 [[R.data,0],[px,w*k+6]].forEach(([img,off])=>{const a=img[si+3]/255,o=(y*out.width+x+off)*4;for(let c=0;c<3;c++)out.data[o+c]=img[si+c]*a+235*(1-a);out.data[o+3]=255});
 const o=(y*out.width+x+2*w*k+12)*4;const a=R.data[si+3]/255;if(s.bad[pi]){out.data[o]=230;out.data[o+1]=30;out.data[o+2]=30}else{for(let c=0;c<3;c++)out.data[o+c]=R.data[si+c]*a+235*(1-a)}out.data[o+3]=255}
fs.writeFileSync(outP,PNG.sync.write(out));
