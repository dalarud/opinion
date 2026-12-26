CREATE TYPE "public"."amne" AS ENUM('El', 'Politik', 'Säkerhet', 'Plånboken', 'Väder', 'Kultur');--> statement-breakpoint
CREATE TYPE "public"."kupongstatus" AS ENUM('utkast', 'publicerad');--> statement-breakpoint
CREATE TYPE "public"."val" AS ENUM('1', 'X', '2');--> statement-breakpoint
CREATE TYPE "public"."vill" AS ENUM('ja', 'nej', 'vet_inte');--> statement-breakpoint
CREATE TABLE "deltagare" (
	"id" uuid PRIMARY KEY NOT NULL,
	"testdata" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "facit" (
	"fraga_id" integer PRIMARY KEY NOT NULL,
	"struken" boolean DEFAULT false NOT NULL,
	"ratt" "val",
	"vad_hande" text,
	"kalla_url" text,
	CONSTRAINT "struken_eller_ratt" CHECK ("facit"."struken" = ("facit"."ratt" is null))
);
--> statement-breakpoint
CREATE TABLE "fragor" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "fragor_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"kupong_id" integer NOT NULL,
	"nummer" integer NOT NULL,
	"slug" text NOT NULL,
	"fraga" text NOT NULL,
	"forklaring" text,
	"amne" "amne" NOT NULL,
	"facitregel" text NOT NULL,
	"kalla" text NOT NULL,
	"kalla_url" text,
	"avgors" timestamp with time zone NOT NULL,
	"vill_fraga" text,
	"vill_blir_av" "val",
	CONSTRAINT "fragor_slug_unique" UNIQUE("slug"),
	CONSTRAINT "fragor_kupong_id_nummer_unique" UNIQUE("kupong_id","nummer"),
	CONSTRAINT "vill_hel" CHECK (("fragor"."vill_fraga" is null) = ("fragor"."vill_blir_av" is null))
);
--> statement-breakpoint
CREATE TABLE "inlamningar" (
	"deltagare_id" uuid NOT NULL,
	"kupong_id" integer NOT NULL,
	CONSTRAINT "inlamningar_deltagare_id_kupong_id_pk" PRIMARY KEY("deltagare_id","kupong_id")
);
--> statement-breakpoint
CREATE TABLE "kuponger" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "kuponger_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"ar" integer NOT NULL,
	"vecka" integer NOT NULL,
	"status" "kupongstatus" DEFAULT 'utkast' NOT NULL,
	"oppnar" timestamp with time zone NOT NULL,
	"laser" timestamp with time zone NOT NULL,
	"klar" timestamp with time zone NOT NULL,
	"testdata" boolean DEFAULT false NOT NULL,
	CONSTRAINT "kuponger_ar_vecka_unique" UNIQUE("ar","vecka")
);
--> statement-breakpoint
CREATE TABLE "svarsval" (
	"fraga_id" integer NOT NULL,
	"val" "val" NOT NULL,
	"text" text NOT NULL,
	CONSTRAINT "svarsval_fraga_id_val_pk" PRIMARY KEY("fraga_id","val")
);
--> statement-breakpoint
CREATE TABLE "tror_svar" (
	"deltagare_id" uuid NOT NULL,
	"fraga_id" integer NOT NULL,
	"val" "val" NOT NULL,
	CONSTRAINT "tror_svar_deltagare_id_fraga_id_pk" PRIMARY KEY("deltagare_id","fraga_id")
);
--> statement-breakpoint
CREATE TABLE "vill_raknare" (
	"fraga_id" integer NOT NULL,
	"vill" "vill" NOT NULL,
	"tror" "val" NOT NULL,
	"antal" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "vill_raknare_fraga_id_vill_tror_pk" PRIMARY KEY("fraga_id","vill","tror")
);
--> statement-breakpoint
ALTER TABLE "facit" ADD CONSTRAINT "facit_fraga_id_fragor_id_fk" FOREIGN KEY ("fraga_id") REFERENCES "public"."fragor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facit" ADD CONSTRAINT "facit_fraga_id_ratt_svarsval_fraga_id_val_fk" FOREIGN KEY ("fraga_id","ratt") REFERENCES "public"."svarsval"("fraga_id","val") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fragor" ADD CONSTRAINT "fragor_kupong_id_kuponger_id_fk" FOREIGN KEY ("kupong_id") REFERENCES "public"."kuponger"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inlamningar" ADD CONSTRAINT "inlamningar_deltagare_id_deltagare_id_fk" FOREIGN KEY ("deltagare_id") REFERENCES "public"."deltagare"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inlamningar" ADD CONSTRAINT "inlamningar_kupong_id_kuponger_id_fk" FOREIGN KEY ("kupong_id") REFERENCES "public"."kuponger"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "svarsval" ADD CONSTRAINT "svarsval_fraga_id_fragor_id_fk" FOREIGN KEY ("fraga_id") REFERENCES "public"."fragor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tror_svar" ADD CONSTRAINT "tror_svar_deltagare_id_deltagare_id_fk" FOREIGN KEY ("deltagare_id") REFERENCES "public"."deltagare"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tror_svar" ADD CONSTRAINT "tror_svar_fraga_id_val_svarsval_fraga_id_val_fk" FOREIGN KEY ("fraga_id","val") REFERENCES "public"."svarsval"("fraga_id","val") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vill_raknare" ADD CONSTRAINT "vill_raknare_fraga_id_tror_svarsval_fraga_id_val_fk" FOREIGN KEY ("fraga_id","tror") REFERENCES "public"."svarsval"("fraga_id","val") ON DELETE no action ON UPDATE no action;