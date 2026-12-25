import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
await mkdir('.cache', { recursive: true });
const browser = await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
try {
for (const width of [390,1366]){
 const page = await browser.newPage({viewport:{width,height:width===390?844:768}});
 page.setDefaultTimeout(20000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
 page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+' '+r.status())});
 await page.goto((process.env.ROOMS_URL || 'http://localhost:'+Number(process.argv[2] || 3000))+'/play');
 const capture=async name=>{
   await page.screenshot({path:'.cache/'+name+width+'.png'});
   const actual = await page.evaluate(()=>document.documentElement.scrollWidth);
   assert.equal(actual,width,name+' overflows the viewport');
 };
 await page.waitForTimeout(1000);
 await capture('setup');
 await page.getByRole('button',{name:'Start the auction'}).click();
 const bid=page.locator('button:visible').filter({hasText:'Raise for'}).first();
 await bid.click();
 await capture('bid');
 await page.getByRole('button',{name:'Auction menu'}).click();
 await page.getByRole('button',{name:'Let the AI finish my auction'}).click();
 await page.getByRole('button',{name:'Start the season'}).first().click();
 if(width===390)await page.getByRole('button',{name:'Play-offs',exact:true}).last().click();
 await page.getByRole('button',{name:'Final result'}).click();
 await page.locator('#champions').waitFor();
 await capture('champion');
 console.log(errors.slice(0,8));
 assert.equal(errors.length,0);
 await page.close();
}
}finally{await browser.close()}
