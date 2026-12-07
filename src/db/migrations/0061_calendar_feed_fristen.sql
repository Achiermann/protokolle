-- Migration 0061: third calendar subscription, kind "fristen" = the
-- Eingabefristen of the Förderstellen (data/foerderstellen) in the
-- workspace's Territorien Schweiz (finance_settings.territories, 0060) plus
-- the nationwide ones. Scope "all" takes the cantons of every workspace the
-- feed owner belongs to. Served by /api/calendar/<token>.ics.

ALTER TABLE protokoll_app.calendar_feeds
    DROP CONSTRAINT IF EXISTS calendar_feeds_kind_check;
ALTER TABLE protokoll_app.calendar_feeds
    ADD CONSTRAINT calendar_feeds_kind_check
    CHECK (kind IN ('shows', 'todos', 'fristen'));
