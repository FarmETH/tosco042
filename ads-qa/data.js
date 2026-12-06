/* QA findings for www.globallyremotejobs.com, tested 6 Dec 2026. Screenshots in shots/ are my own captures of the live site. */
const D1='Chrome desktop 1920 x 1080', M1='Chrome mobile emulation 390 x 844';
const DATA={bugs:[
{id:'QA-02',sev:'Major',area:'Listing data',title:'Job title contains a scraped "posted ago" label: "Contract Remote 7d"',
 url:'https://www.globallyremotejobs.com/jobs/8020/website-designer-contractor-contract-remote-20h-3963cd',
 sum:'The 8020 Website Designer job shows "Contract Remote 7d" in its title; the URL slug says "20h".',
 steps:['Open the homepage (Globally remote tab, page 1).','Scroll to "Website Designer (Contractor)" by 8020.','Compare the title with the job URL.'],
 exp:'Title "Website Designer (Contractor)", with contract type and posting age shown in their own fields.',
 act:'Title reads "Website Designer (Contractor) Contract Remote 7d". The slug ends "...contract-remote-20h-3963cd", so the age label was captured into the title on two different days.',
 env:D1, repro:'on every homepage load I made',
 shot:{src:'shots/title7d.jpg',w:640,h:260,alt:'Job card with 7d in the title',cap:'Homepage feed card, page 1.',ann:[{t:'e',x:243,y:56,w:30,h:22,l:'"7d": a relative date from the source page, stored as part of the title'},{x:84,y:112,w:174,h:28,l:'Worldwide badge...'},{x:84,y:176,w:140,h:22,l:'...on a job limited to Pacific time zones (see QA-03)'}],note:{ink:'m7d',x:300,y:72,w:230,r:-5}}},

{id:'QA-03',sev:'Minor',area:'Location data',title:'"Remote | Worldwide" badge on jobs limited to a time zone',
 url:'https://www.globallyremotejobs.com/jobs/kake/senior-software-engineer-go-aws-29af51',
 sum:'Kake (US Timezone) and 8020 (Pacific time zones) carry the yellow "Worldwide" badge on the Globally remote tab.',
 steps:['Open the homepage, Globally remote tab.','Look at the 2nd card, "Senior Software Engineer (Go/AWS)" by Kake.'],
 exp:'A job that requires US time zone hours is labelled as such, or appears under Regional remote.',
 act:'The card shows "Remote | Worldwide" and, below it, "US Timezone". A job seeker in Asia would apply and likely be rejected.',
 env:D1+'; same on '+M1, repro:'on every load I made',
 shot:{src:'shots/kake_tz.jpg',w:640,h:195,alt:'Kake card with Worldwide badge and US Timezone',cap:'Homepage feed, 2nd card.',ann:[{x:84,y:81,w:170,h:29,l:'Says open worldwide'},{x:84,y:112,w:106,h:23,l:'Says US time zone'}],note:{ink:'mtz',x:300,y:100,w:250,r:-4}}},

{id:'QA-04',sev:'Minor',area:'Categories',title:'Freelance writing gig listed under "Data Engineering, Data Science & AI"',
 url:'https://www.globallyremotejobs.com/jobs/problogger/expert-writer-for-business-and-career-ai-prompts-freelance-remote-f28a59',
 sum:'"Expert Writer for Business and Career AI Prompts" by ProBlogger is filed as a data job.',
 steps:['Open the homepage, Globally remote tab.','Find the 3rd card, ProBlogger.','Or filter Category: Data Engineering, Data Science & AI.'],
 exp:'A writing role is not shown to people filtering for data engineering, or is filed under a non-tech or "Other" category.',
 act:'It appears in the data category with a "Contract" tag.',
 env:D1, repro:'on every load I made',
 shot:{src:'shots/problogger.jpg',w:640,h:195,alt:'ProBlogger writing job in data category',cap:'Homepage feed, 3rd card.',ann:[{x:84,y:22,w:390,h:56,l:'A freelance writing role'},{x:84,y:141,w:250,h:28,l:'Filed as Data Engineering, Data Science & AI'}],note:{ink:'mcat',x:345,y:132,w:200,r:-4}}},

{id:'QA-05',sev:'Minor',area:'Skill tags',title:'Skill tags that do not fit the role: "Figma" on a System Administrator job',
 url:'https://www.globallyremotejobs.com/jobs/social-discovery-group/system-administrator-4291be',
 sum:'Skill extraction adds tags from unrelated text, which also pollutes the skill filters and /remote-jobs/figma.',
 steps:['Open the homepage, Globally remote tab.','Find "System Administrator" by Social Discovery Group.'],
 exp:'Skills relevant to a sysadmin (for example Linux, networking).',
 act:'Tags are Python and Figma.',
 env:D1, repro:'on every load I made',
 shot:{src:'shots/sysadmin_figma.jpg',w:640,h:200,alt:'System Administrator card tagged Figma',cap:'Homepage feed card.',ann:[{x:151,y:147,w:58,h:26,l:'Figma tag on a System Administrator role'}],note:{ink:'mfig',x:250,y:140,w:250,r:-4}}},

{id:'QA-06',sev:'Minor',area:'Job preview',title:'Job preview loses line breaks: bullet points run together into one sentence',
 url:'https://www.globallyremotejobs.com/ (right-hand "Job preview" panel, ML Engineer, Luxoft)',
 sum:'"AI/ML architecture and model development Adapt existing Autonomous Driving stack ... Develop ML based redundancies" reads as one run-on line.',
 steps:['Open the homepage at desktop width.','The preview panel shows the first job, ML Engineer by Luxoft.','Read the Job summary.'],
 exp:'List items keep their breaks or are joined with separators.',
 act:'Items are joined with a single space, no punctuation, so sentences merge.',
 env:D1, repro:'on every load I made',
 shot:{src:'shots/preview_runon.jpg',pos:'center 45%',w:340,h:390,alt:'Run-on job summary',cap:'Desktop job preview panel.',ann:[{x:18,y:100,w:306,h:200,l:'Bullet points joined with single spaces, no punctuation'}],note:{ink:'mrun',x:150,y:60,w:170,r:-6}}},

{id:'QA-07',sev:'Cosmetic',area:'Skill tags',title:'Technology names in wrong case: "Typescript", "Ios", "Javascript", "Graphql"',
 url:'https://www.globallyremotejobs.com/ (By technology) and /jobs/wave/senior-security-engineer-0d0a85',
 sum:'The homepage "By technology" links and job skill tags use auto-capitalised names.',
 steps:['Open the homepage and scroll to "By technology".','Open the Wave Senior Security Engineer job and read Skills.'],
 exp:'TypeScript, iOS, JavaScript, GraphQL, as the vendors write them.',
 act:'Typescript, Ios, Javascript on the homepage; Graphql, Ios, Typescript on the Wave job.',
 env:D1, repro:'on every load I made',
 shot:{src:'shots/tech_casing.jpg',pos:'30% center',w:1240,h:110,alt:'By technology chips with wrong casing',cap:'Homepage, "By technology" section.',ann:[{x:384,y:34,w:100,h:34,l:'Typescript (TypeScript)'},{x:1410,y:34,w:48,h:34,l:'Ios (iOS)'},{x:1463,y:34,w:100,h:34,l:'Javascript (JavaScript)'}],note:{ink:'mcase',x:690,y:66,w:330,r:-2}}},
{id:'QA-08',sev:'Minor',area:'Feed order',title:'Feed is not sorted by date, and there is no sort control',
 url:'https://www.globallyremotejobs.com/ (Globally remote, page 1)',
 sum:'"Found 4 days ago" sits above "Found 3 days ago"; a job seeker cannot tell what order they are looking at.',
 steps:['Open the homepage.','Read the "Found ..." label on the first ten cards, top to bottom.'],
 exp:'Newest first (the usual default on job boards), or a visible "Sort by" control that says what the order is.',
 act:'Order on page 1: 1 day, 1 day, 3 days, 3 days, 4 days, 3 days, 4 days, 4 days, 7 days, over a week. No sort control anywhere.',
 env:D1+' and '+M1, repro:'on every homepage load I made',
 shot:{src:'shots/order.jpg',w:640,h:1420,alt:'Feed cards with Found labels out of order',cap:'Homepage feed, cards 1 to 7.',ann:[{t:'e',x:500,y:806,w:122,h:24,l:'Found 4 days ago...'},{t:'e',x:500,y:980,w:122,h:24,l:'...then Found 3 days ago'}]}},
{id:'QA-09',sev:'Major',area:'Listing data',title:'The same role is listed once per country, up to 40 times',
 url:'https://www.globallyremotejobs.com/jobs/bjak/product-owner-technical-ai-investing-3c0f8e and ...-c14c8f',
 sum:'Two Bjak "Product Owner, Technical - AI Investing" pages differ only in the country. The sitemap has 561 such groups.',
 steps:['Open /jobs/bjak/product-owner-technical-ai-investing-3c0f8e.','Open /jobs/bjak/product-owner-technical-ai-investing-c14c8f.','Compare title, company, summary and "Open to people in".','Optional: count /jobs/toloka-ai/arlo-camera-owner-freelance-ai-data-contributor-* in /sitemaps/jobs-1.xml.'],
 exp:'One listing per role, with every eligible country listed on it.',
 act:'Separate listings with identical title and summary; only the country differs (United States vs Portugal). Across the job sitemap 2,241 of 8,260 URLs repeat another URL\'s company and title (Toloka "Arlo camera owner": 40 URLs).',
 note:'This one is shown with page-source evidence instead of a feed screenshot.',
 env:D1, repro:'on both pages, 1 load each',
 shot:{html:`<span class="c">/jobs/bjak/product-owner-technical-ai-investing-<b class="h">3c0f8e</b></span>
<br>Product Owner, Technical - AI Investing · Bjak
<br>Open to people in: <span class="r">United States</span>
<br>Job summary: <span class="c">(identical text)</span><hr>
<span class="c">/jobs/bjak/product-owner-technical-ai-investing-<b class="h">c14c8f</b></span>
<br>Product Owner, Technical - AI Investing · Bjak
<br>Open to people in: <span class="r">Portugal</span>
<br>Job summary: <span class="c">(identical text)</span><hr>
<span class="c">sitemaps/jobs-1.xml, grouped by company + title</span>
<br><span class="h">40</span> toloka-ai/arlo-camera-owner-freelance-ai-data-contributor
<br><span class="h">39</span> toloka-ai/video-doorbell-owner-freelance-ai-data-contributor
<br><span class="h">19</span> bjak/technical-product-manager  <span class="c">(and 5 more Bjak roles x19)</span>`,cap:'Page text of the two listings and a count from the job sitemap.'}},

{id:'QA-10',sev:'Minor',area:'Listing data',title:'Job URL names a different company than the page',
 url:'https://www.globallyremotejobs.com/jobs/xata-259d/principal-product-manager-clickstack-946af2',
 sum:'The URL says "xata-259d" but the job is at ClickHouse; /jobs/qatalog/... shows ClickUp.',
 steps:['Open the URL above.','Compare the company in the URL with the company on the page.','Repeat with /jobs/qatalog/senior-database-reliability-engineer-7a3323.'],
 exp:'The URL uses the company shown on the page (for example /jobs/clickhouse/...).',
 act:'URL company "xata-259d", page company ClickHouse. URL company "qatalog", page company ClickUp. A shared link looks like a mistake or a scam to the person receiving it.',
 env:D1, repro:'on both pages',
 shot:{html:`<span class="c">URL</span>  /jobs/<span class="r">xata-259d</span>/principal-product-manager-clickstack-946af2
<br><span class="c">H1</span>   Principal Product Manager - ClickStack
<br><span class="c">Company</span> <span class="h">ClickHouse</span><hr>
<span class="c">URL</span>  /jobs/<span class="r">qatalog</span>/senior-database-reliability-engineer-7a3323
<br><span class="c">H1</span>   Senior Database Reliability Engineer
<br><span class="c">Company</span> <span class="h">ClickUp</span>`,cap:'URL vs page text, read 6 Dec 2026.'}},

{id:'QA-11',sev:'Minor',area:'Filters',title:'Seniority does not match the title, so the Senior filter hides "Senior/Staff" jobs',
 url:'https://www.globallyremotejobs.com/jobs/render/senior-staff-analytics-engineer-b25547',
 sum:'"Senior/Staff Analytics Engineer" is tagged Staff only; "Staff Data Scientist" lives at a /senior-data-scientist URL.',
 steps:['Open the Render job above and read Seniority.','Open /jobs/phantom/senior-data-scientist-8d204b and read the H1.'],
 exp:'A "Senior/Staff" role matches both Senior and Staff filters; the URL follows the current title.',
 act:'Render: Seniority "Staff" only. Phantom: H1 "Staff Data Scientist", URL says senior.',
 env:D1, repro:'on both pages',
 shot:{html:`<span class="c">/jobs/render/senior-staff-analytics-engineer-b25547</span>
<br>H1: <span class="h">Senior/Staff</span> Analytics Engineer
<br>Seniority: <span class="r">Staff</span><hr>
<span class="c">/jobs/phantom/<span class="r">senior</span>-data-scientist-8d204b</span>
<br>H1: <span class="h">Staff</span> Data Scientist`,cap:'Page text, read 6 Dec 2026.'}},

{id:'QA-12',sev:'Cosmetic',area:'Pay display',title:'Pay is shown with and without a period ("/ year")',
 url:'https://www.globallyremotejobs.com/jobs/discord/senior-data-engineer-ads-88e673',
 sum:'Discord shows "$196k–$245k"; ClickHouse shows "$190k–$265k / year". The reader has to guess the first one.',
 steps:['Open the Discord job and read Salary.','Open the ClickHouse job (/jobs/xata-259d/principal-product-manager-clickstack-946af2) and read Salary.'],
 exp:'Every salary shows its period (per year, per month, per hour), or "period not stated".',
 act:'Discord $196k–$245k, SeatGeek $171k–$248k, Attio €105k–€125k: no period. ClickHouse, Coinbase, Affirm: "/ year".',
 env:D1, repro:'on all 7 job pages with pay that I read',
 shot:{html:`Discord     Salary <span class="r">$196k–$245k</span>
<br>SeatGeek    Salary <span class="r">$171k–$248k</span>
<br>Attio       Salary <span class="r">€105k–€125k</span>
<br>Elastic     Salary <span class="r">CA$154k–CA$243.6k</span><hr>
ClickHouse  Salary $190k–$265k <span class="h">/ year</span>
<br>Coinbase    Salary $243.9k–$286.9k <span class="h">/ year</span>
<br>Affirm      Salary CA$153k–CA$213k <span class="h">/ year</span>`,cap:'Salary field on 7 job pages, read 6 Dec 2026.'}},
],
journey:[
{name:'Arrive',st:'ok',did:'Opened the homepage on desktop (1920 x 1080) and on a 390 px phone screen.',notes:['The promise is clear in one line: remote tech jobs straight from company career pages, no paid posts.','"Where do you live?" is the right first question for this audience.','Only one job fits on the first screen: the first card starts at 672 px on desktop and 571 px on the phone.']},
{name:'Pick a mode',st:'warn',did:'Read the five mode tabs and their counts.',notes:['Globally remote 276, Regional remote 7,823, May be worldwide 167, Hybrid &amp; on-site 6,078, All jobs 17,645.','The difference between "Globally remote" and "May be worldwide" is not explained on the page.','A board called Globally Remote Jobs defaults to 276 jobs but also lists 6,078 hybrid and on-site ones; worth a one-line explanation.']},
{name:'Scan the feed',st:'warn',did:'Read the first 30 cards on page 1, then the bottom of the page.',notes:['Every pill (category, seniority, type) has the same teal style, so nothing stands out.','Some cards contradict themselves: Worldwide plus "US Timezone" (QA-03).','Order is not by date and cannot be changed (QA-08).','Pagination is "Page 1 of 10" with only a Next button.']},
{name:'Open a job',st:'ok',did:'Read 37 job pages in full (page text and source).',notes:['Facts are near the top: who can apply, type, seniority, first seen, last checked on the career page. That last one builds trust.','Pay is shown when the employer lists it, but the period is sometimes missing (QA-12).','Only a short summary, ending in an ellipsis; the full description is on the employer site.']},
{name:'Apply',st:'warn',did:'Read the Apply links on job pages (I did not click through to employers in this draft).',notes:['"Apply on company site" opens in a new tab and says so, which is good.','Links go through /api/apply/... first; the full pass would click 50 of them and check each lands on a live posting.']},
],
good:['A clear, honest promise, and a brand that feels human, not like an aggregator.','"Checked on the company\'s career page 1 day ago" on every job: the best trust signal on the site.','Pages are server-rendered and showed no console errors in my sessions.','Apply buttons say they open a new tab and name the employer.'],
bad:['Data quality slips that make me doubt the filters: titles with "7d", Worldwide jobs with a US time zone, a writing gig under Data.','The same role repeated per country.','One job per screen on first load, and no way to sort.'],
trust:['Pay with its period on the card, not only on the job page.','"Also open in 18 other countries" instead of 19 copies.','A visible sort ("Newest first") and the date the list was refreshed.']
};
