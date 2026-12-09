begin;
-- Enable after a real run has completed on the approved host.
select cron.schedule('cvstudio-web-monitor','*/5 * * * *','select cvstudio_brand_private.web_tick();');
commit;
