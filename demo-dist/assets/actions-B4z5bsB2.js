function c(t,r=!0){if(r===!1)return{};const e=requestAnimationFrame(()=>{try{t.focus({preventScroll:!0})}catch{t?.focus?.()}});return{destroy(){cancelAnimationFrame(e)}}}export{c as a};
