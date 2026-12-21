---
theme: default
title: First Call · Buyer Discovery
info: SMARTe AI Hackathon, Team 2. Pitch deck for Product Day.
colorSchema: dark
aspectRatio: 16/9
canvasWidth: 980
fonts:
  sans: Inter
  provider: none
transition: fade
drawings:
  enabled: false
---

<div class="h-full flex flex-col justify-center">
  <img src="/logo.svg" class="w-16 mb-6" />
  <div class="kicker">SMARTe AI Hackathon · Team 2</div>
  <div class="display mt-3" style="font-size:7.5rem">First Call</div>
  <div class="display gold mt-2" style="font-size:2.2rem">The right account, every morning.</div>
  <p class="dim mt-6 text-base max-w-xl">An AI go-to-market studio on live SMARTe data. Today we show the one part that matters most: <span class="text-white font-semibold">Buyer Discovery</span>.</p>
</div>

<div class="foot"><span>Live: team2hk.smarte.pro</span><span>Product Day · 18 Dec</span></div>

---

<div class="kicker">The problem</div>
<h1>Who do you call first?</h1>

<div class="grid grid-cols-[1.05fr_1fr] gap-10 mt-6 items-center">
<div>
  <div class="num" style="font-size:5.6rem">62,686,937</div>
  <p class="dim mt-2">people in SMARTe's US data, across <span class="gold">3,872,721</span> companies.</p>
  <p class="mt-6 text-lg leading-snug">Sellers don't lack data.<br/>They lack a <span class="red font-semibold">starting point</span>.</p>
</div>
<div class="panel p-6">
  <div class="kicker mb-3">An SDR's morning today</div>
  <ol class="space-y-2 text-sm dim list-decimal pl-5">
    <li>Search tool to pick an account</li>
    <li>Data tool to check it fits</li>
    <li>News feed to find a reason to call</li>
    <li>Guess who inside owns the problem</li>
    <li>Notes doc, then write the message by hand</li>
  </ol>
  <p class="text-sm mt-4"><span class="gold font-semibold">User:</span> SDRs and AEs at B2B companies who work accounts one by one.</p>
</div>
</div>

---

<div class="kicker">Our answer</div>
<h1>Buyer Discovery: <span class="gold">one click, one answer</span></h1>
<p class="dim text-lg max-w-3xl">Give it a company. It returns <span class="text-white">who to call</span>, <span class="text-white">the signal that makes now the moment</span>, <span class="text-white">why that buyer cares</span>, and <span class="text-white">the first message</span>, with the evidence behind every claim.</p>

<div class="grid grid-cols-5 gap-3 mt-10">
  <div class="panel py-7 px-3 text-center"><div class="num text-5xl">01</div><h2 class="mt-2">Account</h2><p class="mute text-xs mt-1">Enriched profile</p></div>
  <div class="panel py-7 px-3 text-center"><div class="num text-5xl">02</div><h2 class="mt-2">Signal</h2><p class="mute text-xs mt-1">Funding, hiring, expansion</p></div>
  <div class="panel py-7 px-3 text-center" style="border-color:rgba(255,77,61,.6)"><div class="num text-5xl red">03</div><h2 class="mt-2">Buyer</h2><p class="mute text-xs mt-1">Ranked by role and priority</p></div>
  <div class="panel py-7 px-3 text-center"><div class="num text-5xl">04</div><h2 class="mt-2">Reason</h2><p class="mute text-xs mt-1">Why they care, now</p></div>
  <div class="panel py-7 px-3 text-center"><div class="num text-5xl">05</div><h2 class="mt-2">Message</h2><p class="mute text-xs mt-1">Drafted, never sent</p></div>
</div>

<p class="mt-8 text-center text-sm mute">Every step links to the one before it: the message cites the signal, the signal backs the buyer.</p>

---

<div class="kicker">Why we lead with it</div>
<h1>It hits every judging criterion</h1>

<table class="mt-4">
<thead><tr><th style="width:24%">Criterion</th><th>How Buyer Discovery answers it</th></tr></thead>
<tbody>
<tr><td class="gold font-semibold">Module idea</td><td>One question every seller asks each morning: who first, and why.</td></tr>
<tr><td class="gold font-semibold">GTM benefit</td><td>Reps start on the account with a live reason to call, and the right person to call there.</td></tr>
<tr><td class="gold font-semibold">Uses SMARTe data</td><td>Enrich, Signals and Buying Group in one run, Discover when Buying Group is down; every result labelled with its source.</td></tr>
<tr><td class="gold font-semibold">Works, solves the problem</td><td>Live on real SMARTe data; empty input, no signals and API failures all show a clear message.</td></tr>
<tr><td class="gold font-semibold">Code and security</td><td>Server-side keys, login on every route, CSRF and strict CSP, contact data never stored.</td></tr>
<tr><td class="gold font-semibold">Tests and QA</td><td>293 back-end tests with SMARTe and the LLM mocked, edge cases tagged, CI on every push.</td></tr>
</tbody>
</table>

