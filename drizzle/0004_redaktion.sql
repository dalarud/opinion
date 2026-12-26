CREATE TYPE "public"."sida" AS ENUM('regering', 'opposition');--> statement-breakpoint
CREATE TABLE "rattelser" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "rattelser_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"fraga_id" integer,
	"lofte_id" integer,
	"datum" date NOT NULL,
	"text" text NOT NULL,
	CONSTRAINT "rattelse_hor_till_en" CHECK (("rattelser"."fraga_id" is null) <> ("rattelser"."lofte_id" is null))
);
--> statement-breakpoint
CREATE TABLE "redaktionslogg" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "redaktionslogg_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tid" timestamp with time zone NOT NULL,
	"handelse" text NOT NULL,
	"galler" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fragor" ADD COLUMN "parti" text;--> statement-breakpoint
ALTER TABLE "fragor" ADD COLUMN "sida" "sida";--> statement-breakpoint
ALTER TABLE "loften" ADD COLUMN "sida" "sida";--> statement-breakpoint
ALTER TABLE "loften" ADD COLUMN "publicerad" date;--> statement-breakpoint
ALTER TABLE "rattelser" ADD CONSTRAINT "rattelser_fraga_id_fragor_id_fk" FOREIGN KEY ("fraga_id") REFERENCES "public"."fragor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rattelser" ADD CONSTRAINT "rattelser_lofte_id_loften_id_fk" FOREIGN KEY ("lofte_id") REFERENCES "public"."loften"("id") ON DELETE no action ON UPDATE no action;