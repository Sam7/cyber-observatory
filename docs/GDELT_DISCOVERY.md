# GDELT discovery pilot

DOC 2.0 documentation: https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/
Attribution: The GDELT Project, https://www.gdeltproject.org/.

Two bounded seven-day searches, one per publisher country (Australia and New Zealand), collect URL, domain, GDELT seen time, language and publisher country only. No publisher article text, headline, image or query-bearing URLs are retained. Publisher country is not incident geography; seen time is not disclosure or occurrence. The API returns at most 250 results per query; saturation must not be interpreted as complete coverage. This is a best-effort pilot, not a historical census. No automatic visits to returned URLs or publication of results. Review original sources and rights before evidence intake. API failures retain previous inventory. Queries are separated by six seconds; no retries on this shared endpoint. Cross-query duplicates are possible in the inventory and remain discovery records, not incident counts. Historical window splitting and broader geographic queries are follow-up work. Live endpoint behavior and current provider terms require operator verification before wider rollout.