---

<div class="kicker">How it works</div>
<h1>Five real steps, shown live</h1>
<p class="dim">The progress bar on screen is the actual background job, not an animation.</p>

<div class="grid grid-cols-5 gap-3 mt-8">
  <div class="panel p-4"><div class="num text-4xl">1</div><div class="font-semibold mt-3 text-base leading-tight">Resolve company</div><p class="mute text-sm mt-2">SMARTe Enrich</p><code>enrich/company</code></div>
  <div class="panel p-4"><div class="num text-4xl">2</div><div class="font-semibold mt-3 text-base leading-tight">Fetch buying signals</div><p class="mute text-sm mt-2">SMARTe Signals</p><code>news_events</code></div>
  <div class="panel p-4"><div class="num text-4xl">3</div><div class="font-semibold mt-3 text-base leading-tight">Identify the buying group</div><p class="mute text-sm mt-2">SMARTe Buying Group, falls back to Discover</p><code>buying-group</code></div>
  <div class="panel p-4"><div class="num text-4xl">4</div><div class="font-semibold mt-3 text-base leading-tight">Evaluate the evidence</div><p class="mute text-sm mt-2">One structured AI call, output validated</p><code>OpenAI</code></div>
  <div class="panel p-4"><div class="num text-4xl">5</div><div class="font-semibold mt-3 text-base leading-tight">Save the analysis</div><p class="mute text-sm mt-2">Into the pipeline and reports</p><code>SQLite</code></div>
</div>

<div class="panel p-4 mt-6 text-sm flex gap-6">
  <div><span class="gold font-semibold">On demand:</span> <span class="dim">"Reveal contact" calls SMARTe Enrich person for one buyer. Shown to the signed-in user, never saved.</span></div>
</div>

---

<div class="kicker">What the seller sees</div>
<h1>The signal. The buyer. The reason.</h1>

<div class="grid grid-cols-[1fr_1.5fr] gap-5 mt-4">
<div class="panel p-5">
  <div class="text-xs mute">Company</div>
  <div class="display text-3xl mt-1">Northwind Payments</div>
  <div class="text-xs mute">northwind.example.com · Fintech · 420 staff · Series C</div>
  <div class="kicker mt-5 mb-2">Buying signals</div>
  <div class="text-sm"><span class="chip gold">S1 · Funding</span> <span class="mute text-xs">6 days ago</span><p class="dim mt-1">Opens a new round to expand lending</p></div>
  <div class="text-sm mt-3"><span class="chip gold">S2 · Expansion</span> <span class="mute text-xs">18 days ago</span><p class="dim mt-1">Opens a second office to hire 80 sales staff</p></div>
</div>
<div class="panel p-5" style="border-color:rgba(255,77,61,.55)">
  <div class="flex items-center gap-3">
    <div class="num text-4xl red">#1</div>
    <div><div class="font-semibold">VP Sales</div><div class="mt-1 flex gap-1"><span class="chip">VP</span><span class="chip">Sales</span><span class="chip">Decision maker · AI-inferred</span></div></div>
    <span class="chip red ml-auto">High priority</span>
  </div>
  <div class="grid grid-cols-2 gap-4 mt-4 text-xs">
    <div><div class="kicker mb-1">Why this buyer</div><p class="dim">New funding plus 80 sales hires: ramping them is now this person's problem.</p>
      <div class="kicker mt-3 mb-1">Linked signals</div><span class="chip gold">S1</span> <span class="chip gold">S2</span></div>
    <div><div class="kicker mb-1">Not known</div><p class="dim">Budget timing for the new office.</p>
      <div class="kicker mt-3 mb-1">Counterpoint</div><p style="color:#ffb37a">Revenue Operations may own tool choices.</p></div>
  </div>
  <div class="mt-4 flex gap-2 text-xs">
    <span class="chip gold">Draft first message</span><span class="chip">Reveal contact</span><span class="chip">Evidence arena</span><span class="chip">Buying committee</span>
  </div>
</div>
</div>

<div class="foot"><span>Example from the app's demo data (example.com). No real people.</span><span>Next ranked: Head of Revenue Operations · Director of Marketing</span></div>

---

<div class="kicker">Built to be trusted</div>
<h1>Honest AI, safe by design</h1>

<div class="grid grid-cols-3 gap-4 mt-6">
<div class="panel p-5">
  <h2 class="gold">Shows its work</h2>
  <ul class="text-xs dim mt-3 space-y-2 list-disc pl-4">
    <li>Evidence, unknowns and counterpoints for every buyer</li>
    <li>AI inferences are labelled "AI-inferred"</li>
    <li>Evidence arena compares two buyers lens by lens</li>
    <li>Labelled as one AI evaluation, not fake "live agents"</li>
  </ul>
