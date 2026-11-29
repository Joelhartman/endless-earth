const fs=require('fs');
let h=fs.readFileSync(require('path').join(__dirname,'template.html'),'utf8');
const rep=(k,f)=>{const s=fs.readFileSync(f,'utf8').replace(/<\/script/gi,'<\\/script');h=h.split(k).join('');const i=h.indexOf('<script></script>');};
const parts={THREE:require('path').join(__dirname,'..','node_modules/three/build/three.min.js'),DATA:require('path').join(__dirname,'world-data.js'),APP:require('path').join(__dirname,'app.js')};
for(const [k,f] of Object.entries(parts)){const s=fs.readFileSync(f,'utf8').replace(/<\/script/gi,'<\\/script');h=h.replace('<script>/*'+k+'*/</script>',()=>'<script>'+s+'</script>');}
fs.writeFileSync(require('path').join(__dirname,'..','index.html'),h);console.log('bytes',h.length);
