-- Loggen och rättelserna går bara att lägga till i, aldrig ändra eller ta bort.
CREATE FUNCTION neka_all_andring() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Raden går inte att ändra eller ta bort.';
END $$;
--> statement-breakpoint
CREATE TRIGGER redaktionslogg_last BEFORE UPDATE OR DELETE ON redaktionslogg
  FOR EACH ROW EXECUTE FUNCTION neka_all_andring();
--> statement-breakpoint
CREATE TRIGGER rattelser_last BEFORE UPDATE OR DELETE ON rattelser
  FOR EACH ROW EXECUTE FUNCTION neka_all_andring();
--> statement-breakpoint
-- Ett ändrat utfall kräver en rättelse i samma transaktion.
CREATE FUNCTION krav_rattelse() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Ett facit går inte att ta bort, bara att rätta.';
  END IF;
  IF (NEW.fraga_id, NEW.struken, NEW.ratt) IS DISTINCT FROM (OLD.fraga_id, OLD.struken, OLD.ratt)
    AND NOT EXISTS (SELECT 1 FROM rattelser WHERE fraga_id = NEW.fraga_id AND xmin = pg_current_xact_id()::xid) THEN
    RAISE EXCEPTION 'Ett ändrat facit kräver en öppen rättelse.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER facit_rattelse BEFORE UPDATE OR DELETE ON facit
  FOR EACH ROW EXECUTE FUNCTION krav_rattelse();
