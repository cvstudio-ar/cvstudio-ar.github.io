-- Keep the URL used by the monitor intact. Equivalent protocol, WWW and trailing
-- slash variants must refer to the same client, including archived records.
create unique index cvstudio_web_client_website_identity
  on public.cvstudio_web_targets ((rtrim(regexp_replace(site_url, '^https?://(www\.)?', ''), '/')))
  where site_url is not null;
