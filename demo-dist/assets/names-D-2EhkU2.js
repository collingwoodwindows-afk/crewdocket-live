function o(t){const e=String(t??"").replace(/\s+/g," ").trim();return e!==e.toLowerCase()?e:e.replace(/(^|[\s'’-])(\p{L})/gu,(n,r,a)=>r+a.toUpperCase())}export{o as t};
