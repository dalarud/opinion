-- Facitregeln är låst: när en kupong är publicerad går fråga, svarsval,
-- facitregel, källa och datum inte att ändra eller ta bort, oavsett vem som försöker.
CREATE FUNCTION neka_andring_publicerad() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  berorda integer[] := '{}';
BEGIN
  -- Både gamla och nya raden kontrolleras, så att inget kan flyttas in i eller ut ur en publicerad kupong.
  IF TG_OP <> 'INSERT' THEN
    IF TG_TABLE_NAME = 'fragor' THEN
      berorda := berorda || OLD.kupong_id;
    ELSE
      berorda := berorda || (SELECT kupong_id FROM fragor WHERE id = OLD.fraga_id);
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF TG_TABLE_NAME = 'fragor' THEN
      berorda := berorda || NEW.kupong_id;
    ELSE
      berorda := berorda || (SELECT kupong_id FROM fragor WHERE id = NEW.fraga_id);
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM kuponger WHERE id = ANY (berorda) AND status = 'publicerad') THEN
    RAISE EXCEPTION 'Kupongen är publicerad. Frågan och facitregeln är låsta.';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER fragor_lasta BEFORE INSERT OR UPDATE OR DELETE ON fragor
  FOR EACH ROW EXECUTE FUNCTION neka_andring_publicerad();
--> statement-breakpoint
CREATE TRIGGER svarsval_lasta BEFORE INSERT OR UPDATE OR DELETE ON svarsval
  FOR EACH ROW EXECUTE FUNCTION neka_andring_publicerad();
--> statement-breakpoint
CREATE FUNCTION neka_avpublicering() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'publicerad' AND (
    NEW.status <> OLD.status OR NEW.ar <> OLD.ar OR NEW.vecka <> OLD.vecka
    OR NEW.oppnar <> OLD.oppnar OR NEW.laser <> OLD.laser
  ) THEN
    RAISE EXCEPTION 'En publicerad kupong går inte att avpublicera eller flytta.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER kuponger_lasta BEFORE UPDATE ON kuponger
  FOR EACH ROW EXECUTE FUNCTION neka_avpublicering();
