-- Ett publicerat löfte låses: vem, vad, när, källa, kriterium och senaste datum.
-- Status, motivering och den omnämndas svar går att fylla i efteråt.
CREATE FUNCTION neka_andrat_lofte() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.publicering = 'publicerad' AND (TG_OP = 'DELETE' OR
    (NEW.publicering, NEW.slug, NEW.person, NEW.roll, NEW.parti, NEW.lofte, NEW.ar_citat, NEW.datum, NEW.kalla, NEW.kalla_url, NEW.kriterium, NEW.senast)
    IS DISTINCT FROM
    (OLD.publicering, OLD.slug, OLD.person, OLD.roll, OLD.parti, OLD.lofte, OLD.ar_citat, OLD.datum, OLD.kalla, OLD.kalla_url, OLD.kriterium, OLD.senast)
  ) THEN
    RAISE EXCEPTION 'Löftet är publicerat. Ordalydelse, källa, kriterium och datum är låsta.';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER loften_lasta BEFORE UPDATE OR DELETE ON loften
  FOR EACH ROW EXECUTE FUNCTION neka_andrat_lofte();
