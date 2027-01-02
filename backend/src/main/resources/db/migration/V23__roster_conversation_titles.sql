ALTER TABLE conversations ADD COLUMN roster_title boolean NOT NULL DEFAULT false;
UPDATE conversations SET roster_title=true WHERE title LIKE 'Rozhovor s hráčem · %';
