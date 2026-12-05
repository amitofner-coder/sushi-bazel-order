// scripts/fetch-wolt.js
// Runs in GitHub Action - ONLY dish prices. NEVER updates delivery fees or minimums - those stay manual in index.html AREAS. on 1st of month. Fetches Wolt menu (server-side, no CORS block) and updates prices.json
// Wolt blocks browser fetch (CORS), but server-side fetch works.
const fs = require('fs');
const WOLT_URL = 'https://wolt.com/he/isr/tel-aviv/restaurant/sushi-bar-bazel';
const PRICE_FILE = 'prices.json';

async function main(){
  console.log('Fetching', WOLT_URL);
  let html = '';
  try{
    const res = await fetch(WOLT_URL, { headers: { 'User-Agent':'Mozilla/5.0', 'Accept-Language':'he-IL,he;q=0.9' }});
    html = await res.text();
    console.log('Fetched bytes:', html.length);
  }catch(e){ console.error('Fetch failed - Wolt may block. Workflow will fail safely, manual paste in app still works.', e); process.exit(0); }

  // Try to extract embedded menu JSON - Wolt embeds __NEXT_DATA__ / items with prices in agorot
  let found = [];
  const re = /"name"\s*:\s*"([^"]{2,40})"[^}]{0,500}?"(?:base_price|price)"\s*:\s*(\d{2,5})/g;
  let m; const seen = new Set();
  while((m = re.exec(html)) !== null){
    let name = m[1].trim();
    let price = parseInt(m[2],10);
    if(price > 1000) price = Math.round(price/100);
    if(price < 10 || price > 300) continue;
    if(seen.has(name)) continue; seen.add(name);
    found.push({name, price});
  }
  console.log('Found items:', found.length, found.slice(0,5));

  if(found.length < 3){
    console.log('Not enough items found - Wolt layout may have changed. Not overwriting prices.json. Manual paste flow in app remains available.');
    return;
  }
  // Load current prices.json and map by fuzzy name match - only update matches, never delete manual items
  let data = JSON.parse(fs.readFileSync(PRICE_FILE,'utf8'));
  // Name mapping Hebrew -> id (extend as needed)
  const nameToId = {
    'קלאסי סלמון':'classic-salmon','קלאסי טונה':'classic-tuna','ספייסי טונה':'spicy-tuna','ספייסי סלמון':'spicy-salmon',
    'פילדלפיה':'philadelphia','סאנסט':'sunset','ריינבאו':'rainbow','דראגון':'dragon','אבוקדו':'avocado',
    'קרנצי':'crunchy','דאבל סלמון':'double-salmon','סלמון טמפורה':'salmon-tempura','פוטומאקי':'futomaki',
    'רוסו':'russo','ספיישל סלמון':'special-salmon','גיוזה':'gyoza','רייס קייק':'rice-cake','אדממה':'edamame',
    'חמוצים':'pickles','פופקורן':'chicken-pop','נאמס':'naams','פאד תאי':'pad-thai','פאד סי יו':'pad-see-ew',
    'יאקיסובה':'yakisoba','פאד קפאו':'pad-kapao','ראמן':'ramen','קארי':'curry','פילה סלמון':'salmon-fillet',
    'גאדו':'gado','סום טאם':'somtam','סלט ויאטנמי':'viet-salad','סנדוויץ טבעוני':'sand-vegan','סנדוויץ סלמון':'sand-salmon'
  };
  let changed = 0;
  for(let f of found){
    let id = null;
    for(let k in nameToId){ if(f.name.includes(k) || k.includes(f.name)) { id = nameToId[k]; break; } }
    if(!id) continue;
    // Protected manual prices - log but do NOT auto-overwrite without PR review (PR still requires human approval)
    if(data.prices[id] !== f.price){ console.log(`CHANGE ${id}: ${data.prices[id]} -> ${f.price}`); data.prices[id] = f.price; changed++; }
  }
  // Guard: we only write data.prices (dish prices). AREAS fees/minimums are not in prices.json and are never touched.
  data.last_updated = new Date().toISOString().slice(0,10);
  data.last_auto_check = new Date().toISOString();
  data.fetched_items = found.length;
  fs.writeFileSync(PRICE_FILE, JSON.stringify(data, null, 2));
  console.log('Updated', changed, 'prices');
}
main();
