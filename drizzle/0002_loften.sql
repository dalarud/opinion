CREATE TYPE "public"."loftesstatus" AS ENUM('vantar', 'infriat', 'delvis', 'inte_infriat', 'gar_inte_att_avgora');--> statement-breakpoint
CREATE TABLE "loften" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "loften_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"slug" text NOT NULL,
	"publicering" "kupongstatus" DEFAULT 'utkast' NOT NULL,
	"person" text NOT NULL,
	"roll" text NOT NULL,
	"parti" text,
	"amne" "amne" NOT NULL,
	"lofte" text NOT NULL,
	"ar_citat" boolean NOT NULL,
	"datum" date NOT NULL,
	"kalla" text NOT NULL,
	"kalla_url" text,
	"kriterium" text NOT NULL,
	"senast" date NOT NULL,
	"status" "loftesstatus" DEFAULT 'vantar' NOT NULL,
	"avgjort" date,
	"motivering" text,
	"avgjort_kalla_url" text,
	"svar" text,
	"fraga_id" integer,
	"anteckning" text,
	"testdata" boolean DEFAULT false NOT NULL,
	CONSTRAINT "loften_slug_unique" UNIQUE("slug"),
	CONSTRAINT "avgjort_har_datum" CHECK (("loften"."status" = 'vantar') = ("loften"."avgjort" is null)),
	CONSTRAINT "avgjort_har_motivering" CHECK ("loften"."status" = 'vantar' or "loften"."motivering" is not null)
);
--> statement-breakpoint
CREATE TABLE "uppfoljningar" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "uppfoljningar_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"fraga_id" integer NOT NULL,
	"datum" date NOT NULL,
	"text" text NOT NULL,
	"kalla_url" text
);
--> statement-breakpoint
ALTER TABLE "loften" ADD CONSTRAINT "loften_fraga_id_fragor_id_fk" FOREIGN KEY ("fraga_id") REFERENCES "public"."fragor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uppfoljningar" ADD CONSTRAINT "uppfoljningar_fraga_id_fragor_id_fk" FOREIGN KEY ("fraga_id") REFERENCES "public"."fragor"("id") ON DELETE no action ON UPDATE no action;