import test from "node:test";
import assert from "node:assert/strict";
import {
  buildThinkTankReportQuery,
  formatResearchForPrompt,
  parseArxivAtomXml,
  parseOpenAlexWorks,
  parseThinkTankRssXml,
  researchItemsToNewsItems,
} from "../src/lib/research-papers.ts";
import { extractExpertOpinionConfig } from "../src/lib/overseas-news-helpers.ts";

test("parseOpenAlexWorks parses academic papers with journal, authors, citations, and DOI", () => {
  const sample = {
    results: [
      {
        title: "Semiconductor Supply Chain Resilience under Export Controls",
        doi: "https://doi.org/10.1234/semi.2026",
        publication_date: "2026-10-15",
        cited_by_count: 14,
        authorships: [
          { author: { display_name: "Alice Kim" } },
          { author: { display_name: "Bob Lee" } },
        ],
        primary_location: {
          source: { display_name: "Journal of Global Economics" },
        },
      },
    ],
  };
  const items = parseOpenAlexWorks(sample, 4);
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, "paper");
  assert.equal(items[0].source, "OpenAlex 논문");
  assert.equal(items[0].link, "https://doi.org/10.1234/semi.2026");
  assert.match(items[0].summary, /Journal of Global Economics/);
  assert.match(items[0].summary, /피인용 14회/);
});

test("parseArxivAtomXml and parseThinkTankRssXml parse preprints and policy reports cleanly", () => {
  const arxivXml = `
    <feed>
      <entry>
        <id>http://arxiv.org/abs/2612.00001v1</id>
        <published>2026-12-01T12:00:00Z</published>
        <title>AI Accelerator Memory Bottlenecks</title>
        <summary>We analyze HBM bandwidth scaling in next-generation accelerators.</summary>
        <author><name>Jane Doe</name></author>
      </entry>
    </feed>
  `;
  const papers = parseArxivAtomXml(arxivXml, 3);
  assert.equal(papers.length, 1);
  assert.equal(papers[0].source, "arXiv 논문");
  assert.equal(papers[0].pubDate, "2026-12-01");

  const query = buildThinkTankReportQuery("semiconductor");
  assert.match(query, /site:imf\.org/);
  assert.match(query, /site:nber\.org/);
  assert.match(query, /site:goldmansachs\.com/);

  const rssXml = `
    <rss><channel>
      <item>
        <title>Global Tariff Outlook 2027 - IMF</title>
        <link>https://www.imf.org/outlook-2027</link>
        <pubDate>Tue, 08 Dec 2026 09:00:00 GMT</pubDate>
        <source url="https://www.imf.org">IMF</source>
      </item>
    </channel></rss>
  `;
  const reports = parseThinkTankRssXml(rssXml, 4);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].kind, "report");
  assert.equal(reports[0].title, "Global Tariff Outlook 2027");
  assert.equal(reports[0].source, "IMF 보고서");

  const newsItems = researchItemsToNewsItems([...reports, ...papers]);
  assert.equal(newsItems.length, 2);
  assert.match(newsItems[0].title, /^\[보고서\]/);
  assert.match(newsItems[1].title, /^\[논문\]/);

  const prompt = formatResearchForPrompt([...reports, ...papers]);
  assert.match(prompt, /기관보고서/);
  assert.match(prompt, /학술논문/);
});

test("extractExpertOpinionConfig creates localized brokerage & analyst queries", () => {
  const jp = extractExpertOpinionConfig("도요타자동차 (Toyota)", "7203.T");
  assert.ok(jp);
  assert.match(jp.query, /目標株価/);
  assert.match(jp.label, /일본 증권사/);

  const tw = extractExpertOpinionConfig("TSMC", "2330.TW");
  assert.ok(tw);
  assert.match(tw.query, /外資/);

  const us = extractExpertOpinionConfig("엔비디아 (NVIDIA)", "NVDA");
  assert.ok(us);
  assert.match(us.query, /Goldman/);
});