</div>
<div class="panel p-5">
  <h2 class="gold">Never breaks the demo</h2>
  <ul class="text-xs dim mt-3 space-y-2 list-disc pl-4">
    <li>Buying Group down? Senior people come from SMARTe Discover</li>
    <li>No signals? The account can be tracked in SMARTe in one click</li>
    <li>Empty or nonsense input gets a clear message, never a blank screen</li>
  </ul>
</div>
<div class="panel p-5">
  <h2 class="gold">Private and secure</h2>
  <ul class="text-xs dim mt-3 space-y-2 list-disc pl-4">
    <li>Login on every route except <code>/health</code></li>
    <li>Keys server-side only; CSRF, strict CSP, rate limits</li>
    <li>Contact details never stored or sent to the AI</li>
    <li>Drafts only: nothing is ever sent</li>
  </ul>
</div>
</div>

<div class="flex justify-center gap-14 mt-8">
  <div class="text-center"><div class="num text-6xl">293</div><div class="mute text-xs mt-1">back-end tests</div></div>
  <div class="text-center"><div class="num text-6xl">4</div><div class="mute text-xs mt-1">SMARTe APIs behind it</div></div>
  <div class="text-center"><div class="num text-6xl">0</div><div class="mute text-xs mt-1">dependency vulnerabilities</div></div>
</div>

---

<div class="kicker">Live demo · 5 minutes</div>
<h1>Watch one sentence become a first call</h1>

<div class="grid grid-cols-4 gap-4 mt-8">
  <div class="panel p-5"><div class="num text-5xl">1</div><p class="text-sm mt-3">Type <span class="gold">"US fintech, 200 to 1,000 staff"</span></p><p class="mute text-xs mt-2">Market size and matching accounts from Discover</p></div>
  <div class="panel p-5"><div class="num text-5xl">2</div><p class="text-sm mt-3">Rank five accounts</p><p class="mute text-xs mt-2">Hottest on top with a one-line "why now"</p></div>
  <div class="panel p-5" style="border-color:rgba(255,77,61,.6)"><div class="num text-5xl red">3</div><p class="text-sm mt-3">Open Buyer Discovery</p><p class="mute text-xs mt-2">Signal, ranked buyers, why they care</p></div>
  <div class="panel p-5"><div class="num text-5xl">4</div><p class="text-sm mt-3">Draft the first message</p><p class="mute text-xs mt-2">Cites the signal, written for that buyer</p></div>
</div>

<div class="text-center mt-10">
  <div class="kicker">Try it with your own scenario</div>
  <div class="display text-5xl mt-2">team2hk.smarte.pro</div>
  <p class="mute text-xs mt-2">Every page has a Speak button: say it instead of typing it.</p>
</div>

---

<div class="h-full flex flex-col items-center justify-center text-center">
  <div class="kicker">Also in First Call · 21 screens</div>
  <div class="display mt-1" style="font-size:3.4rem">And there's more.</div>

  <div class="wall mt-6">
    <span class="fz-xl s-plan">Audience Simulation</span>
    <span class="fz-sm s-target">Account scoring</span>
    <span class="fz-md s-measure">CRM Data Quality</span>
    <span class="fz-sm s-engage">First message in three tones</span>
    <span class="fz-lg s-target">Signal Alerts</span>
    <span class="fz-sm s-plan">Market sizing</span>
    <span class="fz-md s-execute">Account Playbooks</span>
    <span class="fz-xs s-measure">Gap filling from Enrich</span>
    <span class="fz-lg s-plan">Lookalike Accounts</span>
    <span class="fz-sm s-execute">Ad Audiences</span>
    <span class="fz-xl s-engage">Voice control</span>
    <span class="fz-sm s-target">Territory Planner</span>
    <span class="fz-md s-measure">Win/Loss Patterns</span>
    <span class="fz-xs s-plan">Plain-English ICP</span>
    <span class="fz-md s-target">Signals Intelligence</span>
    <span class="fz-sm s-execute">Campaign Builder</span>
    <span class="fz-lg s-engage">Pre-call Brief</span>
    <span class="fz-xs s-engage">Spoken replies</span>
    <span class="fz-md s-plan">Competitor Customers</span>
    <span class="fz-lg s-execute">Opportunity Pipeline</span>
    <span class="fz-sm s-measure">Reports &amp; Analytics</span>
    <span class="fz-xs s-execute">CSV exports for the CRM</span>
    <span class="fz-xs s-target">Track accounts in SMARTe</span>
  </div>

  <div class="legend mt-7">
    <span><i class="s-plan"></i>Plan</span><span><i class="s-target"></i>Target</span><span><i class="s-engage"></i>Engage</span><span><i class="s-execute"></i>Execute</span><span><i class="s-measure"></i>Measure</span>
  </div>
</div>

<div class="foot"><span>First Call · The right account, every morning.</span><span>Nothing in the app sends messages, publishes ads or writes to a CRM.</span></div>
