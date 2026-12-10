ALTER TABLE match_result_revisions ADD COLUMN draft_rules JSONB;

-- Release locks left by drafts when there is no final result history to preserve.
ALTER TABLE competition_seasons DISABLE TRIGGER competition_season_guard;
UPDATE competition_seasons cs SET locked_at=NULL, version=version+1
WHERE cs.locked_at IS NOT NULL AND cs.version < 9223372036854775807
  AND NOT EXISTS (SELECT 1 FROM seasons s WHERE s.id=cs.season_id AND s.archived)
  AND NOT EXISTS (
      SELECT 1 FROM matches m JOIN match_result_revisions r ON r.event_id=m.event_id
      WHERE m.competition_season_id=cs.id AND r.status IN ('CONFIRMED','ANNULLED')
  );
ALTER TABLE competition_seasons ENABLE TRIGGER competition_season_guard;

ALTER TABLE match_formats DISABLE TRIGGER trg_match_format_history;
UPDATE match_formats f SET locked_at=NULL, version=version+1
WHERE f.locked_at IS NOT NULL AND f.version < 9223372036854775807
  AND NOT EXISTS (
      SELECT 1 FROM competition_seasons cs JOIN seasons s ON s.id=cs.season_id
      WHERE cs.match_format_id=f.id AND (cs.locked_at IS NOT NULL OR s.archived)
  )
  AND NOT EXISTS (
      SELECT 1 FROM matches m JOIN events e ON e.id=m.event_id JOIN seasons s ON s.id=e.season_id
      WHERE m.match_format_id=f.id AND (s.archived OR EXISTS (
          SELECT 1 FROM match_result_revisions r WHERE r.event_id=m.event_id
            AND r.status IN ('CONFIRMED','ANNULLED')
      ))
  );
ALTER TABLE match_formats ENABLE TRIGGER trg_match_format_history;
